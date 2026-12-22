import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, it } from 'vitest';
import { live } from '../src/live.svelte.js';
import { outbox } from '../src/outbox.svelte.js';
import { settle } from '../src/outcome.js';
import { openPlace } from '../src/place.svelte.js';
import { database, offlineClient, plainView, type Origin } from './fake-client.js';
import TwoPlaces from './TwoPlaces.svelte';

const hung = Symbol('hung');
const within = <T>(promise: Promise<T>) =>
	Promise.race([promise, new Promise<typeof hung>((resolve) => setTimeout(() => resolve(hung), 50))]);

function open(origin: Origin, url: string) {
	return openPlace({
		url,
		open: async (hooks) => offlineClient(database(origin, hooks.database)),
		bind: (client) => client,
		signals: () => plainView
	});
}

describe('offline boot', () => {
	it('opens with no network, shows the restored image and takes a durable call', async () => {
		const origin: Origin = new Map();
		const opened = await within(open(origin, 'http://desk.test/hirsel'));
		// An adapter that waits for the first Welcome never opens offline.
		expect(opened).not.toBe(hung);
		const place = opened as Exclude<typeof opened, typeof hung>;
		[...origin.values()][0]!.images.set('notes', ['restored']);
		const notes = live(place, () => place.api.subscribe('notes'));
		const box = outbox(place);
		let rows: readonly string[] | undefined;
		let current: boolean | undefined;
		let queued: readonly string[] = [];
		const stop = $effect.root(() => {
			$effect(() => {
				const read = notes.read((sub) => sub.rows());
				rows = read.tag === 'Ready' ? read.value : undefined;
				current = notes.current?.current();
				queued = box.pending.map((intent) => `${intent.args}:${intent.phase}`);
			});
		});
		flushSync();
		expect(rows).toEqual(['restored']);
		expect(current).toBe(false);
		place.api.add('offline edit');
		flushSync();
		expect(queued).toEqual(['offline edit:Queued']);
		stop();
	});
});

describe('outbox', () => {
	it('lists pending intents in order, keeps failures until acknowledged and LocallyUnknown apart', async () => {
		const place = await open(new Map(), 'http://desk.test/hirsel');
		const box = outbox(place);
		let seen = { pending: [] as string[], failed: [] as string[], unknown: [] as string[] };
		const stop = $effect.root(() => {
			$effect(() => {
				seen = {
					pending: box.pending.map((intent) => String(intent.args)),
					failed: box.failed.map((intent) => `${intent.args}:${intent.outcome.tag}`),
					unknown: box.unknown.map((intent) => String(intent.args))
				};
			});
		});
		const [a, b, c] = ['a', 'b', 'c'].map((note) => place.api.add(note));
		flushSync();
		expect(seen.pending).toEqual(['a', 'b', 'c']);
		expect(box.pending.map((intent) => intent.entry)).toEqual(['notes/add', 'notes/add', 'notes/add']);
		place.api.settle(a!, { tag: 'LocalRefusal', value: 'Deadline' });
		place.api.settle(b!, { tag: 'LocallyUnknown' });
		flushSync();
		expect(seen).toEqual({ pending: ['c'], failed: ['a:LocalRefusal'], unknown: ['b'] });
		await box.acknowledge(a!);
		flushSync();
		expect(seen.failed).toEqual([]);
		void c;
		stop();
	});
});

it('omits calls the client holds only in memory from the outbox', async () => {
	const place = await open(new Map(), 'http://desk.test/hirsel');
	place.api.add('never stored', '');
	place.api.add('durable');
	const box = outbox(place);
	let pending: unknown[] = [];
	const stop = $effect.root(() => {
		$effect(() => void (pending = box.pending.map((intent) => intent.args)));
	});
	flushSync();
	expect(pending).toEqual(['durable']);
	stop();
});

describe('two Places on one page', () => {
	it('keeps each Place to its own provider, outbox and storage', async () => {
		const origin: Origin = new Map();
		const [desk, notes] = await Promise.all([open(origin, 'http://app.test/desk/hirsel'), open(origin, 'http://app.test/notes/hirsel')]);
		desk.api.add('desk only');
		const target = document.createElement('div');
		const app = mount(TwoPlaces, { target, props: { desk, notes } });
		flushSync();
		expect(target.querySelector('[data-place=desk]')!.textContent).toBe('desk only');
		expect(target.querySelector('[data-place=notes]')!.textContent).toBe('');
		// Storage: the intent is in the desk's database and in no other.
		const holding = [...origin.values()].filter((db) => db.intents.length > 0);
		expect(holding).toHaveLength(1);
		expect(origin.size).toBe(2);
		unmount(app);
	});
});

describe('settle', () => {
	it('gives InDoubt and LocallyUnknown their own result, neither success nor failure', () => {
		expect(settle({ tag: 'InDoubt' })).toEqual({ ok: false, unknown: 'InDoubt' });
		expect(settle({ tag: 'LocallyUnknown' })).toEqual({ ok: false, unknown: 'LocallyUnknown' });
		expect(settle({ tag: 'Refused', value: { tag: 'NotAllowed' } })).toEqual({ ok: false, failure: 'Refused: NotAllowed' });
	});
});

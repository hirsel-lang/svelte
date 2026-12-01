import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { live } from '../src/live.svelte.js';
import { openPlace } from '../src/place.svelte.js';
import { presence } from '../src/presence.svelte.js';
import type { LiveRoomLike, RoomHandlersLike, RoomPeer, SignalsLike } from '../src/types.js';
import { database, offlineClient } from './fake-client.js';

// A Place over the offline stand-in whose view forwards each change to the tracked handle.
const changes = new Map<number, () => void>();
const view: SignalsLike = {
	track: (sub, receive) => {
		changes.set(sub.id, () => receive(sub, undefined));
		return sub;
	},
	close: () => {}
};
const placeFor = () =>
	openPlace({
		open: async (hooks) => offlineClient(database(new Map(), hooks.database)),
		bind: (client) => client,
		signals: () => view
	});

// A stand-in for an SDK subscription that records its lifecycle.
function fakeSub() {
	const log = { opened: 0, closed: 0 };
	const open = () => {
		log.opened += 1;
		let rows = ['a'];
		return {
			id: 7,
			unsubscribe: () => void (log.closed += 1),
			current: () => true,
			rows: () => ({ tag: 'Ready' as const, value: rows }),
			push: (row: string) => {
				rows = [...rows, row];
				changes.get(7)?.();
			}
		};
	};
	return { log, open };
}

describe('live subscriptions', () => {
	it('open once for every reader and close when the last reader goes away', async () => {
		const { log, open } = fakeSub();
		const board = live(await placeFor(), open);
		const seen: number[] = [];
		const stop = $effect.root(() => {
			$effect(() => {
				seen.push(board.read((sub) => sub.rows()).tag === 'Ready' ? board.current!.rows().value.length : -1);
			});
			$effect(() => {
				void board.current;
			});
		});
		flushSync();
		expect(log.opened).toBe(1);
		board.handle!.push('b');
		flushSync();
		expect(seen.at(-1)).toBe(2);
		stop();
		await Promise.resolve();
		flushSync();
		expect(log.closed).toBe(1);
		expect(board.handle).toBeUndefined();
	});
});

describe('presence', () => {
	it('announces state set before the room opened, and leaves on teardown', async () => {
		const sets: (string | undefined)[] = [];
		let left = 0;
		let handlers: RoomHandlersLike<string, never> = {};
		const room = presence<string, never>(await placeFor(), (h) => {
			handlers = h;
			const handle: LiveRoomLike<string, never> = {
				id: 9,
				self: undefined,
				peers: () => new Map(),
				set: (state) => void sets.push(state),
				send: () => {},
				leave: () => void (left += 1),
				unsubscribe: () => {},
				current: () => true
			};
			return handle;
		});
		room.set('viewing:7');
		let count = -1;
		const stop = $effect.root(() => {
			$effect(() => {
				count = room.peers.size;
			});
		});
		flushSync();
		expect(sets).toEqual(['viewing:7']);
		const peers = new Map<number, RoomPeer<string>>([[1, { caller: { issuer: 2, subject: new Uint8Array() }, state: 'viewing:7' }]]);
		handlers.onPeers?.(peers, undefined);
		flushSync();
		expect(count).toBe(1);
		stop();
		await Promise.resolve();
		flushSync();
		expect(left).toBe(1);
	});
});

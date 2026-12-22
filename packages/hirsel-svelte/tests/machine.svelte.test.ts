import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { machine } from '../src/machine.svelte.js';

// A stand-in for a generated compute machine: a list of lines held between calls, with the
// generated surface's `step`/`view` namespaces, `retired` and `close()`.
function lines(initial: string[]) {
	let held: string[] | undefined = [...initial];
	let retired = false;
	const live = () => {
		if (!held || retired) throw new Error('closed or retired');
		return held;
	};
	return {
		step: {
			notes: {
				append: (text: string) => {
					live().push(text);
					return { tag: 'Returned' as const, value: BigInt(live().length) };
				},
				fail: () => {
					retired = true;
					return { tag: 'Failed' as const, causes: [{ kind: 'Division', site: 1 }] };
				},
				stop: (reason: 'HostMemory' | 'Null') => {
					retired = true;
					return { tag: 'Stopped' as const, reason };
				}
			}
		},
		view: {
			notes: { window: (from: number, count: number) => ({ tag: 'Returned' as const, value: live().slice(from, from + count) }) }
		},
		get retired() {
			return retired;
		},
		get closed() {
			return held === undefined;
		},
		close: () => void (held = undefined)
	};
}

function opener() {
	const opened: ReturnType<typeof lines>[] = [];
	const open = () => {
		const m = lines(['first']);
		opened.push(m);
		return { tag: 'Returned' as const, value: m };
	};
	return { opened, open };
}

describe('compute machines', () => {
	it('show the view the machine itself gives after the same steps, and open once for two readers', () => {
		const { opened, open } = opener();
		const doc = machine(open);
		let from = $state(0);
		const shown: string[][] = [];
		const stop = $effect.root(() => {
			const win = $derived(doc.view((m) => m.view.notes.window(from, 3)));
			$effect(() => {
				if (win?.tag === 'Returned') shown.push(win.value);
			});
			$effect(() => {
				void doc.current;
			});
		});
		flushSync();
		expect(opened.length).toBe(1);

		const twin = lines(['first']);
		for (const text of ['a', 'b', 'c', 'd']) {
			doc.step((m) => m.step.notes.append(text));
			twin.step.notes.append(text);
			flushSync();
			expect(shown.at(-1)).toEqual(twin.view.notes.window(0, 3).value);
		}
		from = 2;
		flushSync();
		expect(shown.at(-1)).toEqual(twin.view.notes.window(2, 3).value);
		stop();
	});

	it('close after the last reader goes, reuse it for a reader back inside the grace window, and surface a retire', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const { opened, open } = opener();
		const doc = machine(open, { graceMs: 80 });
		const read = () =>
			$effect.root(() => {
				$effect(() => void doc.view((m) => m.view.notes.window(0, 1)));
			});
		const first = read();
		flushSync();
		first();
		await Promise.resolve();
		flushSync();
		vi.advanceTimersByTime(40);
		const second = read();
		flushSync();
		vi.advanceTimersByTime(160);
		expect(opened.length).toBe(1);
		expect(opened[0]!.closed).toBe(false);

		doc.step((m) => m.step.notes.fail());
		flushSync();
		let tag = '';
		const probe = $effect.root(() => {
			$effect(() => void (tag = doc.current.tag));
		});
		flushSync();
		expect(tag).toBe('Retired');
		expect(() => doc.step((m) => m.step.notes.append('late'))).toThrow();
		probe();

		second();
		await Promise.resolve();
		flushSync();
		vi.advanceTimersByTime(79);
		expect(opened[0]!.closed).toBe(false);
		vi.advanceTimersByTime(1);
		expect(opened[0]!.closed).toBe(true);
		const third = read();
		flushSync();
		expect(opened.length).toBe(2);
		third();
		vi.useRealTimers();
	});

	it('drop every reader\'s view when one reader\'s view retires the machine', async () => {
		const { open } = opener();
		const doc = machine(open);
		let overrun = $state(false);
		let shown: string[] | undefined;
		let tag = '';
		const stop = $effect.root(() => {
			$effect(() => void (shown = doc.view((m) => m.view.notes.window(0, 1).value)));
			$effect(() => void (tag = doc.current.tag));
			$effect(() => {
				if (overrun) doc.view((m) => m.step.notes.stop('HostMemory'));
			});
		});
		flushSync();
		expect([shown, tag]).toEqual([['first'], 'Open']);
		overrun = true;
		flushSync();
		await Promise.resolve();
		flushSync();
		expect([shown, tag]).toEqual([undefined, 'Retired']);
		stop();
	});

	it('surface Stopped outcomes (HostMemory and Null) on open and step', () => {
		for (const reason of ['HostMemory', 'Null'] as const) {
			const unopened = machine<ReturnType<typeof lines>>(() => ({ tag: 'Stopped' as const, reason }));
			let uState = unopened.current;
			const stopU = $effect.root(() => {
				$effect(() => void (uState = unopened.current));
			});
			flushSync();
			expect(uState.tag).toBe('Unopened');
			if (uState.tag === 'Unopened') {
				expect(uState.failure).toEqual({ tag: 'Stopped', reason });
			}
			stopU();

			const { open } = opener();
			const doc = machine(open);
			let sState = doc.current;
			const stopS = $effect.root(() => {
				$effect(() => void (sState = doc.current));
			});
			flushSync();
			doc.step((m) => m.step.notes.stop(reason));
			flushSync();
			expect(sState.tag).toBe('Retired');
			if (sState.tag === 'Retired') {
				expect(sState.failure).toEqual({ tag: 'Stopped', reason });
			}
			stopS();
		}
	});
});

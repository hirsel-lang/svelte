import { createSubscriber } from 'svelte/reactivity';

/** What the adapter needs from a generated compute `Machine` (`binding.open.<module>.<name>(…)`). */
export interface MachineLike {
	readonly retired: boolean;
	close(): void;
}

/** A compute outcome that produced no value, as the generated compute binding reports it. */
export type ComputeUnreturned =
	| { tag: 'Failed'; causes: readonly unknown[] }
	| { tag: 'Refused'; error: { kind: string } }
	| { tag: 'Stopped'; reason: string };

/**
 * What a generated open returns: `Outcome<Machine>` for an open that returns the state, and
 * `Outcome<Result<Machine, E>>` for one that returns `Result[S, E]`.
 */
export type Opening<M extends MachineLike, E = never> =
	| { tag: 'Returned'; value: M | { tag: 'Ok'; value: M } | { tag: 'Error'; value: E } }
	| ComputeUnreturned;

/**
 * Where a machine stands.
 *
 * - `Closed`: nothing reads it, so it is not open.
 * - `Open`: the machine holds its state.
 * - `Unopened`: the open produced no machine. `failure` is its outcome, or the open's own
 *   `{tag: 'Error'}` value.
 * - `Retired`: a step failed, or a run stop or engine fault ended a call. `failure` is what the
 *   failing step returned or threw (undefined when a view's run stop retired it). `machine`
 *   refuses every call.
 */
export type MachineState<M extends MachineLike, E = never> =
	| { readonly tag: 'Closed' }
	| { readonly tag: 'Open'; readonly machine: M }
	| { readonly tag: 'Unopened'; readonly failure: ComputeUnreturned | { tag: 'Error'; value: E } }
	| { readonly tag: 'Retired'; readonly failure: unknown; readonly machine: M };

const CLOSED = Object.freeze({ tag: 'Closed' as const });

/**
 * A compute machine that opens when an effect or template first reads it and closes a short
 * grace window after the last reader goes away, like `Live`; a reader that comes back inside the
 * window keeps the open machine. Its state changes only through `step`, which bumps a
 * `$state.raw` version that every `view` re-reads on.
 */
export class ComputeMachine<M extends MachineLike, E = never> {
	#subscribe: () => void;
	#state: MachineState<M, E> = CLOSED;
	#version = $state.raw(0);
	#closing: ReturnType<typeof setTimeout> | undefined;

	/** `graceMs`: how long the machine stays open after its last reader goes away. Default 80. */
	constructor(open: () => Opening<M, E>, { graceMs = 80 }: { graceMs?: number } = {}) {
		this.#subscribe = createSubscriber(() => {
			if (this.#closing !== undefined) {
				// A reader came back inside the grace window: keep the machine it left.
				clearTimeout(this.#closing);
				this.#closing = undefined;
			} else {
				this.#state = opening(open());
			}
			return () => {
				this.#closing = setTimeout(() => {
					this.#closing = undefined;
					const state = this.#state;
					this.#state = CLOSED;
					if (state.tag === 'Open' || state.tag === 'Retired') state.machine.close();
				}, graceMs);
			};
		});
	}

	/** Where the machine stands, opened and tracked; `Closed` outside a reactive reader. */
	get current(): MachineState<M, E> {
		this.#subscribe();
		void this.#version;
		const state = this.#state;
		return state.tag === 'Open' && state.machine.retired ? { tag: 'Retired', failure: undefined, machine: state.machine } : state;
	}

	/** Counts returned steps, tracked. */
	get version(): number {
		this.#subscribe();
		return this.#version;
	}

	/**
	 * Reads a view of the open machine: `$derived(doc.view(m => m.view.doc.window(range, limits)))`.
	 * Undefined unless the machine is Open, so a retired machine never shows a stale view.
	 */
	view<T>(read: (machine: M) => T): T | undefined {
		const state = this.current;
		if (state.tag !== 'Open') return undefined;
		try {
			return read(state.machine);
		} finally {
			// State cannot change during a derived read, so the other readers hear of the retire just after.
			if (state.machine.retired) queueMicrotask(() => (this.#version += 1));
		}
	}

	/** Runs one step on the open machine and bumps the version when it returns. Throws unless Open. */
	step<R>(run: (machine: M) => R): R {
		const state = this.#state;
		if (state.tag !== 'Open' || state.machine.retired) throw new Error('the compute machine is not open');
		let outcome: unknown;
		try {
			const result = run(state.machine);
			outcome = result;
			return result;
		} catch (error) {
			outcome = error;
			throw error;
		} finally {
			if (state.machine.retired && this.#state === state) {
				this.#state = Object.freeze({ tag: 'Retired', failure: outcome, machine: state.machine });
			}
			this.#version += 1;
		}
	}
}

function opening<M extends MachineLike, E>(opened: Opening<M, E>): MachineState<M, E> {
	const machine: M | undefined =
		opened.tag !== 'Returned'
			? undefined
			: 'tag' in opened.value
				? opened.value.tag === 'Ok'
					? opened.value.value
					: undefined
				: opened.value;
	if (machine) return Object.freeze({ tag: 'Open', machine });
	const failure = opened.tag === 'Returned' ? (opened.value as { tag: 'Error'; value: E }) : opened;
	return Object.freeze({ tag: 'Unopened', failure });
}

/** Opens a compute machine on first read: `machine(() => compute.open.doc.restore(image, limits))`. */
export function machine<M extends MachineLike, E = never>(
	open: () => Opening<M, E>,
	options?: { graceMs?: number }
): ComputeMachine<M, E> {
	return new ComputeMachine(open, options);
}

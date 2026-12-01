import { settle, type SettledOf } from './outcome.js';
import type { Outcome, Result } from './types.js';

type Call = (args: never, options?: never) => Promise<Outcome<Result<unknown, unknown>>>;
type OutcomeOf<F extends Call> = Awaited<ReturnType<F>>;

/**
 * A transact or granted call with its in-flight count and last result as reactive state.
 * Previews are registered once per entry with the SDK's `signals(client, {previews})`; a stored
 * intent is projected from the calling tick and again after a reload, until its Fate.
 */
export class Action<F extends Call> {
	pending = $state(0);
	last: SettledOf<OutcomeOf<F>> | undefined = $state.raw(undefined);

	constructor(private readonly call: F) {}

	get busy(): boolean {
		return this.pending > 0;
	}

	async run(...[args, options]: Parameters<F>): Promise<SettledOf<OutcomeOf<F>>> {
		this.pending += 1;
		try {
			const outcome = (await this.call(args, options)) as OutcomeOf<F>;
			const settled = settle(outcome);
			this.last = settled;
			return settled;
		} catch (error) {
			const settled: SettledOf<OutcomeOf<F>> = {
				ok: false,
				failure: error instanceof Error ? error.message : String(error)
			};
			this.last = settled;
			return settled;
		} finally {
			this.pending -= 1;
		}
	}

	clear(): void {
		this.last = undefined;
	}
}

export function action<F extends Call>(call: F): Action<F> {
	return new Action(call);
}

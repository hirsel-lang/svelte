import { createSubscriber } from 'svelte/reactivity';
import { foldEvent, foldGap, type FeedEntry } from './feed.js';
import type { EventHandlersLike, SubscriptionEnd, SubscriptionLike } from './types.js';

/**
 * A Place event feed as a newest-first list. Feeds deliver live and never replay, so a
 * reconnect inserts a gap entry rather than pretending the list is complete.
 */
export class EventFeed<P> {
	#subscribe: () => void;
	#entries: readonly FeedEntry<P>[] = $state.raw([]);
	#gaps = $state(0);
	#ended: SubscriptionEnd | undefined = $state.raw(undefined);

	constructor(
		open: (handlers: Required<EventHandlersLike<P>>) => SubscriptionLike,
		private readonly keep = 100
	) {
		this.#subscribe = createSubscriber((update) => {
			this.#ended = undefined;
			const sub = open({
				onEvent: (_sub, event) => {
					this.#entries = foldEvent(this.#entries, event, this.keep);
					update();
				},
				onGap: (_sub, gap) => {
					this.#gaps += 1;
					this.#entries = foldGap(this.#entries, gap, this.keep);
					update();
				},
				onEnd: (reason) => {
					this.#ended = reason;
					update();
				}
			});
			return () => sub.unsubscribe();
		});
	}

	get entries(): readonly FeedEntry<P>[] {
		this.#subscribe();
		return this.#entries;
	}

	get gaps(): number {
		this.#subscribe();
		return this.#gaps;
	}

	get ended(): SubscriptionEnd | undefined {
		this.#subscribe();
		return this.#ended;
	}

	/** Forgets what the feed has shown. */
	reset(): void {
		this.#entries = [];
		this.#gaps = 0;
	}
}

export function eventFeed<P>(
	open: (handlers: Required<EventHandlersLike<P>>) => SubscriptionLike,
	keep?: number
): EventFeed<P> {
	return new EventFeed(open, keep);
}

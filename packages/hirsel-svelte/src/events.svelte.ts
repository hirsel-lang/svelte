import { createSubscriber } from 'svelte/reactivity';
import { foldEvent, foldGap, type FeedEntry } from './feed.js';
import type { ClientLike, Place } from './place.svelte.js';
import type { Occurrence, SubscriptionEnd, SubscriptionLike } from './types.js';

/**
 * A Place event feed as a newest-first list. Feeds deliver live and never replay, so a
 * reconnect, or a reader that comes back after the feed closed, inserts a gap entry rather than
 * pretending the list is complete.
 */
export class EventFeed<P> {
	#subscribe: () => void;
	#entries: readonly FeedEntry<P>[] = $state.raw([]);
	#gaps = $state(0);
	#ended: SubscriptionEnd | undefined = $state.raw(undefined);

	constructor(
		place: Place<ClientLike, unknown>,
		open: () => SubscriptionLike,
		private readonly keep = 100
	) {
		this.#subscribe = createSubscriber((update) => {
			this.#ended = place.sessionEnd;
			const top = this.#entries[0];
			if (top?.kind === 'event') this.#entries = foldGap(this.#entries, { after: top.version }, this.keep);
			const sub = open();
			const stop = place.route(sub.id, {
				event: (event) => {
					this.#entries = foldEvent(this.#entries, event as Occurrence<P>, this.keep);
					update();
				},
				gap: (after) => {
					this.#gaps += 1;
					this.#entries = foldGap(this.#entries, { after }, this.keep);
					update();
				},
				ended: (reason) => {
					this.#ended = reason;
					update();
				}
			});
			return () => {
				stop();
				sub.unsubscribe();
			};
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

/** `eventFeed(place, () => place.api.subscribeDecoded.activity.stream(topic), 60)`. */
export function eventFeed<P>(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	place: Place<any, any>,
	open: () => SubscriptionLike,
	keep?: number
): EventFeed<P> {
	return new EventFeed(place, open, keep);
}

import { createSubscriber } from 'svelte/reactivity';
import type { Access, SubscriptionEnd, SubscriptionLike } from './types.js';

/**
 * A Place subscription that opens when an effect or template first reads it and closes
 * when the last reader goes away. Rows stay the SDK's frozen values (`$state.raw`), so
 * bigint keys, ReadonlyMap and Uint8Array pass through untouched.
 */
export class Live<S extends SubscriptionLike> {
	#subscribe: () => void;
	#handle: S | undefined;
	#ended: SubscriptionEnd | undefined = $state.raw(undefined);

	constructor(open: (changed: () => void, ended: (reason: SubscriptionEnd) => void) => S) {
		this.#subscribe = createSubscriber((update) => {
			this.#ended = undefined;
			const sub = open(update, (reason) => {
				this.#ended = reason;
				update();
			});
			this.#handle = sub;
			return () => {
				if (this.#handle === sub) this.#handle = undefined;
				sub.unsubscribe();
			};
		});
	}

	/** The subscription, opened and tracked; undefined outside a reactive reader. */
	get current(): S | undefined {
		this.#subscribe();
		return this.#handle;
	}

	/** The open subscription without tracking it, for event handlers and optimistic drafts. */
	get handle(): S | undefined {
		return this.#handle;
	}

	/** Why the Place ended the subscription, if it did. */
	get ended(): SubscriptionEnd | undefined {
		this.#subscribe();
		return this.#ended;
	}

	/** Reads through the subscription: `live.read(s => s.rows('incidents'))`. */
	read<T>(view: (sub: S) => Access<T>): Access<T> {
		const sub = this.current;
		return sub ? view(sub) : { tag: 'Pending' };
	}
}

export function live<S extends SubscriptionLike>(
	open: (changed: () => void, ended: (reason: SubscriptionEnd) => void) => S
): Live<S> {
	return new Live(open);
}

/** The value of a Ready access, or `fallback` while it is Pending or Ended. */
export function readyOr<T, F>(access: Access<T> | undefined, fallback: F): T | F {
	return access?.tag === 'Ready' ? access.value : fallback;
}

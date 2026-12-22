import { createSubscriber } from 'svelte/reactivity';
import type { ClientLike, Place } from './place.svelte.js';
import type { Access, SubscriptionEnd, SubscriptionLike } from './types.js';

/**
 * A Place subscription that opens when an effect or template first reads it and closes
 * when the last reader goes away. It reads through the Place's SDK view, so registered
 * previews show in it. Rows stay the SDK's frozen values (`$state.raw`), so bigint keys,
 * ReadonlyMap and Uint8Array pass through untouched.
 */
export class Live<S extends SubscriptionLike> {
	#subscribe: () => void;
	#handle: S | undefined;
	#ended: SubscriptionEnd | undefined = $state.raw(undefined);

	constructor(place: Place<ClientLike, unknown>, open: () => S) {
		this.#subscribe = createSubscriber((update) => {
			this.#ended = place.sessionEnd;
			const sub = place.view.track(open(), () => update()) as S;
			this.#handle = sub;
			const stop = place.route(sub.id, {
				ended: (reason) => {
					this.#ended = reason;
					update();
				}
			});
			return () => {
				stop();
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

	/** The open subscription without tracking it, for event handlers. */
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

/** `live(place, () => place.api.subscribeDecoded.incidents.board(undefined))`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function live<S extends SubscriptionLike>(place: Place<any, any>, open: () => S): Live<S> {
	return new Live(place, open);
}

/** The value of a Ready access, or `fallback` while it is Pending or Ended. */
export function readyOr<T, F>(access: Access<T> | undefined, fallback: F): T | F {
	return access?.tag === 'Ready' ? access.value : fallback;
}

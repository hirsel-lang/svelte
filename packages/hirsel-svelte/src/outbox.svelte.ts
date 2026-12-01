import { createSubscriber } from 'svelte/reactivity';
import type { FailedIntent, OutboxIntent, OutboxSnapshot, PendingIntent } from './outbox.js';
import type { ClientLike, Place } from './place.svelte.js';

/**
 * The Place's stored transact intents as reactive state: `pending` in submission order with
 * their phases, `failed` retained until `acknowledge`, and `unknown` for intents that may or
 * may not have applied. Every `outbox` of one Place reads one shared store.
 */
export class Outbox {
	#subscribe: () => void;

	constructor(private readonly place: Place<ClientLike, unknown>) {
		this.#subscribe = createSubscriber((update) => place.outboxStore.subscribe(update));
	}

	get #current(): OutboxSnapshot {
		this.#subscribe();
		return this.place.outboxStore.snapshot;
	}

	get pending(): readonly PendingIntent[] {
		return this.#current.pending;
	}

	get failed(): readonly FailedIntent[] {
		return this.#current.failed;
	}

	get unknown(): readonly OutboxIntent[] {
		return this.#current.unknown;
	}

	/** Deletes a failed or unknown intent from storage. */
	acknowledge(intent: bigint): Promise<void> {
		return this.place.outboxStore.acknowledge(intent);
	}
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function outbox(place: Place<any, any>): Outbox {
	return new Outbox(place);
}

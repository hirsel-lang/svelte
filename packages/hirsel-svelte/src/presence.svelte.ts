import { createSubscriber } from 'svelte/reactivity';
import type { ClientLike, Place } from './place.svelte.js';
import type { LiveRoomLike, RoomHandlersLike, RoomPeer, SubscriptionEnd } from './types.js';

/**
 * Room membership while something reads it. The state set here is remembered and
 * re-announced when the room reopens, so a component can set it before the seat arrives.
 */
export class Presence<S, M> {
	#subscribe: () => void;
	#room: LiveRoomLike<S, M> | undefined;
	#peers: ReadonlyMap<number, RoomPeer<S>> = $state.raw(new Map());
	#self: number | undefined = $state(undefined);
	#ended: SubscriptionEnd | undefined = $state.raw(undefined);
	#state: S | undefined;

	constructor(
		place: Place<ClientLike, unknown>,
		open: (handlers: RoomHandlersLike<S, M>) => LiveRoomLike<S, M>,
		onMessage?: (from: number, message: M, direct: boolean) => void
	) {
		this.#subscribe = createSubscriber((update) => {
			this.#ended = place.sessionEnd;
			const room = open({
				onPeers: (peers) => {
					this.#peers = new Map(peers); // The client changes its own map in place.
					update();
				},
				onSeat: (self) => {
					this.#self = self;
					update();
				},
				onMessage
			});
			this.#room = room;
			const stop = place.route(room.id, {
				ended: (reason) => {
					this.#ended = reason;
					update();
				}
			});
			if (this.#state !== undefined) room.set(this.#state);
			return () => {
				stop();
				if (this.#room === room) this.#room = undefined;
				this.#peers = new Map();
				this.#self = undefined;
				room.leave();
			};
		});
	}

	get peers(): ReadonlyMap<number, RoomPeer<S>> {
		this.#subscribe();
		return this.#peers;
	}

	get self(): number | undefined {
		this.#subscribe();
		return this.#self;
	}

	get ended(): SubscriptionEnd | undefined {
		this.#subscribe();
		return this.#ended;
	}

	set(state: S | undefined): void {
		this.#state = state;
		this.#room?.set(state);
	}

	send(message: M, to?: number): void {
		this.#room?.send(message, to);
	}
}

/** `presence(place, (handlers) => place.api.room.desk.presence(undefined, handlers))`. */
export function presence<S, M>(
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	place: Place<any, any>,
	open: (handlers: RoomHandlersLike<S, M>) => LiveRoomLike<S, M>,
	onMessage?: (from: number, message: M, direct: boolean) => void
): Presence<S, M> {
	return new Presence(place, open, onMessage);
}

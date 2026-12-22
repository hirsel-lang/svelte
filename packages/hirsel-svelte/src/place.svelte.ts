import { OutboxStore, type OutboxClient } from './outbox.js';
import type { ConnectionState, Occurrence, PublicationLike, SignalsLike, SubscriptionEnd } from './types.js';

/** What a subscription hears from the Place's publications, by its handle. */
export interface Route {
	event?(occurrence: Occurrence<unknown>): void;
	gap?(after: bigint | undefined): void;
	ended(reason: SubscriptionEnd): void;
}

/** What the adapter hands the app's `open`; spread it into `Client.open`. */
export interface OpenHooks {
	url: string;
	/**
	 * The storage database for this Place, one per Place URL: pass it to the SDK's
	 * `new BrowserStorage(hooks.database)` so two Places on one origin never share a queue or images.
	 */
	database: string;
}

/** What the adapter needs from a generated client. */
export interface ClientLike extends OutboxClient {
	close(): Promise<void>;
	observe(listener: (unit: PublicationLike) => void): () => void;
	/** Resolves once the stored queue, images and stream records are loaded. It never waits for a connection. */
	whenOpen(): Promise<void>;
	readonly state: ConnectionState;
	readonly lastCloseCode?: number;
	observeState(listener: (state: ConnectionState, lastCloseCode?: number) => void): () => void;
}

export interface PlaceSpec<C extends ClientLike, Api> {
	/** The Place's WebSocket path or URL. Relative paths resolve against the page. Default `/hirsel`. */
	url?: string;
	/** Opens the generated client, usually `hooks => Client.open({...hooks, storage: new BrowserStorage(hooks.database), ...})`. */
	open(hooks: OpenHooks): Promise<C>;
	/** The generated `bind`. */
	bind(client: NoInfer<C>): Api;
	/**
	 * The SDK's projecting view: `(client, api) => signals(client, {previews})`. Every `live`
	 * reads through it, so a registered preview shows in each one from the calling tick.
	 */
	signals(client: NoInfer<C>, api: NoInfer<Api>): SignalsLike;
}

/**
 * Resolves a Place path to its WebSocket URL: `http:` pages connect over `ws:` and `https:`
 * pages over `wss:`, always to the page's own origin unless `path` is absolute.
 */
export function socketUrl(path: string, page: string): string {
	const url = new URL(path, page);
	if (url.protocol === 'http:') url.protocol = 'ws:';
	else if (url.protocol === 'https:') url.protocol = 'wss:';
	if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
		throw new TypeError(`a Place URL must be http(s) or ws(s), not ${url.protocol}`);
	}
	url.hash = '';
	return url.href;
}

/** The storage database name of the Place at `socket`: one per Place, never shared between two. */
export function databaseName(socket: string): string {
	return `hirsel:${socket}`;
}

/** One open connection to a Place, with its live status. */
export class Place<C extends ClientLike, Api> {
	status: ConnectionState = $state('Connecting');
	lastCloseCode: number | undefined = $state(undefined);
	#client: C | undefined;
	#api: Api | undefined;
	#view: SignalsLike | undefined;
	#outbox: OutboxStore | undefined;
	#stops: (() => void)[] = [];
	readonly #routes = new Map<number, Set<Route>>();
	#closed = false;
	#sessionEnd: SubscriptionEnd | undefined;

	/** @internal Use `openPlace`. */
	constructor() {}

	get ready(): boolean {
		return this.status === 'Ready';
	}

	get closed(): boolean {
		return this.#closed;
	}

	/** Why the whole session ended, if it did: no subscription opened since can receive anything. */
	get sessionEnd(): SubscriptionEnd | undefined {
		return this.#sessionEnd;
	}

	get client(): C {
		if (!this.#client) throw new Error('the Place is still opening');
		return this.#client;
	}

	get api(): Api {
		if (!this.#api) throw new Error('the Place is still opening');
		return this.#api;
	}

	/** The SDK view every `live` of this Place tracks its subscription through. */
	get view(): SignalsLike {
		if (!this.#view) throw new Error('the Place is still opening');
		return this.#view;
	}

	/** @internal Delivers the publications for handle `id` to `route` until the returned stop. */
	route(id: number, route: Route): () => void {
		let routes = this.#routes.get(id);
		if (!routes) this.#routes.set(id, (routes = new Set()));
		routes.add(route);
		return () => {
			routes.delete(route);
			if (routes.size === 0 && this.#routes.get(id) === routes) this.#routes.delete(id);
		};
	}

	#publish(unit: PublicationLike): void {
		const each = (id: number, deliver: (route: Route) => void) => {
			for (const route of [...(this.#routes.get(id) ?? [])]) deliver(route);
		};
		switch (unit.tag) {
			case 'Batch':
				for (const { handle, occurrence } of unit.events) each(handle, (route) => route.event?.(occurrence));
				break;
			case 'Gap':
				for (const handle of unit.events) each(handle, (route) => route.gap?.(unit.after));
				break;
			case 'Ended': {
				const reason = typeof unit.reason === 'string' ? { tag: unit.reason } : unit.reason;
				// An end without a handle ends the whole session, so every subscription with it.
				if (unit.handle === undefined) this.#sessionEnd = reason;
				const ids = unit.handle === undefined ? [...this.#routes.keys()] : [unit.handle];
				for (const id of ids) each(id, (route) => route.ended(reason));
				break;
			}
		}
	}

	/** @internal The client's stored intents, shared by every `outbox(place)`. */
	get outboxStore(): OutboxStore {
		if (!this.#client) throw new Error('the Place is still opening');
		return (this.#outbox ??= new OutboxStore(this.#client));
	}

	/** @internal */
	attach(client: C, api: Api, view: SignalsLike): void {
		this.#client = client;
		this.#api = api;
		this.#view = view;
		this.status = client.state;
		this.lastCloseCode = client.lastCloseCode;
		this.#stops.push(
			client.observeState((state, code) => {
				if (!this.#closed) {
					this.status = state;
					this.lastCloseCode = code ?? client.lastCloseCode;
				}
			}),
			client.observe((unit) => this.#publish(unit))
		);
	}

	async close(): Promise<void> {
		if (this.#closed) return;
		this.#closed = true;
		this.status = 'Closed';
		for (const stop of this.#stops.splice(0)) stop();
		this.#routes.clear();
		this.#view?.close();
		this.#outbox?.close();
		await this.#client?.close();
	}
}

/**
 * Opens the generated client and waits until its local state is loaded: the stored queue,
 * images and stream records. It never waits for the network, so an offline page renders its
 * restored images and takes transact calls, which are stored and sent once the Place answers.
 * Rejects with the client's error if storage cannot be loaded.
 */
export async function openPlace<C extends ClientLike, Api>(
	spec: PlaceSpec<C, Api>
): Promise<Place<C, Api>> {
	const place = new Place<C, Api>();
	const page = typeof location === 'undefined' ? 'http://localhost/' : location.href;
	const url = socketUrl(spec.url ?? '/hirsel', page);
	const client = await spec.open({ url, database: databaseName(url) });
	const api = spec.bind(client);
	place.attach(client, api, spec.signals(client, api));
	try {
		await client.whenOpen();
	} catch (error) {
		await place.close();
		throw error;
	}
	return place;
}

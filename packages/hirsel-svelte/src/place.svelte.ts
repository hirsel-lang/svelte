import type { ConnectionState } from './types.js';

/** What the adapter hands the app's `open`; spread it into `Client.open`. */
export interface OpenHooks {
	url: string;
	onState: (state: ConnectionState) => void;
	onDiagnostic: (message: string) => void;
}

/** What the adapter needs from a generated client. */
export interface ClientLike {
	close(): Promise<void>;
	/** Resolves when the session can take calls; rejects if the Place refuses it. */
	whenReady(): Promise<void>;
}

export interface PlaceSpec<C extends ClientLike, Api> {
	/** The Place's WebSocket path or URL. Relative paths resolve against the page. Default `/hirsel`. */
	url?: string;
	/** Opens the generated client, usually `hooks => Client.open({...hooks, frame, wants, ...})`. */
	open(hooks: OpenHooks): Promise<C>;
	/** The generated `bind`. */
	bind(client: NoInfer<C>): Api;
	/** How many diagnostics to keep. Default 20. */
	keepDiagnostics?: number;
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

/** One open connection to a Place, with its live status. */
export class Place<C extends ClientLike, Api> {
	status: ConnectionState = $state('Connecting');
	diagnostics: readonly string[] = $state.raw([]);
	#client: C | undefined;
	#api: Api | undefined;
	#closed = false;

	/** @internal Use `openPlace`. */
	constructor(private readonly keep: number) {}

	get ready(): boolean {
		return this.status === 'Ready';
	}

	get closed(): boolean {
		return this.#closed;
	}

	get client(): C {
		if (!this.#client) throw new Error('the Place is still opening');
		return this.#client;
	}

	get api(): Api {
		if (!this.#api) throw new Error('the Place is still opening');
		return this.#api;
	}

	/** @internal */
	attach(client: C, api: Api): void {
		this.#client = client;
		this.#api = api;
	}

	/** @internal */
	note(message: string): void {
		this.diagnostics = [message, ...this.diagnostics].slice(0, this.keep);
	}

	async close(): Promise<void> {
		if (this.#closed) return;
		this.#closed = true;
		this.status = 'Closed';
		await this.#client?.close();
	}
}

/**
 * Opens the generated client, waits until its session is ready (generated calls refuse to
 * start before then; subscriptions would queue), and tracks its connection state. Rejects
 * with the client's error if the Place refuses the session, for example a stale credential.
 */
export async function openPlace<C extends ClientLike, Api>(
	spec: PlaceSpec<C, Api>
): Promise<Place<C, Api>> {
	const place = new Place<C, Api>(spec.keepDiagnostics ?? 20);
	const page = typeof location === 'undefined' ? 'http://localhost/' : location.href;
	const client = await spec.open({
		url: socketUrl(spec.url ?? '/hirsel', page),
		onState: (state) => {
			if (!place.closed) place.status = state;
		},
		onDiagnostic: (message) => place.note(message)
	});
	place.attach(client, spec.bind(client));
	try {
		await client.whenReady();
	} catch (error) {
		await place.close();
		throw error;
	}
	return place;
}

// Who is signed in, and the Place connection that carries their credential.
import { settle } from '@hirsel/svelte';
import { connect, type DeskPlace } from './place.js';
import { signInErrorText, type Role } from './model.js';

const KEY = 'signaldesk.session';

export interface Session {
	readonly token: string;
	readonly operator: string;
	readonly role: Role;
	readonly expiresAt: number;
}

function load(): Session | null {
	try {
		const raw = sessionStorage.getItem(KEY);
		if (!raw) return null;
		const session = JSON.parse(raw) as Session;
		return session.expiresAt > Date.now() ? session : null;
	} catch {
		return null;
	}
}

function save(session: Session | null): void {
	try {
		if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
		else sessionStorage.removeItem(KEY);
	} catch {
		// Private mode: the session lasts as long as the page.
	}
}

class Desk {
	session: Session | null = $state.raw(load());
	place: DeskPlace | null = $state.raw(null);
	notice: string | null = $state(null);
	#opening: Promise<void> | null = null;

	/** Signs in through a short-lived anonymous connection, then opens the operator's own. */
	async signIn(operator: string, role: Role, passcode: string): Promise<string | null> {
		const guest = await connect();
		try {
			const outcome = await guest.api.call.modules.auth.entries.sign_in({
				operator,
				role: { tag: role },
				passcode
			});
			const result = settle(outcome);
			if (!result.ok) {
				if (result.refusal) return signInErrorText[result.refusal.tag];
				return `Sign-in failed (${result.unknown ?? result.failure}).`;
			}
			const signed = result.value;
			this.session = {
				token: signed.token,
				operator: signed.operator,
				role: signed.role.tag,
				expiresAt: Number(signed.expires_at_ms)
			};
			save(this.session);
			this.notice = null;
			return null;
		} finally {
			await guest.close();
		}
	}

	/** Opens the operator's connection once per session; a refused credential ends it. */
	open(): Promise<void> {
		const session = this.session;
		if (!session || this.place) return Promise.resolve();
		this.#opening ??= connect(new TextEncoder().encode(session.token))
			.then(
				(place) => {
					if (this.session === session) this.place = place;
					else void place.close();
				},
				(error: unknown) => {
					const code = error instanceof Error ? error.message : '';
					return this.signOut(
						code === 'ConnectDenied' || code === 'Unbound' || code === 'CredentialNeeded' || code === 'BindingRevoked'
							? 'Your session ended: the Place no longer accepts its token. Sign in again.'
							: `Could not reach the Place${code ? ` (${code})` : ''}. Sign in again when it is back.`
					);
				}
			)
			.finally(() => {
				this.#opening = null;
			});
		return this.#opening;
	}

	async signOut(notice: string | null = null): Promise<void> {
		const place = this.place;
		this.place = null;
		this.session = null;
		this.notice = notice;
		save(null);
		await place?.close();
	}
}

export const desk = new Desk();

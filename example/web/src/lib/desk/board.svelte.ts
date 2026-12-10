// The live desk for one signed-in operator: the board query, the activity feed, the
// presence room and every write, all over the operator's own Place connection.
import { action, eventFeed, live, presence, readyOr } from '@hirsel/svelte';
import type { DeskPlace } from './place.js';
import {
	whoIs,
	type Activity,
	type BoardRow,
	type Change,
	type Draft,
	type EditArgs,
	type Incident,
	type IncidentRow,
	type Nudge,
	type PresenceState,
	type Role,
	type Severity,
	type Status
} from './model.js';

export interface Viewer {
	readonly peer: number;
	readonly name: string;
	readonly role: Role | undefined;
	readonly viewing: bigint | undefined;
	readonly self: boolean;
}

type AnyRow = Pick<BoardRow, 'key'> & { readonly value: { tag: 'None' } | { tag: 'Some'; value: IncidentRow } };

function incident(row: AnyRow, restricted: boolean): Incident | undefined {
	if (row.value.tag !== 'Some') return undefined;
	return { ...row.value.value, id: row.key, restricted };
}

export class Board {
	readonly board;
	readonly feed;
	readonly room;
	readonly create;
	readonly edit;
	readonly triage;
	readonly remove;
	readonly seed;

	/** Every incident this operator may see, newest first; undefined until the first image. */
	readonly incidents: readonly Incident[] | undefined = $derived.by(() => {
		const open = readyOr(this.board.read((sub) => sub.rows('incidents')), undefined);
		if (!open) return undefined;
		const hidden = readyOr(this.board.read((sub) => sub.rows('restricted')), []);
		const all: Incident[] = [];
		for (const row of open) {
			const item = incident(row, false);
			if (item) all.push(item);
		}
		for (const row of hidden) {
			const item = incident(row, true);
			if (item) all.push(item);
		}
		return all.sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
	});

	/** Everyone in the room, with the incident each is looking at. */
	readonly viewers: readonly Viewer[] = $derived.by(() => {
		const self = this.room.self;
		return Array.from(this.room.peers, ([peer, { caller, state }]) => {
			const { role, name } = whoIs(caller.subject);
			const viewing = state && state.viewing !== 0n ? state.viewing : undefined;
			return { peer, name, role, viewing, self: peer === self };
		}).sort((a, b) => Number(b.self) - Number(a.self) || a.name.localeCompare(b.name));
	});

	constructor(
		readonly place: DeskPlace,
		readonly role: Role
	) {
		const api = place.api;
		this.board = live(place, () => api.subscribeDecoded.modules.incidents.entries.board(undefined));
		this.feed = eventFeed<Activity>(
			place,
			() => api.subscribeDecoded.modules.activity.entries.stream({ tag: role === 'Admin' ? 'All' : 'Public' }),
			60
		);
		this.room = presence<PresenceState, Nudge>(place, (handlers) =>
			api.room.modules.desk.entries.presence(undefined, handlers)
		);
		this.create = action(api.call.modules.incidents.entries.create);
		this.edit = action(api.call.modules.incidents.entries.edit);
		this.triage = action(api.call.modules.incidents.entries.triage);
		this.remove = action(api.call.modules.incidents.entries.remove);
		this.seed = action(api.call.modules.incidents.entries.seed);
	}

	find(id: bigint): Incident | undefined {
		return this.incidents?.find((item) => item.id === id);
	}

	/** Announces which incident this tab is looking at (undefined: the board). */
	look(id: bigint | undefined): void {
		this.room.set({ viewing: id ?? 0n });
	}

	// A triage or removal shows on the board at once through the previews in `previews.ts`.
	#change(ids: readonly bigint[], change: Change) {
		return this.triage.run({ ids: [...ids], change });
	}

	move(ids: readonly bigint[], status: Status['tag']) {
		return this.#change(ids, { tag: 'MoveTo', value: { tag: status } });
	}

	rate(ids: readonly bigint[], severity: Severity['tag']) {
		return this.#change(ids, { tag: 'Rate', value: { tag: severity } });
	}

	assign(ids: readonly bigint[], who: string) {
		return this.#change(ids, { tag: 'AssignTo', value: who });
	}

	discard(ids: readonly bigint[]) {
		return this.remove.run({ ids: [...ids] });
	}

	open(draft: Draft) {
		return this.create.run(draft);
	}

	save(args: EditArgs) {
		return this.edit.run(args);
	}
}

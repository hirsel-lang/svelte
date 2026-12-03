<!--
	The signed-in desk: one Board per Place connection, shared with every component below.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import ActivityFeed from './ActivityFeed.svelte';
	import AppHeader from './AppHeader.svelte';
	import IncidentTable from './IncidentTable.svelte';
	import KpiStrip from './KpiStrip.svelte';
	import PresenceStack from './PresenceStack.svelte';
	import { Board } from '#lib/desk/board.svelte.js';
	import { provideBoard } from '#lib/desk/context.js';
	import type { Role } from '#lib/desk/model.js';
	import type { DeskPlace } from '#lib/desk/place.js';
	import { report } from '#lib/desk/notify.js';
	import { desk } from '#lib/desk/session.svelte.js';

	let { place, role, children }: { place: DeskPlace; role: Role; children: Snippet } = $props();

	// svelte-ignore state_referenced_locally
	const board = provideBoard(new Board(place, role));

	// A credential the Place no longer accepts (it expired, or the Place restarted with a new
	// signing key) ends the session; the sign-in screen says why.
	$effect(() => {
		const status = place.status;
		if (status === 'ConnectDenied' || status === 'Unbound' || status === 'CredentialNeeded' || status === 'BindingRevoked') {
			void desk.signOut('Your session ended: the Place no longer accepts its token. Sign in again.');
		}
	});

	// An admin's first board on an empty Store plants the sample incidents. The Place seeds
	// only once per Store, so a second admin or a later reload changes nothing.
	let seeded = false;
	$effect(() => {
		if (role !== 'Admin' || seeded || board.incidents?.length !== 0) return;
		seeded = true;
		void board.seed.run(undefined).then((settled) => report(settled));
	});

	const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
</script>

<div class="min-h-dvh">
	<AppHeader />
	<main class="mx-auto grid max-w-[1400px] gap-5 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_340px]">
		<div class="grid min-w-0 content-start gap-5">
			<div class="flex items-end justify-between gap-4">
				<div>
					<p class="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">{today}</p>
					<h1 class="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Incident desk</h1>
				</div>
				<div class="sm:hidden"><PresenceStack /></div>
			</div>
			<KpiStrip />
			<IncidentTable />
		</div>
		<ActivityFeed class="max-h-[420px] lg:sticky lg:max-h-none lg:top-20 lg:h-[calc(100dvh-6.5rem)]" />
	</main>
</div>

{@render children()}

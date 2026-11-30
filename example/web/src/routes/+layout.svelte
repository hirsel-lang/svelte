<script lang="ts">
	import '../app.css';
	import { ModeWatcher } from 'mode-watcher';
	import type { Snippet } from 'svelte';
	import SignIn from '#lib/components/SignIn.svelte';
	import Workspace from '#lib/components/Workspace.svelte';
	import BrandMark from '#lib/components/BrandMark.svelte';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import { desk } from '#lib/desk/session.svelte.js';

	let { children }: { children: Snippet } = $props();

	$effect(() => {
		if (desk.session && !desk.place) {
			void desk.open();
		}
	});
</script>

<ModeWatcher />
<Toaster position="bottom-right" closeButton />

<Tooltip.Provider delayDuration={200}>
	{#if !desk.session}
		<SignIn />
	{:else if !desk.place}
		<div class="grid min-h-dvh place-items-center" role="status">
			<div class="flex flex-col items-center gap-3 text-sm text-muted-foreground">
				<BrandMark />
				Connecting to the Place…
			</div>
		</div>
	{:else}
		{#key desk.place}
			<Workspace place={desk.place} role={desk.session.role}>
				{@render children()}
			</Workspace>
		{/key}
	{/if}
</Tooltip.Provider>

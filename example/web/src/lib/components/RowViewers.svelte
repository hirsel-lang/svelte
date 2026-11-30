<script lang="ts">
	import Eye from '@lucide/svelte/icons/eye';
	import PeerAvatar from './PeerAvatar.svelte';
	import { useBoard } from '#lib/desk/context.js';

	let { id }: { id: bigint } = $props();
	const board = useBoard();
	const here = $derived(board.viewers.filter((viewer) => !viewer.self && viewer.viewing === id));
</script>

{#if here.length}
	<span
		class="inline-flex items-center gap-1 rounded-full bg-accent py-0.5 pr-1 pl-1.5 text-[11px] text-accent-foreground"
		data-testid="row-viewers"
		title={`Viewing now: ${here.map((viewer) => viewer.name).join(', ')}`}
	>
		<Eye class="size-3" aria-hidden="true" />
		<span class="flex">
			{#each here.slice(0, 3) as viewer (viewer.peer)}
				<PeerAvatar name={viewer.name} size="sm" class="-ml-1 ring-accent first:ml-0" />
			{/each}
		</span>
		<span class="sr-only">Viewing now: {here.map((viewer) => viewer.name).join(', ')}</span>
	</span>
{/if}

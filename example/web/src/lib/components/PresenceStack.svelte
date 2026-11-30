<script lang="ts">
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import PeerAvatar from './PeerAvatar.svelte';
	import { useBoard } from '#lib/desk/context.js';

	const board = useBoard();
	const shown = $derived(board.viewers.slice(0, 5));
	const extra = $derived(board.viewers.length - shown.length);
</script>

<div class="flex items-center" data-testid="presence" aria-label={`${board.viewers.length} people on the desk`}>
	{#each shown as viewer (viewer.peer)}
		<Tooltip.Root>
			<Tooltip.Trigger
				class="-ml-1.5 rounded-full first:ml-0 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
				data-testid="peer"
				data-name={viewer.name}
				data-viewing={viewer.viewing?.toString() ?? ''}
			>
				<PeerAvatar name={viewer.name} />
				<span class="sr-only">{viewer.name}</span>
			</Tooltip.Trigger>
			<Tooltip.Content side="bottom">
				<p class="font-medium">{viewer.name}{viewer.self ? ' (you)' : ''}</p>
				<p class="text-xs opacity-80">
					{viewer.role ?? 'Guest'} · {viewer.viewing ? `viewing incident #${viewer.viewing}` : 'on the board'}
				</p>
			</Tooltip.Content>
		</Tooltip.Root>
	{/each}
	{#if extra > 0}
		<span class="-ml-1.5 inline-flex size-7 items-center justify-center rounded-full bg-muted text-[11px] font-medium ring-2 ring-background">
			+{extra}
		</span>
	{/if}
</div>

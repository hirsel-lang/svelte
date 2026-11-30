<!--
	The live activity feed. Feeds deliver as things happen and are never replayed, so after a
	reconnect the list marks a gap instead of pretending it is complete.
-->
<script lang="ts">
	import Unplug from '@lucide/svelte/icons/unplug';
	import { ScrollArea } from '#lib/components/ui/scroll-area/index.js';
	import PeerAvatar from './PeerAvatar.svelte';
	import { useBoard } from '#lib/desk/context.js';
	import { ago, severityLabel, statusLabel, type Activity } from '#lib/desk/model.js';
	import { now } from '#lib/desk/now.svelte.js';
	import { cn } from '#lib/utils.js';

	let { class: className }: { class?: string } = $props();
	const board = useBoard();
	const entries = $derived(board.feed.entries);

	function verb(entry: Activity): string {
		switch (entry.action.tag) {
			case 'Opened':
				return 'opened';
			case 'Edited':
				return 'edited';
			case 'Moved':
				return `moved to ${statusLabel[entry.action.value.tag]}`;
			case 'Rated':
				return `rated ${severityLabel[entry.action.value.tag]}`;
			case 'Assigned':
				return entry.action.value ? `assigned to ${entry.action.value}` : 'unassigned';
			case 'Removed':
				return 'removed';
		}
	}
</script>

<section class={cn('flex min-h-0 flex-col rounded-xl border bg-card', className)} aria-labelledby="activity-heading">
	<header class="flex items-center justify-between gap-2 border-b px-4 py-3">
		<h2 id="activity-heading" class="text-base font-semibold">Activity</h2>
		<span class="text-xs text-muted-foreground">
			{board.role === 'Admin' ? 'All incidents' : 'Public incidents'}
		</span>
	</header>
	<ScrollArea class="min-h-0 flex-1">
		<ol class="px-4 py-2" data-testid="feed" aria-live="polite">
			{#each entries as entry (entry.key)}
				{#if entry.kind === 'gap'}
					<li class="my-2 flex items-center gap-2 text-xs text-muted-foreground" data-testid="feed-gap">
						<span class="h-px flex-1 border-t border-dashed"></span>
						<Unplug class="size-3.5" />
						Reconnected · changes while offline aren’t listed
						<span class="h-px flex-1 border-t border-dashed"></span>
					</li>
				{:else}
					{@const item = entry.payload}
					<li
						class="flex gap-3 border-b border-paper-line py-2.5 last:border-0"
						data-testid="feed-entry"
						data-version={entry.version.toString()}
						data-order={entry.order}
						data-id={item.id.toString()}
					>
						<PeerAvatar name={item.actor} size="sm" class="mt-0.5" />
						<p class="min-w-0 flex-1 text-sm leading-snug">
							<span class="font-medium">{item.actor}</span>
							<span class="text-muted-foreground">{verb(item)}</span>
							{#if item.action.tag === 'Removed'}
								<span class="text-muted-foreground line-through">#{item.id} {item.title}</span>
							{:else}
								<a href={`/incidents/${item.id}`} class="underline-offset-2 hover:underline">
									<span class="font-mono text-xs text-muted-foreground">#{item.id}</span>
									{item.title}
								</a>
							{/if}
							<span class="mt-0.5 block text-xs text-muted-foreground">{ago(item.at_ms, now.current)}</span>
						</p>
					</li>
				{/if}
			{:else}
				<li class="py-8 text-center text-sm text-muted-foreground">
					Changes appear here the moment they commit.
				</li>
			{/each}
		</ol>
	</ScrollArea>
</section>

<script lang="ts">
	import type { ConnectionState } from '@hirsel/svelte';
	import { cn } from '#lib/utils.js';

	let { status }: { status: ConnectionState } = $props();

	const labels: Partial<Record<ConnectionState, string>> = {
		Ready: 'Live',
		Connecting: 'Connecting',
		Backoff: 'Reconnecting',
		Behind: 'Replica behind',
		BookmarkReset: 'Bookmark reset required',
		Incompatible: 'Incompatible',
		Closed: 'Offline'
	};
	const label = $derived(labels[status] ?? 'Disconnected');
	const live = $derived(status === 'Ready');
	const waiting = $derived(status === 'Connecting' || status === 'Backoff');
</script>

<span
	class="inline-flex h-7 items-center gap-2 rounded-full border bg-card px-2.5 text-xs font-medium"
	role="status"
	data-testid="connection"
	data-state={status}
	title={`Connection: ${status}`}
>
	<span class="relative flex size-2">
		{#if live}
			<span class="absolute inline-flex size-full animate-ping rounded-full bg-live opacity-50 motion-reduce:animate-none"></span>
		{/if}
		<span
			class={cn(
				'relative inline-flex size-2 rounded-full',
				live ? 'bg-live' : waiting ? 'bg-sev2' : 'bg-destructive'
			)}
		></span>
	</span>
	{label}
</span>

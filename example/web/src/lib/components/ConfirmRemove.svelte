<script lang="ts">
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { useBoard } from '#lib/desk/context.js';
	import { report } from '#lib/desk/notify.js';
	import type { Incident } from '#lib/desk/model.js';

	let {
		open = $bindable(false),
		incidents,
		onRemoved
	}: { open?: boolean; incidents: readonly Incident[]; onRemoved?: () => void } = $props();

	const board = useBoard();
	const label = $derived(
		incidents.length === 1 ? `#${incidents[0]?.id}` : `${incidents.length} incidents`
	);

	async function confirm() {
		const ids = incidents.map((item) => item.id);
		const what = label;
		open = false;
		// The rows leave the board at once; a refusal puts them back.
		if (report(await board.discard(ids), `Removed ${what}.`)) onRemoved?.();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title class="font-serif text-xl">Remove {label}?</Dialog.Title>
			<Dialog.Description>
				This deletes the record for everyone. The activity feed keeps a line saying it happened.
			</Dialog.Description>
		</Dialog.Header>
		<ul class="max-h-40 overflow-auto rounded-lg border bg-muted/40 px-3 py-2 text-sm">
			{#each incidents as item (item.id)}
				<li class="truncate py-0.5"><span class="font-mono text-xs text-muted-foreground">#{item.id}</span> {item.title}</li>
			{/each}
		</ul>
		<Dialog.Footer>
			<Button variant="ghost" onclick={() => (open = false)}>Keep</Button>
			<Button variant="destructive" onclick={confirm} data-testid="confirm-remove">Remove</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

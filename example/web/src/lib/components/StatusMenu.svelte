<!--
	The status control. A move shows at once (an optimistic preview through the SDK) and the
	Place's answer settles it: a refusal — a Viewer's write, or a backwards move — rolls the row
	back to the Place's own value and says why.
-->
<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Lock from '@lucide/svelte/icons/lock';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import StatusBadge from './StatusBadge.svelte';
	import { useBoard } from '#lib/desk/context.js';
	import { report } from '#lib/desk/notify.js';
	import { STATUSES, statusLabel, type Incident, type Status } from '#lib/desk/model.js';
	import { cn } from '#lib/utils.js';

	let { incident, class: className }: { incident: Incident; class?: string } = $props();
	const board = useBoard();

	async function move(status: Status['tag']) {
		if (status === incident.status.tag) return;
		report(await board.move([incident.id], status), `#${incident.id} moved to ${statusLabel[status]}.`);
	}
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		class={cn(
			'group/status -mx-2 inline-flex h-8 items-center gap-1 rounded-md px-2 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-[state=open]:bg-muted',
			className
		)}
		aria-label={`Status of #${incident.id}: ${statusLabel[incident.status.tag]}. Change status`}
		data-testid="status-trigger"
		onclick={(event: MouseEvent) => event.stopPropagation()}
	>
		<StatusBadge status={incident.status.tag} />
		<ChevronDown class="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover/status:opacity-100 group-data-[state=open]/status:opacity-100" />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="w-52">
		<DropdownMenu.Group>
			<DropdownMenu.GroupHeading>Move #{incident.id} to</DropdownMenu.GroupHeading>
			{#if board.role === 'Viewer'}
				<p class="flex items-start gap-1.5 px-2 pb-1.5 text-xs text-muted-foreground">
					<Lock class="mt-0.5 size-3 shrink-0" />
					Viewers are read-only. The Place will refuse this.
				</p>
			{/if}
			<DropdownMenu.RadioGroup value={incident.status.tag} onValueChange={(value) => move(value as Status['tag'])}>
				{#each STATUSES as status (status)}
					<DropdownMenu.RadioItem value={status} closeOnSelect data-testid={`move-${status}`}>
						<StatusBadge {status} />
					</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.Group>
	</DropdownMenu.Content>
</DropdownMenu.Root>

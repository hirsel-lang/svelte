<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleDashed from '@lucide/svelte/icons/circle-dashed';
	import ScanSearch from '@lucide/svelte/icons/scan-search';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import { cn } from '#lib/utils.js';
	import { statusLabel, type Status } from '#lib/desk/model.js';

	let { status, class: className }: { status: Status['tag']; class?: string } = $props();

	const look = {
		Triage: { icon: CircleDashed, tone: 'text-status-triage' },
		Investigating: { icon: ScanSearch, tone: 'text-status-investigating' },
		Mitigated: { icon: ShieldCheck, tone: 'text-status-mitigated' },
		Resolved: { icon: CircleCheck, tone: 'text-status-resolved' }
	} as const;

	const Icon = $derived(look[status].icon);
</script>

<span class={cn('inline-flex items-center gap-1.5 text-sm', className)} data-status={status}>
	<Icon class={cn('size-4 shrink-0', look[status].tone)} aria-hidden="true" />
	<span>{statusLabel[status]}</span>
</span>

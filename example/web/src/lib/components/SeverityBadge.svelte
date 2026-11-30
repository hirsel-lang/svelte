<script lang="ts">
	import { cn } from '#lib/utils.js';
	import { severityHint, severityLabel, type Severity } from '#lib/desk/model.js';

	let { severity, class: className }: { severity: Severity['tag']; class?: string } = $props();

	const tone: Record<Severity['tag'], string> = {
		Sev1: 'bg-sev1/12 text-sev1 ring-sev1/30',
		Sev2: 'bg-sev2/14 text-sev2 ring-sev2/30',
		Sev3: 'bg-sev3/16 text-[color-mix(in_oklch,var(--sev3),var(--foreground)_35%)] ring-sev3/35',
		Sev4: 'bg-sev4/14 text-sev4 ring-sev4/30'
	};
</script>

<span
	class={cn(
		'inline-flex h-6 items-center gap-1.5 rounded-full px-2 font-mono text-[11px] font-medium tracking-tight ring-1 ring-inset',
		tone[severity],
		className
	)}
	title={severityHint[severity]}
	data-severity={severity}
>
	<span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
	{severityLabel[severity]}
</span>

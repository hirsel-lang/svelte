<script lang="ts">
	import { cn } from '#lib/utils.js';
	import { initials } from '#lib/desk/model.js';

	let {
		name,
		size = 'md',
		class: className
	}: { name: string; size?: 'sm' | 'md'; class?: string } = $props();

	// Warm hues only: clay, amber, olive, sage, teal, rust.
	const HUES = [38, 62, 95, 145, 190, 24];
	const hue = $derived(HUES[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % HUES.length]);
</script>

<span
	class={cn(
		'inline-flex shrink-0 items-center justify-center rounded-full font-medium text-[oklch(0.28_0.04_var(--hue))] ring-2 ring-background select-none dark:text-[oklch(0.95_0.03_var(--hue))]',
		size === 'sm' ? 'size-5 text-[9px]' : 'size-7 text-[11px]',
		className
	)}
	style:--hue={hue}
	style:background-color={`oklch(var(--peer-l) 0.075 ${hue})`}
	aria-hidden="true">{initials(name)}</span
>

<style>
	span {
		--peer-l: 0.86;
	}
	:global(.dark) span {
		--peer-l: 0.42;
	}
</style>

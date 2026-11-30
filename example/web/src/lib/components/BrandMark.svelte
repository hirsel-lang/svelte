<script lang="ts">
	let { class: className = '' }: { class?: string } = $props();
</script>

<span class="inline-flex items-center gap-2.5 {className}">
	<svg viewBox="0 0 32 32" class="size-7 shrink-0" aria-hidden="true">
		<rect width="32" height="32" rx="8" class="fill-primary" />
		<path
			d="M5 17h6l2.5-6 4 12 3-8 1.5 2H27"
			fill="none"
			stroke-width="2.4"
			stroke-linecap="round"
			stroke-linejoin="round"
			class="stroke-primary-foreground"
		/>
	</svg>
	<span class="font-serif text-xl leading-none font-semibold tracking-tight">SignalDesk</span>
</span>

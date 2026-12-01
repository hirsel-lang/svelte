<script lang="ts">
	import { outbox } from '../src/outbox.svelte.js';
	import { usePlace } from './place-context.js';

	let { name }: { name: string } = $props();
	const box = outbox(usePlace());
</script>

<p data-place={name}>{box.pending.map((intent) => String(intent.args)).join(',')}</p>

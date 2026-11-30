<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import IncidentSheet from '#lib/components/IncidentSheet.svelte';

	const id = $derived(/^\d{1,19}$/.test(page.params.id ?? '') ? BigInt(page.params.id ?? '0') : 0n);
</script>

<svelte:head>
	<title>#{id} · SignalDesk</title>
</svelte:head>

{#key id}
	<IncidentSheet {id} onClose={() => goto('/')} />
{/key}

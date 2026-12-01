<script lang="ts">
	import type { Place } from '../src/place.svelte.js';
	import type { offlineClient } from './fake-client.js';
	import Provider from './Provider.svelte';
	import Reader from './Reader.svelte';

	type Client = ReturnType<typeof offlineClient>;
	let { desk, notes }: { desk: Place<Client, Client>; notes: Place<Client, Client> } = $props();
</script>

<Provider place={desk}><Reader name="desk" /></Provider>
<Provider place={notes}><Reader name="notes" /></Provider>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Place } from '../src/place.svelte.js';
	import { providePlace } from './place-context.js';
	import type { offlineClient } from './fake-client.js';

	type Client = ReturnType<typeof offlineClient>;
	let { place, children }: { place: Place<Client, Client>; children: Snippet } = $props();
	// svelte-ignore state_referenced_locally
	providePlace(place);
</script>

{@render children()}

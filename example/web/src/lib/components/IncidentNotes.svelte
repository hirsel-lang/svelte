<!--
	Private notes on one incident, held in a compute machine in this tab. Adding or removing a
	line is one step; the list is one view, re-read after each step.
-->
<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { machine } from '@hirsel/svelte';
	import type { Binding } from '#notes/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { NOTE_LIMITS, NOTE_WINDOW } from '#lib/desk/notes.js';

	let { compute }: { compute: Binding } = $props();
	const doc = machine(() => compute.open.modules.notes.entries.open([], NOTE_LIMITS));
	const lines = $derived(doc.view((m) => m.view.modules.notes.entries.window(0n, NOTE_WINDOW, NOTE_LIMITS)));
	const shown = $derived(lines?.tag === 'Returned' ? lines.value : []);
	const broken = $derived(doc.current.tag === 'Unopened' || doc.current.tag === 'Retired');
	let draft = $state('');

	function add(event: SubmitEvent) {
		event.preventDefault();
		const text = draft.trim();
		if (!text) return;
		const at = BigInt(shown.length);
		const done = doc.step((m) => m.step.modules.notes.entries.apply({ tag: 'Insert', values: [at, text] }, NOTE_LIMITS));
		if (done.tag === 'Returned' && done.value.tag === 'Ok') draft = '';
	}
</script>

{#if broken}
	<p class="text-sm text-destructive" data-testid="notes-error">These notes stopped working. Reopen the incident to start again.</p>
{:else}
	<div class="grid gap-2" data-testid="incident-notes">
		{#if shown.length > 0}
			<ol class="grid gap-1 text-sm">
				{#each shown as line, index (`${index}:${line}`)}
					<li class="group flex items-start gap-2" data-testid="note">
						<span class="min-w-0 flex-1 leading-relaxed break-words">{line}</span>
						<Button
							size="icon"
							variant="ghost"
							class="size-6 opacity-60 group-hover:opacity-100"
							aria-label={`Remove note ${index + 1}`}
							onclick={() => doc.step((m) => m.step.modules.notes.entries.apply({ tag: 'Remove', value: BigInt(index) }, NOTE_LIMITS))}
						>
							<X class="size-3.5" />
						</Button>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="text-sm text-muted-foreground italic">No notes yet. Only this tab sees them.</p>
		{/if}
		<form class="flex min-w-0 gap-2" onsubmit={add}>
			<Input bind:value={draft} placeholder="Add a note" class="h-8 min-w-0 flex-1" aria-label="New note" data-testid="note-input" />
			<Button type="submit" size="sm" variant="secondary" disabled={!draft.trim()}>Add</Button>
		</form>
	</div>
{/if}

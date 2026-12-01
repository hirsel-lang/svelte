<!--
	One incident, opened from the board or straight from `/incidents/<id>`. While it is open
	this tab tells the room which incident it is looking at.
-->
<script lang="ts">
	import Eye from '@lucide/svelte/icons/eye';
	import Lock from '@lucide/svelte/icons/lock';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash from '@lucide/svelte/icons/trash-2';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import ConfirmRemove from './ConfirmRemove.svelte';
	import IncidentDialog from './IncidentDialog.svelte';
	import IncidentNotes from './IncidentNotes.svelte';
	import PeerAvatar from './PeerAvatar.svelte';
	import SeverityBadge from './SeverityBadge.svelte';
	import StatusMenu from './StatusMenu.svelte';
	import { useBoard } from '#lib/desk/context.js';
	import { report } from '#lib/desk/notify.js';
	import { ago, SEVERITIES, severityHint, severityLabel, stamp, type Severity } from '#lib/desk/model.js';
	import { now } from '#lib/desk/now.svelte.js';
	import { notesCompute } from '#lib/desk/notes.js';

	let { id, onClose }: { id: bigint; onClose: () => void } = $props();
	const board = useBoard();
	const admin = $derived(board.role === 'Admin');
	const incident = $derived(board.find(id));
	const others = $derived(board.viewers.filter((viewer) => !viewer.self && viewer.viewing === id));

	let open = $state(true);
	let editing = $state(false);
	let removing = $state(false);
	let owner = $state('');

	$effect(() => {
		board.look(id);
		return () => board.look(undefined);
	});

	// The owner field follows the incident until someone starts typing in it.
	let ownerTouched = $state(false);
	$effect.pre(() => {
		const current = incident?.assignee ?? '';
		if (!ownerTouched) owner = current;
	});

	async function rate(severity: Severity['tag']) {
		if (!incident || severity === incident.severity.tag) return;
		report(await board.rate([id], severity), `#${id} is now ${severityLabel[severity]}.`);
	}

	async function assign(event: SubmitEvent) {
		event.preventDefault();
		if (!incident || owner.trim() === incident.assignee) return;
		const who = owner.trim();
		if (report(await board.assign([id], who), who ? `#${id} assigned to ${who}.` : `#${id} unassigned.`)) {
			ownerTouched = false;
		}
	}
</script>

<Sheet.Root
	bind:open
	onOpenChange={(value) => {
		if (!value) onClose();
	}}
>
	<Sheet.Content class="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md" data-testid="incident-sheet">
		{#if incident}
			<Sheet.Header class="gap-2 border-b px-6 pt-6 pb-5">
				<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
					<span class="font-mono" data-testid="sheet-id">#{incident.id}</span>
					<span aria-hidden="true">·</span>
					<span class="font-mono">{incident.service}</span>
					{#if incident.restricted}
						<span class="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-primary">
							<Lock class="size-3" /> Restricted
						</span>
					{/if}
				</div>
				<Sheet.Title class="pr-8 font-serif text-2xl leading-tight" data-testid="sheet-title">{incident.title}</Sheet.Title>
				<Sheet.Description class="sr-only">Incident #{incident.id}</Sheet.Description>
				{#if others.length}
					<div class="mt-1 flex items-center gap-2 text-xs text-muted-foreground" data-testid="viewing-now">
						<Eye class="size-3.5" />
						<span class="flex">
							{#each others as viewer (viewer.peer)}
								<PeerAvatar name={viewer.name} size="sm" class="-ml-1 first:ml-0" />
							{/each}
						</span>
						<span>{others.map((viewer) => viewer.name).join(', ')} {others.length === 1 ? 'is' : 'are'} viewing this incident</span>
					</div>
				{/if}
			</Sheet.Header>

			<div class="grid gap-6 px-6 py-5">
				<dl class="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center sm:grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
					<dt class="text-muted-foreground">Status</dt>
					<dd><StatusMenu {incident} class="mx-0" /></dd>

					<dt class="text-muted-foreground">Severity</dt>
					<dd>
						{#if admin}
							<Select.Root type="single" value={incident.severity.tag} onValueChange={(value) => rate(value as Severity['tag'])}>
								<Select.Trigger size="sm" class="h-8 w-auto gap-2 border-transparent px-2 shadow-none hover:bg-muted" aria-label="Severity">
									<SeverityBadge severity={incident.severity.tag} />
								</Select.Trigger>
								<Select.Content>
									{#each SEVERITIES as option (option)}
										<Select.Item value={option} label={option}>
											<SeverityBadge severity={option} />
											<span class="text-muted-foreground">{severityHint[option]}</span>
										</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						{:else}
							<SeverityBadge severity={incident.severity.tag} />
						{/if}
					</dd>

					<dt class="text-muted-foreground">Owner</dt>
					<dd>
						{#if admin}
							<form class="flex min-w-0 gap-2" onsubmit={assign}>
								<Input
									bind:value={owner}
									oninput={() => (ownerTouched = true)}
									placeholder="Unassigned"
									class="h-8 min-w-0 flex-1"
									aria-label="Owner"
									data-testid="owner-input"
								/>
								<Button type="submit" size="sm" variant="secondary" disabled={owner.trim() === incident.assignee}>
									Assign
								</Button>
							</form>
						{:else}
							<span class={incident.assignee ? '' : 'text-muted-foreground italic'}>{incident.assignee || 'Unassigned'}</span>
						{/if}
					</dd>

					<dt class="text-muted-foreground">Opened</dt>
					<dd>{incident.opened_by} · {stamp(incident.opened_ms)}</dd>

					<dt class="text-muted-foreground">Updated</dt>
					<dd>{ago(incident.updated_ms, now.current)}</dd>
				</dl>

				<Separator />

				<section class="grid gap-2">
					<h3 class="text-sm font-semibold">Summary</h3>
					{#if incident.summary}
						<p class="text-sm leading-relaxed text-pretty">{incident.summary}</p>
					{:else}
						<p class="text-sm text-muted-foreground italic">No summary yet.</p>
					{/if}
				</section>

				<section class="grid gap-2">
					<h3 class="text-sm font-semibold">Notes</h3>
					{#await notesCompute}
						<Skeleton class="h-8 w-full" />
					{:then compute}
						{#key id}
							<IncidentNotes {compute} />
						{/key}
					{/await}
				</section>
			</div>

			<Sheet.Footer class="mt-auto flex-row gap-2 border-t px-6 py-4">
				{#if admin}
					<Button variant="outline" onclick={() => (editing = true)} data-testid="edit-incident">
						<Pencil /> Edit
					</Button>
					<Button variant="destructive" onclick={() => (removing = true)} data-testid="remove-incident">
						<Trash /> Remove
					</Button>
				{:else}
					<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
						<Lock class="size-3.5" /> Read-only. The Place refuses writes from Viewers.
					</p>
				{/if}
			</Sheet.Footer>
		{:else if board.incidents === undefined}
			<div class="grid gap-4 p-6">
				<Skeleton class="h-4 w-24" />
				<Skeleton class="h-8 w-3/4" />
				<Skeleton class="h-32 w-full" />
			</div>
		{:else}
			<Sheet.Header class="px-6 pt-6">
				<Sheet.Title class="font-serif text-2xl">Incident #{id} isn’t on your desk</Sheet.Title>
				<Sheet.Description>It was removed, or it is restricted to admins.</Sheet.Description>
			</Sheet.Header>
			<div class="px-6 py-4">
				<Button variant="outline" onclick={onClose}>Back to the board</Button>
			</div>
		{/if}
	</Sheet.Content>
</Sheet.Root>

{#if incident}
	<IncidentDialog bind:open={editing} {incident} />
	<ConfirmRemove bind:open={removing} incidents={[incident]} onRemoved={onClose} />
{/if}

<!--
	Create or edit an incident. The form sends what was typed; the Place validates it and a
	field refusal comes back typed, so it lands under the field it names.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import SeverityBadge from './SeverityBadge.svelte';
	import { useBoard } from '#lib/desk/context.js';
	import { report } from '#lib/desk/notify.js';
	import {
		SEVERITIES,
		severityHint,
		type Field,
		type Incident,
		type Refusal,
		type Severity
	} from '#lib/desk/model.js';

	let {
		open = $bindable(false),
		incident,
		onSaved
	}: { open?: boolean; incident?: Incident; onSaved?: (id: bigint) => void } = $props();

	const board = useBoard();

	let title = $state('');
	let service = $state('');
	let summary = $state('');
	let assignee = $state('');
	let severity = $state<Severity['tag']>('Sev3');
	let restricted = $state(false);
	let errors = $state<Partial<Record<Field, string>>>({});
	let saving = $state(false);

	// Each opening starts from the incident (or a blank draft) as it is at that moment; live
	// updates while the dialog is open do not overwrite what is being typed.
	let wasOpen = false;
	$effect.pre(() => {
		if (open && !wasOpen) {
			untrack(() => {
				title = incident?.title ?? '';
				service = incident?.service ?? '';
				summary = incident?.summary ?? '';
				assignee = incident?.assignee ?? '';
				severity = incident?.severity.tag ?? 'Sev3';
				restricted = incident?.restricted ?? false;
				errors = {};
			});
		}
		wasOpen = open;
	});

	function fieldRefusal(refusal: Refusal | undefined): boolean {
		if (refusal?.tag !== 'Invalid') return false;
		const [field, message] = refusal.values;
		errors = { [field.tag]: message };
		return true;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		saving = true;
		errors = {};
		try {
			const settled = incident
				? await board.save({ id: incident.id, title, service, summary, assignee, restricted })
				: await board.open({ title, service, summary, assignee, restricted, severity: { tag: severity } });
			if (!settled.ok && fieldRefusal(settled.refusal)) return;
			if (report(settled, incident ? `Saved #${incident.id}.` : `Opened #${settled.ok ? settled.value : ''}.`)) {
				open = false;
				onSaved?.(settled.value);
			}
		} finally {
			saving = false;
		}
	}
</script>

{#snippet problem(field: Field)}
	{#if errors[field]}
		<p class="text-xs text-destructive" id={`${field}-error`} data-testid={`error-${field}`}>{errors[field]}</p>
	{/if}
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<form onsubmit={submit} class="grid gap-5" novalidate data-testid="incident-form">
			<Dialog.Header>
				<Dialog.Title class="font-serif text-xl">
					{incident ? `Edit #${incident.id}` : 'Open an incident'}
				</Dialog.Title>
				<Dialog.Description>
					{incident
						? 'Status, severity and owner change from the incident panel.'
						: 'The Place checks every field and names any it refuses.'}
				</Dialog.Description>
			</Dialog.Header>

			<div class="grid gap-2">
				<Label for="title">Title</Label>
				<Input
					id="title"
					name="title"
					bind:value={title}
					placeholder="Checkout latency above 2 s"
					aria-invalid={errors.Title ? true : undefined}
					aria-describedby={errors.Title ? 'Title-error' : undefined}
				/>
				{@render problem('Title')}
			</div>

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="grid gap-2">
					<Label for="service">Service</Label>
					<Input
						id="service"
						name="service"
						bind:value={service}
						placeholder="checkout-api"
						class="font-mono"
						aria-invalid={errors.Service ? true : undefined}
						aria-describedby={errors.Service ? 'Service-error' : undefined}
					/>
					{@render problem('Service')}
				</div>
				<div class="grid gap-2">
					<Label for="assignee">Assignee</Label>
					<Input
						id="assignee"
						name="assignee"
						bind:value={assignee}
						placeholder="Unassigned"
						aria-invalid={errors.Assignee ? true : undefined}
						aria-describedby={errors.Assignee ? 'Assignee-error' : undefined}
					/>
					{@render problem('Assignee')}
				</div>
			</div>

			{#if !incident}
				<div class="grid gap-2">
					<Label for="severity">Severity</Label>
					<Select.Root type="single" bind:value={severity}>
						<Select.Trigger id="severity" class="w-full" data-testid="severity-select">
							<SeverityBadge {severity} />
							<span class="truncate text-muted-foreground">{severityHint[severity]}</span>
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
				</div>
			{/if}

			<div class="grid gap-2">
				<Label for="summary">Summary</Label>
				<Textarea
					id="summary"
					name="summary"
					bind:value={summary}
					rows={3}
					placeholder="What customers see, and what you know so far."
					aria-invalid={errors.Summary ? true : undefined}
				/>
				{@render problem('Summary')}
			</div>

			<label class="flex items-start gap-3 rounded-lg border p-3">
				<Switch bind:checked={restricted} class="mt-0.5" data-testid="restricted-switch" />
				<span class="grid gap-0.5">
					<span class="text-sm font-medium">Restricted</span>
					<span class="text-xs text-muted-foreground">
						Only admins see it. The Place keeps it out of every Viewer’s board and feed.
					</span>
				</span>
			</label>

			<Dialog.Footer>
				<Button type="button" variant="ghost" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit" disabled={saving} data-testid="save-incident">
					{saving ? 'Saving…' : incident ? 'Save changes' : 'Open incident'}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

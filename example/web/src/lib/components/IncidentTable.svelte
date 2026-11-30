<script lang="ts">
	import {
		getCoreRowModel,
		getSortedRowModel,
		type ColumnDef,
		type RowSelectionState,
		type SortingState
	} from '@tanstack/table-core';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import Inbox from '@lucide/svelte/icons/inbox';
	import Lock from '@lucide/svelte/icons/lock';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import Trash from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { goto } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { createSvelteTable, FlexRender, renderSnippet } from '#lib/components/ui/data-table/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import ConfirmRemove from './ConfirmRemove.svelte';
	import IncidentDialog from './IncidentDialog.svelte';
	import RowViewers from './RowViewers.svelte';
	import SeverityBadge from './SeverityBadge.svelte';
	import StatusBadge from './StatusBadge.svelte';
	import StatusMenu from './StatusMenu.svelte';
	import { useBoard } from '#lib/desk/context.js';
	import { report } from '#lib/desk/notify.js';
	import {
		ago,
		SEVERITIES,
		severityLabel,
		STATUSES,
		statusLabel,
		type Incident,
		type Severity,
		type Status
	} from '#lib/desk/model.js';
	import { now } from '#lib/desk/now.svelte.js';
	import { cn } from '#lib/utils.js';

	const board = useBoard();
	const admin = $derived(board.role === 'Admin');

	type View = 'open' | 'all' | 'resolved';
	let view = $state<View>('open');
	let query = $state('');
	let sorting = $state<SortingState>([]);
	let rowSelection = $state<RowSelectionState>({});
	let creating = $state(false);
	let removing = $state(false);

	const rows = $derived.by(() => {
		const all = board.incidents ?? [];
		const needle = query.trim().toLowerCase();
		return all.filter((item) => {
			if (view === 'open' && item.status.tag === 'Resolved') return false;
			if (view === 'resolved' && item.status.tag !== 'Resolved') return false;
			if (!needle) return true;
			return (
				`#${item.id}`.includes(needle) ||
				item.title.toLowerCase().includes(needle) ||
				item.service.toLowerCase().includes(needle) ||
				item.assignee.toLowerCase().includes(needle)
			);
		});
	});

	const counts = $derived.by(() => {
		const all = board.incidents ?? [];
		const resolved = all.filter((item) => item.status.tag === 'Resolved').length;
		return { open: all.length - resolved, all: all.length, resolved };
	});

	// Selection follows the rows: an incident that leaves the board leaves the selection.
	const selected = $derived(
		(board.incidents ?? []).filter((item) => rowSelection[item.id.toString()])
	);

	const rank = (tag: Severity['tag']) => SEVERITIES.indexOf(tag);
	const columns: ColumnDef<Incident>[] = [
		{
			id: 'select',
			header: ({ table }) =>
				renderSnippet(selectAll, {
					checked: table.getIsAllRowsSelected(),
					indeterminate: table.getIsSomeRowsSelected(),
					toggle: (value: boolean) => table.toggleAllRowsSelected(value)
				}),
			cell: ({ row }) =>
				renderSnippet(selectOne, {
					id: row.original.id,
					checked: row.getIsSelected(),
					toggle: (value: boolean) => row.toggleSelected(value)
				}),
			enableSorting: false
		},
		{
			id: 'id',
			accessorFn: (item) => item.id,
			header: ({ column }) => renderSnippet(sortable, { label: '#', column }),
			cell: ({ row }) => renderSnippet(idCell, row.original),
			sortingFn: (a, b) => (a.original.id < b.original.id ? -1 : a.original.id > b.original.id ? 1 : 0)
		},
		{
			id: 'title',
			accessorFn: (item) => item.title,
			header: ({ column }) => renderSnippet(sortable, { label: 'Incident', column }),
			cell: ({ row }) => renderSnippet(titleCell, row.original)
		},
		{
			id: 'severity',
			accessorFn: (item) => rank(item.severity.tag),
			header: ({ column }) => renderSnippet(sortable, { label: 'Severity', column }),
			cell: ({ row }) => renderSnippet(severityCell, row.original)
		},
		{
			id: 'status',
			accessorFn: (item) => STATUSES.indexOf(item.status.tag),
			header: ({ column }) => renderSnippet(sortable, { label: 'Status', column }),
			cell: ({ row }) => renderSnippet(statusCell, row.original)
		},
		{
			id: 'assignee',
			accessorFn: (item) => item.assignee,
			header: ({ column }) => renderSnippet(sortable, { label: 'Owner', column }),
			cell: ({ row }) => renderSnippet(assigneeCell, row.original)
		},
		{
			id: 'updated',
			accessorFn: (item) => Number(item.updated_ms),
			header: ({ column }) => renderSnippet(sortable, { label: 'Updated', column }),
			cell: ({ row }) => renderSnippet(updatedCell, row.original)
		}
	];

	const narrow: Record<string, string> = {
		select: 'w-10',
		id: 'hidden w-14 md:table-cell',
		severity: 'hidden w-28 md:table-cell',
		status: 'w-40',
		assignee: 'hidden w-36 lg:table-cell',
		updated: 'hidden w-32 xl:table-cell'
	};

	const table = createSvelteTable({
		get data() {
			return rows;
		},
		get columns() {
			return admin ? columns : columns.filter((column) => column.id !== 'select');
		},
		state: {
			get sorting() {
				return sorting;
			},
			get rowSelection() {
				return rowSelection;
			}
		},
		getRowId: (item) => item.id.toString(),
		enableRowSelection: () => admin,
		onSortingChange: (updater) => {
			sorting = typeof updater === 'function' ? updater(sorting) : updater;
		},
		onRowSelectionChange: (updater) => {
			rowSelection = typeof updater === 'function' ? updater(rowSelection) : updater;
		},
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel()
	});

	function openRow(event: MouseEvent, item: Incident) {
		const target = event.target as HTMLElement;
		if (target.closest('button, a, input, [role="checkbox"], [role="menuitem"]')) return;
		void goto(`/incidents/${item.id}`);
	}

	async function bulk(run: () => ReturnType<typeof board.move>, done: string) {
		if (report(await run(), done)) rowSelection = {};
	}

	const ids = () => selected.map((item) => item.id);
</script>

{#snippet selectAll(props: { checked: boolean; indeterminate: boolean; toggle: (value: boolean) => void })}
	<Checkbox
		checked={props.checked}
		indeterminate={props.indeterminate}
		onCheckedChange={(value) => props.toggle(!!value)}
		aria-label="Select every incident shown"
	/>
{/snippet}

{#snippet selectOne(props: { id: bigint; checked: boolean; toggle: (value: boolean) => void })}
	<Checkbox
		checked={props.checked}
		onCheckedChange={(value) => props.toggle(!!value)}
		aria-label={`Select #${props.id}`}
		data-testid="row-select"
	/>
{/snippet}

{#snippet sortable(props: { label: string; column: { getIsSorted(): false | 'asc' | 'desc'; toggleSorting(desc?: boolean): void } })}
	{@const sorted = props.column.getIsSorted()}
	<button
		type="button"
		class="-ml-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 hover:bg-muted hover:text-foreground"
		onclick={() => props.column.toggleSorting(sorted === 'asc')}
	>
		{props.label}
		{#if sorted === 'asc'}<ArrowUp class="size-3" />{:else if sorted === 'desc'}<ArrowDown class="size-3" />{:else}<ArrowUpDown class="size-3 opacity-40" />{/if}
	</button>
{/snippet}

{#snippet idCell(item: Incident)}
	<span class="font-mono text-xs text-muted-foreground">#{item.id}</span>
{/snippet}

{#snippet titleCell(item: Incident)}
	<div class="flex min-w-0 items-start gap-2.5">
		<span
			class={cn('mt-1.5 size-2 shrink-0 rounded-full md:hidden', {
				'bg-sev1': item.severity.tag === 'Sev1',
				'bg-sev2': item.severity.tag === 'Sev2',
				'bg-sev3': item.severity.tag === 'Sev3',
				'bg-sev4': item.severity.tag === 'Sev4'
			})}
			aria-hidden="true"
		></span>
		<div class="min-w-0 flex-1">
			<a
				href={`/incidents/${item.id}`}
				class="line-clamp-2 font-medium underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
				data-testid="incident-link"
			>
				{item.title}
			</a>
			<div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
				<span class="font-mono md:hidden">#{item.id}</span>
				<span class="font-mono">{item.service}</span>
				{#if item.restricted}
					<span class="inline-flex items-center gap-1 text-primary" data-testid="restricted-badge">
						<Lock class="size-3" /> Restricted
					</span>
				{/if}
				<RowViewers id={item.id} />
			</div>
		</div>
	</div>
{/snippet}

{#snippet severityCell(item: Incident)}
	<SeverityBadge severity={item.severity.tag} />
{/snippet}

{#snippet statusCell(item: Incident)}
	<StatusMenu incident={item} class="-my-1.5" />
{/snippet}

{#snippet assigneeCell(item: Incident)}
	{#if item.assignee}
		<span class="truncate text-sm">{item.assignee}</span>
	{:else}
		<span class="text-sm text-muted-foreground italic">Unassigned</span>
	{/if}
{/snippet}

{#snippet updatedCell(item: Incident)}
	<span class="text-sm whitespace-nowrap text-muted-foreground tabular-nums">{ago(item.updated_ms, now.current)}</span>
{/snippet}

<section class="rounded-xl border bg-card" aria-labelledby="board-heading">
	<div class="flex flex-wrap items-center gap-3 border-b px-4 py-3">
		<h2 id="board-heading" class="mr-auto text-lg font-semibold">Incidents</h2>
		<Tabs.Root bind:value={view}>
			<Tabs.List>
				<Tabs.Trigger value="open" data-testid="view-open">Open <span class="ml-1 tabular-nums opacity-60">{counts.open}</span></Tabs.Trigger>
				<Tabs.Trigger value="resolved">Resolved <span class="ml-1 tabular-nums opacity-60">{counts.resolved}</span></Tabs.Trigger>
				<Tabs.Trigger value="all" data-testid="view-all">All <span class="ml-1 tabular-nums opacity-60">{counts.all}</span></Tabs.Trigger>
			</Tabs.List>
		</Tabs.Root>
		<div class="relative order-last w-full sm:order-none sm:w-56">
			<Search class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input bind:value={query} placeholder="Search incidents" class="pl-8" aria-label="Search incidents" type="search" />
		</div>
		{#if admin}
			<Button onclick={() => (creating = true)} data-testid="new-incident">
				<Plus /> New incident
			</Button>
		{/if}
	</div>

	{#if admin && selected.length}
		<div
			class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2 text-sm"
			data-testid="bulk-bar"
			role="toolbar"
			aria-label="Selected incidents"
		>
			<span class="mr-1 font-medium tabular-nums">{selected.length} selected</span>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="outline" size="sm" data-testid="bulk-move">Move to…</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start">
					{#each STATUSES as status (status)}
						<DropdownMenu.Item
							onSelect={() => bulk(() => board.move(ids(), status as Status['tag']), `Moved ${selected.length} to ${statusLabel[status]}.`)}
							data-testid={`bulk-move-${status}`}
						>
							<StatusBadge {status} />
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="outline" size="sm">Severity…</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start">
					{#each SEVERITIES as severity (severity)}
						<DropdownMenu.Item onSelect={() => bulk(() => board.rate(ids(), severity), `Rated ${selected.length} ${severityLabel[severity]}.`)}>
							<SeverityBadge {severity} />
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<Button variant="destructive" size="sm" onclick={() => (removing = true)} data-testid="bulk-remove">
				<Trash /> Remove
			</Button>
			<Button variant="ghost" size="sm" class="ml-auto" onclick={() => (rowSelection = {})}>
				<X /> Clear
			</Button>
		</div>
	{/if}

	<Table.Root class="table-fixed" data-testid="incident-table">
		<Table.Header>
			{#each table.getHeaderGroups() as group (group.id)}
				<Table.Row class="hover:bg-transparent">
					{#each group.headers as header (header.id)}
						<Table.Head class={cn('text-xs font-medium text-muted-foreground', narrow[header.column.id])}>
							{#if !header.isPlaceholder}
								<FlexRender content={header.column.columnDef.header} context={header.getContext()} />
							{/if}
						</Table.Head>
					{/each}
				</Table.Row>
			{/each}
		</Table.Header>
		<Table.Body>
			{#if board.incidents === undefined}
				{#each [0, 1, 2, 3, 4] as i (i)}
					<Table.Row>
						<Table.Cell colspan={columns.length}><Skeleton class="h-9 w-full" /></Table.Cell>
					</Table.Row>
				{/each}
			{:else}
				{#each table.getRowModel().rows as row (row.id)}
					<Table.Row
						data-state={row.getIsSelected() ? 'selected' : undefined}
						data-testid="incident-row"
						data-id={row.id}
						class="cursor-pointer"
						onclick={(event: MouseEvent) => openRow(event, row.original)}
					>
						{#each row.getVisibleCells() as cell (cell.id)}
							<Table.Cell class={cn('py-2.5 align-top whitespace-normal', narrow[cell.column.id])}>
								<FlexRender content={cell.column.columnDef.cell} context={cell.getContext()} />
							</Table.Cell>
						{/each}
					</Table.Row>
				{:else}
					<Table.Row class="hover:bg-transparent">
						<Table.Cell colspan={columns.length} class="py-14 text-center">
							<Inbox class="mx-auto mb-2 size-6 text-muted-foreground" />
							<p class="font-medium">{query ? 'Nothing matches that search.' : view === 'resolved' ? 'Nothing resolved yet.' : 'The desk is quiet.'}</p>
							<p class="text-sm text-muted-foreground">
								{admin ? 'Open an incident when something breaks.' : 'New incidents appear here as they are opened.'}
							</p>
						</Table.Cell>
					</Table.Row>
				{/each}
			{/if}
		</Table.Body>
	</Table.Root>
</section>

<IncidentDialog bind:open={creating} onSaved={(id) => goto(`/incidents/${id}`)} />
<ConfirmRemove bind:open={removing} incidents={selected} onRemoved={() => (rowSelection = {})} />

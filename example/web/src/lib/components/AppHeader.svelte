<script lang="ts">
	import LogOut from '@lucide/svelte/icons/log-out';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import BrandMark from './BrandMark.svelte';
	import ConnectionStatus from './ConnectionStatus.svelte';
	import PeerAvatar from './PeerAvatar.svelte';
	import PresenceStack from './PresenceStack.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import { useBoard } from '#lib/desk/context.js';
	import { desk } from '#lib/desk/session.svelte.js';

	const board = useBoard();
	const operator = $derived(desk.session?.operator ?? '');
</script>

<header class="sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
	<div class="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
		<a href="/" class="rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" aria-label="SignalDesk board">
			<BrandMark />
		</a>
		<span class="hidden text-sm text-muted-foreground lg:inline">Incident &amp; service triage</span>
		<div class="ml-auto flex items-center gap-2 sm:gap-3">
			<div class="hidden sm:block"><PresenceStack /></div>
			<ConnectionStatus status={board.place.status} />
			<ThemeToggle />
			<DropdownMenu.Root>
				<DropdownMenu.Trigger
					class="flex items-center gap-2 rounded-full py-0.5 pr-0.5 pl-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:pl-2.5"
					data-testid="account"
				>
					<span class="hidden text-right leading-tight sm:block">
						<span class="block text-sm font-medium">{operator}</span>
						<span class="block text-[11px] text-muted-foreground" data-testid="role">{board.role}</span>
					</span>
					<PeerAvatar name={operator} />
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-56">
					<DropdownMenu.Label>
						<p class="font-medium">{operator}</p>
						<p class="text-xs font-normal text-muted-foreground">
							{board.role === 'Admin' ? 'Admin · sees restricted incidents' : 'Viewer · read-only'}
						</p>
					</DropdownMenu.Label>
					<DropdownMenu.Separator />
					<DropdownMenu.Item onSelect={() => desk.signOut()} data-testid="sign-out">
						<LogOut />
						Sign out
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
	</div>
</header>

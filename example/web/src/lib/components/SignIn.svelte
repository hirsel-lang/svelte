<script lang="ts">
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import Eye from '@lucide/svelte/icons/eye';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import BrandMark from './BrandMark.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import { desk } from '#lib/desk/session.svelte.js';
	import type { Role } from '#lib/desk/model.js';
	import { cn } from '#lib/utils.js';

	let role = $state<Role>('Admin');
	let operator = $state('Rosa Diaz');
	let passcode = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);

	const roles = [
		{ value: 'Admin', icon: ShieldCheck, title: 'Admin', detail: 'Opens, triages and removes. Sees restricted incidents.' },
		{ value: 'Viewer', icon: Eye, title: 'Viewer', detail: 'Reads public incidents. Every write is refused.' }
	] as const;

	function pick(next: Role) {
		role = next;
		if (operator === 'Rosa Diaz' || operator === 'Theo Brandt') {
			operator = next === 'Admin' ? 'Rosa Diaz' : 'Theo Brandt';
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			error = await desk.signIn(operator.trim(), role, passcode);
		} catch (cause) {
			error = cause instanceof Error ? `Could not reach the Place (${cause.message}).` : 'Could not reach the Place.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="relative grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
	<aside class="relative hidden overflow-hidden border-r bg-secondary/60 p-12 lg:flex lg:flex-col">
		<BrandMark />
		<div class="mt-auto max-w-md">
			<p class="font-serif text-4xl leading-[1.1] font-medium tracking-tight text-balance">
				Every incident, every hand on it, as it happens.
			</p>
			<p class="mt-4 text-muted-foreground">
				One Hirsel Place serves this page, signs your session, stores the desk and streams
				every change to each open tab. There is no other server.
			</p>
		</div>
		<svg class="pointer-events-none absolute -right-24 bottom-40 w-[520px] text-primary/15" viewBox="0 0 400 120" aria-hidden="true">
			<path d="M0 70h90l18-40 30 80 24-56 14 16h224" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
		</svg>
	</aside>

	<main class="flex flex-col px-4 py-6 sm:px-10">
		<div class="flex items-center justify-between">
			<span class="lg:invisible"><BrandMark /></span>
			<ThemeToggle />
		</div>
		<div class="m-auto w-full max-w-sm py-10">
			<h1 class="text-3xl font-semibold tracking-tight">Sign in to the desk</h1>
			<p class="mt-2 text-sm text-muted-foreground">
				The Place checks your passcode and signs a session token for an hour.
			</p>

			{#if desk.notice}
				<Alert.Root class="mt-6" data-testid="notice">
					<Alert.Description>{desk.notice}</Alert.Description>
				</Alert.Root>
			{/if}

			<form class="mt-8 grid gap-5" onsubmit={submit} data-testid="sign-in">
				<fieldset class="grid gap-2">
					<legend class="mb-2 text-sm font-medium">Role</legend>
					<div class="grid grid-cols-2 gap-2">
						{#each roles as option (option.value)}
							<label
								class={cn(
									'flex cursor-pointer flex-col gap-1 rounded-lg border bg-card p-3 text-sm transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
									role === option.value ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/60'
								)}
							>
								<input
									type="radio"
									name="role"
									value={option.value}
									checked={role === option.value}
									onchange={() => pick(option.value)}
									class="sr-only"
									data-testid={`role-${option.value}`}
								/>
								<span class="flex items-center gap-1.5 font-medium"><option.icon class="size-4 text-primary" />{option.title}</span>
								<span class="text-xs leading-snug text-muted-foreground">{option.detail}</span>
							</label>
						{/each}
					</div>
				</fieldset>
				<div class="grid gap-2">
					<Label for="operator">Your name</Label>
					<Input id="operator" bind:value={operator} autocomplete="name" data-testid="operator" />
				</div>
				<div class="grid gap-2">
					<Label for="passcode">Passcode</Label>
					<Input id="passcode" type="password" bind:value={passcode} autocomplete="current-password" data-testid="passcode" />
					<p class="text-xs text-muted-foreground">
						Demo passcodes: <code class="font-mono">admin-demo</code> and <code class="font-mono">viewer-demo</code>.
					</p>
				</div>
				{#if error}
					<p class="text-sm text-destructive" role="alert" data-testid="sign-in-error">{error}</p>
				{/if}
				<Button type="submit" size="lg" disabled={busy} data-testid="sign-in-submit">
					{busy ? 'Signing in…' : `Sign in as ${role === 'Admin' ? 'an admin' : 'a viewer'}`}
				</Button>
			</form>
		</div>
	</main>
</div>

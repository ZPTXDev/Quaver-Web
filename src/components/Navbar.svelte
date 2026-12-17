<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ThemePicker } from '$components';
	import { Logo, LogoExpanded } from '$components/icons';
	import { state as states } from '$lib/states.svelte';
	import { getInitials, getUserAvatarURL, preload, signout, type WebUser } from '$lib/util';
	import { checkQuaverCompatibility } from '$lib/version';
	import { onMount, type Snippet } from 'svelte';
	import { scale } from 'svelte/transition';

	let {
		user,
		leftSnippet,
		centerSnippet
	}: {
		user: WebUser;
		leftSnippet?: Snippet;
		centerSnippet?: Snippet;
	} = $props();

	let menuOpen = $state(false);
	let menuWrapper: HTMLDivElement | null = $state(null);

	let isDashboard = $derived(page.url.pathname === '/dashboard');
	let displayName = $derived(user.global_name || user.username || 'User');
	let serverCompatibility = $derived(
		states.serverVersion
			? checkQuaverCompatibility(states.serverVersion, states.serverCapabilities)
			: null
	);

	function handleWindowClick(event: MouseEvent) {
		if (!menuOpen || !menuWrapper) return;
		if (!menuWrapper.contains(event.target as Node)) {
			menuOpen = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (menuOpen && event.key === 'Escape') {
			menuOpen = false;
		}
	}

	async function handleSignout() {
		menuOpen = false;
		await signout();
		await goto('/');
	}

	onMount(() => {
		window.addEventListener('click', handleWindowClick);
		window.addEventListener('keydown', handleKeydown);
		return () => {
			window.removeEventListener('click', handleWindowClick);
			window.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

<header class="w-full h-14 sm:h-16 px-3 sm:px-5 flex items-center justify-between gap-3 bg-canvas shrink-0 z-30">
	<div class="flex items-center gap-2.5 min-w-0 shrink-0">
		<a
			href="/dashboard"
			aria-label="Quaver Dashboard"
			class="flex items-center gap-2 text-ink hover:opacity-85 transition-opacity shrink-0"
		>
			<span class="hidden sm:block w-28">
				<LogoExpanded />
			</span>
			<span class="sm:hidden w-8 h-8 flex items-center justify-center rounded-xl bg-brand-soft text-brand">
				<span class="w-5 h-5 inline-block">
					<Logo />
				</span>
			</span>
		</a>

		{#if !isDashboard}
			<a
				href="/dashboard"
				title="Home"
				aria-label="Back to Dashboard"
				class="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full bg-elevated hover:bg-highlight border border-subtle text-ink-secondary hover:text-ink transition-colors shrink-0"
			>
				<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5" />
				</svg>
			</a>
		{/if}

		{#if leftSnippet}
			{@render leftSnippet()}
		{/if}
	</div>

	{#if centerSnippet}
		<div class="flex-1 flex items-center justify-center min-w-0 max-w-xl">
			{@render centerSnippet()}
		</div>
	{/if}

	<div class="flex items-center gap-2 shrink-0">
		<ThemePicker />

		<div bind:this={menuWrapper} class="relative">
			<button
				id="avatar-menu"
				type="button"
				aria-haspopup="true"
				aria-expanded={menuOpen}
				aria-label="Account menu"
				onclick={() => (menuOpen = !menuOpen)}
				class="flex items-center gap-2 rounded-full border border-subtle bg-elevated hover:bg-highlight p-1 sm:pe-3 transition-colors cursor-pointer"
			>
				<div class="h-7 w-7 rounded-full overflow-hidden bg-highlight flex items-center justify-center text-xs font-semibold text-ink shrink-0">
					{#if user.avatar}
						{#await preload(getUserAvatarURL(user)) then source}
							{#if source}
								<img src={source} alt={displayName} class="h-full w-full object-cover" />
							{:else}
								{getInitials(displayName)}
							{/if}
						{/await}
					{:else}
						{getInitials(displayName)}
					{/if}
				</div>
				<span class="hidden lg:inline max-w-28 truncate text-xs font-semibold text-ink">
					{displayName}
				</span>
			</button>

			{#if menuOpen}
				<div
					transition:scale={{ duration: 150, start: 0.96 }}
					role="menu"
					class="absolute right-0 top-full mt-2 z-50 w-60 rounded-2xl border border-subtle bg-overlay p-1.5 shadow-2xl"
				>
					<div class="flex items-center gap-2.5 px-3 py-2.5">
						<div class="h-9 w-9 rounded-full overflow-hidden bg-highlight flex items-center justify-center text-xs font-semibold text-ink shrink-0">
							{#if user.avatar}
								{#await preload(getUserAvatarURL(user)) then source}
									{#if source}
										<img src={source} alt={displayName} class="h-full w-full object-cover" />
									{:else}
										{getInitials(displayName)}
									{/if}
								{/await}
							{:else}
								{getInitials(displayName)}
							{/if}
						</div>
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-semibold text-ink">
								{displayName}
							</div>
							<div class="truncate text-xs text-ink-muted">
								@{user.username}{user.discriminator && user.discriminator !== '0' ? `#${user.discriminator}` : ''}
							</div>
						</div>
					</div>

					<div class="my-1 h-px bg-subtle"></div>

					{#if !isDashboard}
						<a
							href="/dashboard"
							onclick={() => (menuOpen = false)}
							role="menuitem"
							class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-highlight transition-colors"
						>
							<svg class="w-4 h-4 text-ink-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5" />
							</svg>
							<span>All Servers</span>
						</a>
					{/if}

					{#if serverCompatibility}
						<div
							title={states.serverVersion ?? undefined}
							class="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-ink-secondary"
						>
							<div class="flex items-center gap-2 min-w-0">
								<span
									class="h-2 w-2 rounded-full shrink-0 {serverCompatibility.status === 'compatible'
										? 'bg-live'
										: serverCompatibility.status === 'outdated-critical'
											? 'bg-rose-500'
											: 'bg-amber-400'}"
								></span>
								<span class="truncate font-medium">
									Quaver {serverCompatibility.parsed
										? `v${serverCompatibility.parsed.core}`
										: states.serverVersion}
								</span>
							</div>
							<span
								class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold {serverCompatibility.status ===
								'compatible'
									? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
									: serverCompatibility.status === 'outdated-critical'
										? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
										: 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}"
							>
								{#if serverCompatibility.status === 'compatible'}
									Compatible
								{:else if serverCompatibility.status === 'outdated-critical'}
									Unsupported
								{:else if serverCompatibility.status === 'outdated-partial'}
									Update
								{:else if serverCompatibility.status === 'newer-major'}
									Newer
								{:else}
									Unknown
								{/if}
							</span>
						</div>
						<div class="my-1 h-px bg-subtle"></div>
					{/if}

					<button
						type="button"
						role="menuitem"
						onclick={handleSignout}
						class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-500 dark:text-rose-400 hover:bg-highlight transition-colors cursor-pointer"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" />
						</svg>
						<span>Sign out</span>
					</button>
				</div>
			{/if}
		</div>
	</div>
</header>

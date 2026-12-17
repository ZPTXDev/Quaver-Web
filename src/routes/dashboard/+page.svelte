<svelte:head>
	<title>Home | Quaver</title>
</svelte:head>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { GuildCard, GuildSelector, Navbar, VersionBanner } from '$components';
	import { dashboardHeadline, initialWebUserState, nowPlayingHeadline } from '$lib/constants';
	import { recordServerVersion, state as states } from '$lib/states.svelte';
	import {
		fetchGuilds,
		fetchUser,
		fetchVersion,
		hasManageServerPermissions,
		signout,
		sortGuilds,
		type WebGuild,
		type WebUser
	} from '$lib/util';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const DASHBOARD_HEADLINE =
		dashboardHeadline[Math.floor(Math.random() * dashboardHeadline.length)];
	const NOW_PLAYING_HEADLINE =
		nowPlayingHeadline[Math.floor(Math.random() * nowPlayingHeadline.length)];

	let guilds: WebGuild[] = $state([]);
	let user: WebUser = $state(initialWebUserState);
	let value = $state('');
	let showAllServers = $state(false);
	let loading = $state(true);
	let gsOpen = $state(false);

	let activeGuilds = $derived(
		guilds.filter(
			(guild) =>
				(value ? guild.name.toLowerCase().includes(value.toLowerCase()) : true) &&
				guild.botInGuild &&
				!guild.idle
		)
	);

	let inactiveGuilds = $derived(
		guilds.filter(
			(guild) =>
				(value ? guild.name.toLowerCase().includes(value.toLowerCase()) : true) &&
				((showAllServers && hasManageServerPermissions(guild.permissions)) || guild.botInGuild) &&
				guild.idle
		)
	);

	let totalBotGuilds = $derived(guilds.filter((g) => g.botInGuild).length);

	onMount(() => {
		const handleKeydown = (event: KeyboardEvent) => {
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
				if (gsOpen) return;
				const searchInput = document.getElementById('search') as HTMLInputElement | null;
				if (searchInput) {
					searchInput.focus();
					event.preventDefault();
				}
			}
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
				gsOpen = !gsOpen;
				event.preventDefault();
			}
		};

		document.addEventListener('keydown', handleKeydown);

		(async () => {
			if (!states.socket.connected) return goto('/');
			try {
				const [userRes, versionRes] = await Promise.all([
					fetchUser(states.socket, data.token as string),
					states.serverCapabilities.length > 0
						? Promise.resolve(null)
						: fetchVersion(states.socket, 800)
				]);
				user = userRes.user;
				if (versionRes?.status === 'success') {
					recordServerVersion(versionRes.version, versionRes.capabilities, versionRes.official);
				} else {
					recordServerVersion(userRes.version);
				}
				states.manualLoading = false;
				const guildsRes = await fetchGuilds(states.socket, data.token as string);
				recordServerVersion(guildsRes.version);
				guilds = (guildsRes.guilds ?? []).toSorted(sortGuilds);
				loading = false;
			} catch {
				await signout();
				return goto('/');
			}
		})();

		return () => {
			document.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

{#snippet search(mobile = false)}
	<div class="relative w-full group {mobile ? '' : 'max-md:hidden'}">
		<div class="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5">
			<svg class="w-4 h-4 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="11" cy="11" r="7" />
				<path stroke-linecap="round" d="M20 20l-3.5-3.5" />
			</svg>
		</div>
		<input
			id={mobile ? 'search-mobile' : 'search'}
			bind:value
			type="text"
			placeholder="Search your servers..."
			class="w-full rounded-full bg-elevated hover:bg-highlight/80 focus:bg-elevated border border-subtle focus:border-brand text-sm text-ink placeholder:text-ink-muted py-2.5 ps-10 pe-16 outline-none transition-colors"
		/>
		<div class="absolute inset-y-0 end-0 flex items-center pe-3 gap-1.5">
			{#if value}
				<button
					type="button"
					onclick={() => (value = '')}
					aria-label="Clear search"
					class="p-1 text-ink-muted hover:text-ink cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
					</svg>
				</button>
			{:else}
				<span class="pointer-events-none opacity-80 group-focus-within:opacity-0 transition-opacity flex items-center gap-0.5">
					<kbd class="kbd-pill">Ctrl</kbd>
					<kbd class="kbd-pill">F</kbd>
				</span>
			{/if}
		</div>
	</div>
{/snippet}

<GuildSelector {guilds} bind:open={gsOpen} />

<div class="min-h-dvh flex flex-col bg-canvas">
	<Navbar {user} centerSnippet={search} />
	<VersionBanner class="px-2 sm:px-3 pb-2 shrink-0" />

	<main class="flex-1 px-2 sm:px-3 pb-3 flex flex-col">
		<div class="relative flex-1 surface-panel overflow-hidden flex flex-col">
			<div
				aria-hidden="true"
				class="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-80"
				style="background: linear-gradient(180deg, var(--brand-glow) 0%, transparent 100%);"
			></div>

			<div class="relative z-10 w-full max-w-[1600px] mx-auto px-4 sm:px-8 py-7 sm:py-9 flex flex-col gap-8">
				<!-- Hero Greeting & Controls -->
				<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
					<div>
						<p class="text-xs font-semibold uppercase tracking-widest text-ink-secondary mb-1">
							{DASHBOARD_HEADLINE}
						</p>
						<h1 class="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
							{user.global_name ?? user.username}
						</h1>
					</div>

					<div class="flex flex-wrap items-center gap-2.5">
						{#if !loading}
							<div class="inline-flex items-center gap-2 rounded-full bg-elevated/90 border border-subtle px-3.5 py-1.5 text-xs font-medium text-ink-secondary">
								<span class="h-2 w-2 rounded-full {activeGuilds.length > 0 ? 'bg-live' : 'bg-ink-muted'}"></span>
								<span>
									{activeGuilds.length} playing · {totalBotGuilds} server{totalBotGuilds === 1 ? '' : 's'}
								</span>
							</div>
						{/if}

						<button
							type="button"
							onclick={() => (showAllServers = !showAllServers)}
							class="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer {showAllServers
								? 'bg-brand text-brand-ink border-transparent'
								: 'bg-elevated/90 hover:bg-highlight text-ink border-subtle'}"
						>
							<span>{showAllServers ? 'Showing manageable' : 'Show manageable'}</span>
						</button>

						<button
							type="button"
							onclick={() => (gsOpen = true)}
							class="hidden sm:inline-flex items-center gap-2 rounded-full bg-elevated/90 hover:bg-highlight border border-subtle px-3.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
						>
							<span>Quick jump</span>
							<kbd class="kbd-pill">Ctrl K</kbd>
						</button>
					</div>
				</div>

				<!-- Mobile Search Bar -->
				<div class="md:hidden">
					{@render search(true)}
				</div>

				<!-- Active Now Playing Section (Spotify Quick-Access Tiles) -->
				{#if activeGuilds.length > 0}
					<section class="flex flex-col gap-3.5">
						<div class="flex items-center justify-between">
							<h2 class="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink">
								{NOW_PLAYING_HEADLINE}
							</h2>
							<span class="text-xs font-medium text-ink-muted">
								{activeGuilds.length} active
							</span>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
							{#each activeGuilds as guild (guild.id)}
								<GuildCard {guild} variant="compact" />
							{/each}
						</div>
					</section>
				{/if}

				<!-- All Servers Grid -->
				<section class="flex flex-col gap-3.5 pb-6">
					<div class="flex items-center justify-between">
						<h2 class="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink">
							Your servers
						</h2>
						{#if !loading && value}
							<span class="text-xs text-ink-muted">
								{inactiveGuilds.length + activeGuilds.length} result{inactiveGuilds.length + activeGuilds.length === 1 ? '' : 's'}
							</span>
						{/if}
					</div>

					<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
						{#if loading}
							{#each Array(6) as _, i (i)}
								<GuildCard loading />
							{/each}
						{:else}
							{#each inactiveGuilds as guild (guild.id)}
								<GuildCard {guild} variant="grid" />
							{/each}
							<GuildCard variant="grid" />
						{/if}
					</div>

					{#if inactiveGuilds.length === 0 && activeGuilds.length === 0 && !loading && value}
						<div
							transition:fade={{ duration: 120 }}
							class="mt-4 rounded-2xl border border-subtle bg-elevated/60 px-6 py-8 text-center"
						>
							<p class="font-display text-base font-semibold text-ink">
								No servers matching "{value}"
							</p>
							<p class="mt-1 text-sm text-ink-secondary">
								{#if showAllServers}
									You might not have Manage Server permissions for that server.
								{:else}
									Can't find your server?
									<button
										type="button"
										class="text-brand hover:underline font-semibold cursor-pointer ms-1"
										onclick={() => (showAllServers = true)}
									>
										Show all servers you manage
									</button>
								{/if}
							</p>
						</div>
					{/if}
				</section>
			</div>
		</div>
	</main>
</div>
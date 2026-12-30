<svelte:head>
	<title>Admin | Quaver</title>
</svelte:head>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { env } from '$env/dynamic/public';
	import { Icon, Navbar, VersionBanner } from '$components';
	import { hydrateSessionAndVoiceDock, sessionState } from '$lib/session.svelte';
	import { state as states } from '$lib/states.svelte';
	import { signout } from '$lib/util';
	import {
		checkQuaverCompatibility,
		FULL_CAPABILITIES,
		MAX_SUPPORTED_QUAVER_MAJOR,
		MIN_SUPPORTED_QUAVER_VERSION,
		RECOMMENDED_QUAVER_VERSION
	} from '$lib/version';
	import { onMount } from 'svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let loading = $state(!sessionState.userLoaded);

	let user = $derived(sessionState.user);
	let guilds = $derived(sessionState.guilds);
	let compatibility = $derived(
		checkQuaverCompatibility(states.serverVersion, states.serverCapabilities)
	);
	let showGlobalDockPadding = $derived(
		Boolean(
			sessionState.activeGuildId &&
				sessionState.activeUserInVoice &&
				sessionState.activePlayer?.connected
		)
	);
	let activeGuilds = $derived(guilds.filter((g) => g.botInGuild && !g.idle));
	let totalBotGuilds = $derived(guilds.filter((g) => g.botInGuild).length);

	const capabilityLabels: Record<(typeof FULL_CAPABILITIES)[number], { title: string; detail: string }> = {
		search: {
			title: 'Live Track Search',
			detail: 'Instant search & playlist preview autocomplete'
		},
		skipto: {
			title: 'Skip To Track',
			detail: 'Jump directly to any queued track'
		},
		move: {
			title: 'Queue Reordering',
			detail: 'Move tracks up, down, or to play next'
		},
		clear: {
			title: 'Clear Queue',
			detail: 'Clear own queued tracks or full server queue'
		},
		disconnect: {
			title: 'Voice Disconnect',
			detail: 'End active voice sessions from the web dashboard'
		}
	};

	onMount(() => {
		(async () => {
			if (!states.socket.connected) return goto('/');
			try {
				await hydrateSessionAndVoiceDock(data.token as string);
				if (!sessionState.user.manager) {
					return goto('/dashboard');
				}
				loading = false;
			} catch {
				await signout();
				return goto('/');
			}
		})();
	});
</script>

<div class="min-h-dvh flex flex-col bg-canvas {showGlobalDockPadding ? 'pb-24' : ''}">
	<Navbar {user} />

	<main class="flex-1 px-2 sm:px-3 pb-4 flex flex-col">
		<div class="relative flex-1 surface-panel overflow-hidden flex flex-col">
			<div
				aria-hidden="true"
				class="pointer-events-none absolute inset-x-0 top-0 h-64 opacity-75"
				style="background: linear-gradient(180deg, var(--brand-glow) 0%, transparent 100%);"
			></div>

			<div class="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-8 py-7 sm:py-9 flex flex-col gap-6">
				<!-- Header -->
				<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
					<div class="flex items-center gap-3">
						<div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand border border-subtle shrink-0">
							<Icon name="shield" size={22} />
						</div>
						<div>
							<p class="text-xs font-semibold uppercase tracking-widest text-brand">
								Bot Manager
							</p>
							<h1 class="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
								Admin Dashboard
							</h1>
						</div>
					</div>

					<a
						href="/dashboard"
						class="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-elevated hover:bg-highlight border border-subtle px-4 py-2 text-xs font-semibold text-ink transition-colors"
					>
						<Icon name="chevron-left" size={15} />
						<span>Back to Servers</span>
					</a>
				</div>

				{#if loading}
					<div class="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
						{#each Array(3) as _, i (i)}
							<div class="h-32 rounded-2xl bg-elevated border border-subtle"></div>
						{/each}
					</div>
				{:else}
					<VersionBanner />

					<!-- Top Metrics -->
					<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
						<!-- Compatibility Card -->
						<div class="rounded-2xl border border-subtle bg-elevated/80 p-5 flex flex-col justify-between gap-3">
							<div class="flex items-center justify-between gap-2">
								<span class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									Compatibility
								</span>
								<span
									class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold {compatibility.status ===
									'compatible'
										? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
										: compatibility.status === 'outdated-critical' ||
											  compatibility.status === 'newer-major'
											? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
											: 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}"
								>
									<span
										class="h-1.5 w-1.5 rounded-full {compatibility.status === 'compatible'
											? 'bg-live'
											: compatibility.status === 'outdated-critical' ||
												  compatibility.status === 'newer-major'
												? 'bg-rose-500'
												: 'bg-amber-400'}"
									></span>
									{#if compatibility.status === 'compatible'}
										Compatible
									{:else if compatibility.status === 'outdated-critical'}
										Incompatible
									{:else if compatibility.status === 'outdated-partial'}
										Update Available
									{:else if compatibility.status === 'newer-major'}
										Newer Major
									{:else}
										Unknown
									{/if}
								</span>
							</div>

							<div>
								<div class="font-display text-xl font-bold text-ink truncate" title={states.serverVersion ?? undefined}>
									{compatibility.parsed ? `v${compatibility.parsed.core}` : (states.serverVersion ?? 'Unknown')}
								</div>
								<div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
									{#if states.serverOfficial !== null}
										<span class="rounded-md bg-base px-2 py-0.5 border border-subtle font-medium text-ink-secondary">
											{states.serverOfficial ? 'Official build' : 'Unofficial / dev build'}
										</span>
									{/if}
									{#if compatibility.parsed?.suffix}
										<span class="font-mono text-[11px]">{compatibility.parsed.suffix}</span>
									{/if}
								</div>
							</div>
						</div>

						<!-- WebSocket Connection Card -->
						<div class="rounded-2xl border border-subtle bg-elevated/80 p-5 flex flex-col justify-between gap-3">
							<div class="flex items-center justify-between gap-2">
								<span class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									WebSocket Endpoint
								</span>
								<Icon name="server" size={16} class="text-ink-secondary" />
							</div>
							<div>
								<div class="flex items-center gap-2 text-sm font-semibold text-ink">
									<span class="h-2 w-2 rounded-full {states.socket.connected ? 'bg-live' : 'bg-rose-500'}"></span>
									<span>{states.socket.connected ? 'Connected' : 'Disconnected'}</span>
								</div>
								<div class="mt-1 truncate font-mono text-xs text-ink-muted">
									{env.PUBLIC_WEBSOCKET_HOST || 'http://localhost:3000'}
								</div>
							</div>
						</div>

						<!-- Active Sessions Card -->
						<div class="rounded-2xl border border-subtle bg-elevated/80 p-5 flex flex-col justify-between gap-3">
							<div class="flex items-center justify-between gap-2">
								<span class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									Active Playback
								</span>
								<Icon name="waveform" size={16} class="text-brand" />
							</div>
							<div>
								<div class="font-display text-2xl font-bold text-ink">
									{activeGuilds.length}
									<span class="text-sm font-normal text-ink-muted">
										/ {totalBotGuilds} server{totalBotGuilds === 1 ? '' : 's'}
									</span>
								</div>
								<div class="mt-1 text-xs text-ink-muted">
									Visible servers with active audio sessions
								</div>
							</div>
						</div>
					</div>

					<!-- Version Requirements Matrix -->
					<section class="rounded-2xl border border-subtle bg-elevated/60 p-5 flex flex-col gap-4">
						<div class="flex items-center gap-2">
							<Icon name="info" size={17} class="text-brand" />
							<h2 class="font-display text-base font-bold text-ink">
								Version Compatibility Policy
							</h2>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
							<div class="rounded-xl bg-base border border-subtle p-3.5">
								<div class="text-ink-muted font-medium">Minimum Required</div>
								<div class="mt-1 font-mono text-sm font-semibold text-ink">
									v{MIN_SUPPORTED_QUAVER_VERSION}
								</div>
								<p class="mt-1 text-ink-muted">
									Lower versions are blocked from signing in.
								</p>
							</div>
							<div class="rounded-xl bg-base border border-subtle p-3.5">
								<div class="text-ink-muted font-medium">Recommended</div>
								<div class="mt-1 font-mono text-sm font-semibold text-ink">
									v{RECOMMENDED_QUAVER_VERSION}
								</div>
								<p class="mt-1 text-ink-muted">
									Includes full search and queue management APIs.
								</p>
							</div>
							<div class="rounded-xl bg-base border border-subtle p-3.5">
								<div class="text-ink-muted font-medium">Target Major</div>
								<div class="mt-1 font-mono text-sm font-semibold text-ink">
									v{MAX_SUPPORTED_QUAVER_MAJOR}.x
								</div>
								<p class="mt-1 text-ink-muted">
									Higher major versions require a Quaver-Web update.
								</p>
							</div>
						</div>
					</section>

					<!-- Capabilities Grid -->
					<section class="rounded-2xl border border-subtle bg-elevated/60 p-5 flex flex-col gap-4">
						<div class="flex items-center justify-between gap-2">
							<div class="flex items-center gap-2">
								<Icon name="server-multiple" size={17} class="text-brand" />
								<h2 class="font-display text-base font-bold text-ink">
									Backend WebSocket Capabilities
								</h2>
							</div>
							<span class="text-xs font-medium text-ink-muted">
								{FULL_CAPABILITIES.filter((c) => states.serverCapabilities.includes(c)).length} / {FULL_CAPABILITIES.length} supported
							</span>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
							{#each FULL_CAPABILITIES as cap (cap)}
								{@const supported = states.serverCapabilities.includes(cap)}
								<div class="flex items-start justify-between gap-3 rounded-xl bg-base border border-subtle p-3.5">
									<div class="min-w-0">
										<div class="text-sm font-semibold text-ink">
											{capabilityLabels[cap].title}
										</div>
										<div class="mt-0.5 text-xs text-ink-muted">
											{capabilityLabels[cap].detail}
										</div>
									</div>
									<span
										class="shrink-0 flex h-6 w-6 items-center justify-center rounded-full {supported
											? 'bg-emerald-500/15 text-emerald-500'
											: 'bg-amber-500/15 text-amber-500'}"
										title={supported ? 'Supported' : 'Not advertised by backend'}
									>
										<Icon name={supported ? 'checkmark' : 'dismiss'} size={13} />
									</span>
								</div>
							{/each}
						</div>
					</section>
				{/if}
			</div>
		</div>
	</main>
</div>

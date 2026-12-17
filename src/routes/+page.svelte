<svelte:head>
	<title>Quaver — Sign In</title>
</svelte:head>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import { ThemePicker, VersionBanner } from '$components';
	import { Logo } from '$components/icons';
	import { DiscordLogo } from '$images';
	import { recordServerVersion, state as states } from '$lib/states.svelte';
	import { fetchVersion } from '$lib/util';
	import { parseSemver } from '$lib/version';
	import { Spinner } from 'flowbite-svelte';
	import { onMount } from 'svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let code = page.url.searchParams.get('code');
	let guildId = page.url.searchParams.get('guild_id');
	let authURL = $state('');
	let connected = $state(false);
	states.manualLoading = false;

	let serverVersionLabel = $derived.by(() => {
		if (!states.serverVersion) return null;
		const parsed = parseSemver(states.serverVersion);
		return parsed ? `v${parsed.core}` : states.serverVersion;
	});

	async function probeServerVersion() {
		const versionRes = await fetchVersion(states.socket);
		if (versionRes?.status === 'success') {
			recordServerVersion(versionRes.version, versionRes.capabilities, versionRes.official);
		}
	}

	async function connectHandler() {
		void probeServerVersion();
		if (data.token) {
			if (guildId) {
				return goto(`/guild/${guildId}`);
			}
			if (data.redirect) {
				const target = data.redirect.startsWith('/') ? data.redirect : `/guild/${data.redirect}`;
				return goto(target);
			}
			return goto('/dashboard');
		}
		if (code) exchange();
		return true;
	}

	function exchange() {
		states.socket.emit(
			'exchange',
			[code, location.origin],
			async (response: { status: string; encryptedToken: string }) => {
				if (response.status !== 'success') return goto('/');
				const result = await fetch('/authenticate', {
					method: 'POST',
					body: JSON.stringify({ token: response.encryptedToken }),
					headers: { 'content-type': 'application/json' }
				});
				const json = await result.json();
				if (json.success) {
					if (data.redirect) {
						const target = data.redirect.startsWith('/')
							? data.redirect
							: `/guild/${data.redirect}`;
						return goto(target);
					}
					return goto('/dashboard');
				}
				return goto('/');
			}
		);
	}

	onMount(async () => {
		authURL = `https://discord.com/api/oauth2/authorize?client_id=${env.PUBLIC_DISCORD_CLIENT_ID}&redirect_uri=${page.url.origin}&response_type=code&scope=identify%20guilds&prompt=none`;
		if (states.socket.connected) {
			connected = true;
			await connectHandler();
		} else {
			states.socket.once('connect', async () => {
				const res = await connectHandler();
				if (!res) return;
				connected = true;
			});
		}
	});
</script>

<main class="relative min-h-dvh w-full overflow-hidden bg-canvas flex flex-col">
	<div
		aria-hidden="true"
		class="pointer-events-none absolute inset-x-0 -top-40 h-[520px] opacity-90"
		style="background: radial-gradient(60% 60% at 50% 25%, var(--brand-glow) 0%, transparent 72%);"
	></div>

	<header class="relative z-20 flex items-center justify-end p-4 sm:p-6">
		<ThemePicker />
	</header>

	<section class="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pb-12">
		<VersionBanner class="w-full max-w-md mb-4" />
		<div
			class="w-full max-w-md rounded-3xl border border-subtle bg-base p-8 sm:p-10 shadow-2xl"
		>
			<div class="flex flex-col items-center text-center">
				<div
					class="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-soft text-brand border border-subtle"
				>
					<span class="h-9 w-9 inline-block">
						<Logo />
					</span>
				</div>

				<h1 class="font-display text-3xl font-extrabold tracking-tight text-ink">
					Welcome to Quaver
				</h1>
				<p class="mt-2.5 text-sm leading-relaxed text-ink-secondary max-w-xs">
					Control music playback, manage queues, and follow live synced lyrics across your Discord servers.
				</p>

				<div class="mt-8 w-full">
					{#if !code && connected}
						<a
							id="discord-signin-btn"
							href={authURL}
							class="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#5865F2] hover:bg-[#4752C4] active:scale-[0.99] px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-all"
						>
							<img src={DiscordLogo} class="h-4.5 w-4.5" alt="" />
							<span>Sign in with Discord</span>
						</a>
					{:else}
						<button
							id="discord-signin-btn"
							type="button"
							disabled
							class="flex w-full items-center justify-center gap-2.5 rounded-full bg-elevated border border-subtle px-6 py-3.5 text-sm font-semibold text-ink-secondary cursor-not-allowed"
						>
							<Spinner size="4" class="!fill-brand !text-ink-muted" />
							<span>{code ? 'Confirming your identity...' : 'Connecting to Quaver...'}</span>
						</button>
					{/if}
				</div>

				<div class="mt-6 flex items-center gap-2 text-xs text-ink-muted">
					<span
						class="h-2 w-2 rounded-full {connected ? 'bg-live' : 'bg-amber-400 animate-pulse'}"
					></span>
					<span>
						{connected ? 'Connected to Quaver' : 'Establishing live connection'}
						{#if connected && serverVersionLabel}
							<span class="text-ink-secondary"> · {serverVersionLabel}</span>
						{/if}
					</span>
				</div>
			</div>
		</div>
	</section>
</main>

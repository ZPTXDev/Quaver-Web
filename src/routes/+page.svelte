<svelte:head>
	<title>Quaver — Sign In</title>
</svelte:head>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import { Icon } from '$components';
	import { Logo } from '$components/icons';
	import { DiscordLogo } from '$images';
	import { recordServerVersion, state as states } from '$lib/states.svelte';
	import { fetchVersion } from '$lib/util';
	import { checkQuaverCompatibility, isVersionCompatibleForLogin } from '$lib/version';
	import { Spinner } from 'flowbite-svelte';
	import { onMount } from 'svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let code = page.url.searchParams.get('code');
	let guildId = page.url.searchParams.get('guild_id');
	let authURL = $state('');
	let connected = $state(false);
	let versionChecked = $state(false);
	states.manualLoading = false;

	let compatibility = $derived(
		states.serverVersion
			? checkQuaverCompatibility(states.serverVersion, states.serverCapabilities)
			: null
	);
	let loginBlocked = $derived(!isVersionCompatibleForLogin(compatibility));

	async function probeServerVersion() {
		const versionRes = await fetchVersion(states.socket);
		if (versionRes?.status === 'success') {
			recordServerVersion(versionRes.version, versionRes.capabilities, versionRes.official);
		}
		versionChecked = true;
	}

	async function connectHandler() {
		await probeServerVersion();
		const currentCompat = states.serverVersion
			? checkQuaverCompatibility(states.serverVersion, states.serverCapabilities)
			: null;
		if (!isVersionCompatibleForLogin(currentCompat)) {
			return true;
		}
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
				connected = true;
				await connectHandler();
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

	<section class="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-12">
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
					{#if loginBlocked && compatibility}
						<div
							role="alert"
							class="rounded-2xl border border-rose-500/35 bg-rose-500/12 p-4 text-left text-rose-700 dark:text-rose-200"
						>
							<div class="flex items-start gap-2.5">
								<Icon name="warning" size={18} class="text-rose-500 dark:text-rose-400 mt-0.5 shrink-0" />
								<div class="min-w-0">
									<div class="text-sm font-semibold">
										Sign in unavailable — Incompatible Quaver version
									</div>
									<p class="mt-1 text-xs leading-relaxed opacity-90">
										{compatibility.message}
									</p>
								</div>
							</div>
						</div>
					{:else if !code && connected && versionChecked}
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
							<span>{code ? 'Confirming your identity...' : 'Connecting...'}</span>
						</button>
					{/if}
				</div>
			</div>
		</div>
	</section>
</main>

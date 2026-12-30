<script lang="ts">
	import { navigating, page } from '$app/state';
	import { PlayerDock } from '$components';
	import {
		canControlGlobalTrack,
		emitGlobalPlayerUpdate,
		sessionState
	} from '$lib/session.svelte';
	import { recordServerVersion, state as states } from '$lib/states.svelte';
	import { initTheme } from '$lib/theme.svelte';
	import { toastOptions } from '$lib/constants';
	import { fetchVersion } from '$lib/util';
	import { SvelteToast } from '@zerodevx/svelte-toast';
	import { onMount, type Snippet } from 'svelte';
	import '../app.css';

	let { children }: { children: Snippet } = $props();

	let isLoginPage = $derived(page.url.pathname === '/');
	let isGuildPage = $derived(page.url.pathname.startsWith('/guild/'));
	let activeGuild = $derived(
		sessionState.guilds.find((g) => g.id === sessionState.activeGuildId)
	);
	let showGlobalDock = $derived(
		!isLoginPage &&
			!isGuildPage &&
			Boolean(
				sessionState.activeGuildId &&
					sessionState.activeUserInVoice &&
					sessionState.activePlayer?.connected
			)
	);

	let globalInactiveLessTimeouts = $derived(
		!sessionState.activePlayer?.connected ||
			Boolean(sessionState.activePlayer?.playing?.nothingPlaying)
	);
	let globalInactive = $derived(
		globalInactiveLessTimeouts ||
			Boolean(sessionState.activePlayer?.timeout || sessionState.activePlayer?.pauseTimeout)
	);
	let globalIsAd = $derived(sessionState.activePlayer?.playing?.track?.isAd === true);
	let globalHasTrackPerms = $derived(canControlGlobalTrack());
	let globalHasVoteSkipped = $derived(
		!globalInactive &&
			Boolean(sessionState.activePlayer?.playing?.skip?.users?.includes(sessionState.user.id))
	);
	let globalSkipVoteCount = $derived(
		sessionState.activePlayer?.playing?.skip?.users?.length ?? 0
	);
	let globalSkipVoteRequired = $derived(
		sessionState.activePlayer?.playing?.skip?.required ?? 0
	);
	let globalCurrentVolume = $state(-1);

	function handleGlobalPlayPause() {
		if (globalInactive || globalIsAd) return;
		emitGlobalPlayerUpdate('paused', !sessionState.activePlayer.paused, 'Failed to toggle playback.');
	}

	function handleGlobalSkip() {
		if (globalInactive || globalIsAd) return;
		emitGlobalPlayerUpdate('skip', undefined, 'Failed to skip track.');
	}

	function handleGlobalPrevious() {
		if (globalInactive || globalIsAd || !globalHasTrackPerms) return;
		emitGlobalPlayerUpdate('previous', undefined, 'Failed to play previous track.');
	}

	function handleGlobalShuffle() {
		if (globalInactive) return;
		emitGlobalPlayerUpdate('shuffle', !sessionState.activePlayer.shuffle, 'Failed to toggle shuffle.');
	}

	function handleGlobalLoop() {
		if (globalInactive) return;
		const nextLoop = ((sessionState.activePlayer.loop ?? 0) + 1) % 3;
		emitGlobalPlayerUpdate('loop', nextLoop, 'Failed to change loop mode.');
	}

	function handleGlobalMute() {
		const vol = globalCurrentVolume !== -1 ? globalCurrentVolume : (sessionState.activePlayer.volume ?? 100);
		if (vol === 0) {
			emitGlobalPlayerUpdate('unmute', undefined, 'Failed to unmute audio.');
		} else {
			emitGlobalPlayerUpdate('volume', 0, 'Failed to mute audio.');
		}
	}

	function handleGlobalSeekStop(value: number) {
		emitGlobalPlayerUpdate('seek', value, 'Failed to seek track.');
	}

	function handleGlobalVolumeStop(value: number) {
		globalCurrentVolume = -1;
		emitGlobalPlayerUpdate('volume', value, 'Failed to change volume.');
	}

	onMount(() => {
		initTheme();

		const refreshServerVersion = async () => {
			const res = await fetchVersion(states.socket);
			if (res?.status === 'success') {
				recordServerVersion(res.version, res.capabilities, res.official);
			}
		};

		if (states.socket.connected) {
			void refreshServerVersion();
		}
		states.socket.on('connect', refreshServerVersion);

		return () => {
			states.socket.off('connect', refreshServerVersion);
		};
	});
</script>

<!-- Subtle top progress bar during route transitions instead of a full-screen loading overlay -->
{#if navigating.to}
	<div
		aria-hidden="true"
		class="fixed inset-x-0 top-0 z-[100] h-0.5 bg-brand animate-pulse pointer-events-none"
	></div>
{/if}

{#if !isGuildPage}
	<SvelteToast options={toastOptions} />
{/if}

{@render children()}

{#if showGlobalDock}
	<div class="fixed inset-x-0 bottom-0 z-30">
		<PlayerDock
			player={sessionState.activePlayer}
			guildId={sessionState.activeGuildId ?? ''}
			guildName={activeGuild?.name ?? ''}
			bind:positionCurrent={sessionState.activePositionCurrent}
			bind:positionDragging={sessionState.activePositionDragging}
			bind:currentVolume={globalCurrentVolume}
			inactive={globalInactive}
			inactiveLessTimeouts={globalInactiveLessTimeouts}
			inVoiceChannel={Boolean(
				sessionState.activePlayer?.connected && sessionState.activePlayer?.channel
			)}
			isAd={globalIsAd}
			hasTrackPermissions={globalHasTrackPerms}
			hasVoteSkipped={globalHasVoteSkipped}
			skipVoteCount={globalSkipVoteCount}
			skipVoteRequired={globalSkipVoteRequired}
			onPlayPause={handleGlobalPlayPause}
			onSkip={handleGlobalSkip}
			onPrevious={handleGlobalPrevious}
			onShuffle={handleGlobalShuffle}
			onLoop={handleGlobalLoop}
			onMute={handleGlobalMute}
			onPositionStop={handleGlobalSeekStop}
			onVolumeStop={handleGlobalVolumeStop}
		/>
	</div>
{/if}

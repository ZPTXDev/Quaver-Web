import { initialWebUserState } from '$lib/constants';
import { recordServerVersion, state as states } from '$lib/states.svelte';
import {
	errorToast,
	fetchGuilds,
	fetchUser,
	fetchVersion,
	getUpdateErrorMessage,
	hasManageServerPermissions,
	join,
	request,
	sortGuilds,
	type SessionLogEntry,
	type WebGuild,
	type WebUser
} from '$lib/util';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PlayerSnapshot = Record<string, any>;

function createEmptyPlayer(): PlayerSnapshot {
	return {
		connected: false,
		playing: {
			nothingPlaying: true
		},
		paused: true,
		loop: 0,
		volume: 100,
		shuffle: false,
		sessionLogs: [] as SessionLogEntry[]
	};
}

export const sessionState = $state({
	user: { ...initialWebUserState } as WebUser,
	userLoaded: false,
	guilds: [] as WebGuild[],
	guildsLoaded: false,
	// Active voice/playback session tracked globally for persistent bottom dock
	activeGuildId: null as string | null,
	activeInstanceId: undefined as string | undefined,
	activeUserInVoice: false,
	activePlayer: createEmptyPlayer(),
	activePositionCurrent: 0,
	activePositionLastKnown: 0,
	activePositionDragging: false,
	activeGuildOwner: 'global' as 'global' | 'guild-page'
});

let globalTickInterval: ReturnType<typeof setInterval> | null = null;
let globalListenersAttached = false;

export function getTrackElapsedMs(playing: PlayerSnapshot | undefined): number {
	if (!playing || playing.nothingPlaying) return 0;
	return playing.elapsed ?? 0;
}

export function syncGuildListPlayback(
	guildId: string,
	player: PlayerSnapshot,
	userInVoice?: boolean,
	instanceId?: string
) {
	const isIdle =
		!player?.connected ||
		Boolean(player?.playing?.nothingPlaying) ||
		Boolean(player?.timeout || player?.pauseTimeout);
	const trackTitle = !isIdle && player?.playing?.track?.info?.title ? player.playing.track.info.title : '';

	const idx = sessionState.guilds.findIndex((g) => g.id === guildId);
	if (idx !== -1) {
		const current = sessionState.guilds[idx];
		const next: WebGuild = {
			...current,
			idle: isIdle,
			track: trackTitle
		};
		if (typeof userInVoice === 'boolean') {
			next.userInVoiceWithBot = userInVoice;
			next.userVoiceInstanceId = userInVoice ? (instanceId ?? current.userVoiceInstanceId ?? 'main') : null;
		}
		if (
			current.idle !== next.idle ||
			current.track !== next.track ||
			current.userInVoiceWithBot !== next.userInVoiceWithBot
		) {
			sessionState.guilds[idx] = next;
		}
	}
}

export function setSessionUser(user: WebUser) {
	sessionState.user = user;
	sessionState.userLoaded = true;
}

export function setSessionGuilds(guilds: WebGuild[]) {
	sessionState.guilds = guilds.toSorted(sortGuilds);
	sessionState.guildsLoaded = true;
}

export function clearSession() {
	stopGlobalPlayerSync();
	sessionState.user = { ...initialWebUserState };
	sessionState.userLoaded = false;
	sessionState.guilds = [];
	sessionState.guildsLoaded = false;
	sessionState.activeGuildId = null;
	sessionState.activeInstanceId = undefined;
	sessionState.activeUserInVoice = false;
	sessionState.activePlayer = createEmptyPlayer();
	sessionState.activePositionCurrent = 0;
	sessionState.activePositionLastKnown = 0;
}

export function syncActiveSessionFromGuildPage(
	guildId: string,
	instanceId: string | undefined,
	player: PlayerSnapshot,
	userInVoice: boolean
) {
	sessionState.activeGuildOwner = 'guild-page';
	syncGuildListPlayback(guildId, player, userInVoice, instanceId);

	if (userInVoice && player?.connected) {
		sessionState.activeGuildId = guildId;
		sessionState.activeInstanceId = instanceId;
		sessionState.activeUserInVoice = true;
		sessionState.activePlayer = { ...player };
		sessionState.activePositionCurrent = getTrackElapsedMs(player.playing);
		sessionState.activePositionLastKnown = sessionState.activePositionCurrent;
	} else if (sessionState.activeGuildId === guildId) {
		sessionState.activePlayer = { ...player };
		sessionState.activeUserInVoice = userInVoice && Boolean(player?.connected);
		if (!player?.connected) {
			sessionState.activeGuildId = null;
			sessionState.activeInstanceId = undefined;
		}
	}
}

export function releaseGuildPageOwnership() {
	sessionState.activeGuildOwner = 'global';
	if (sessionState.activeGuildId && sessionState.activeUserInVoice) {
		attachGlobalPlayerListeners();
		restartGlobalTick();
	}
}

function restartGlobalTick() {
	if (globalTickInterval) {
		clearInterval(globalTickInterval);
		globalTickInterval = null;
	}
	const p = sessionState.activePlayer;
	if (!p?.connected || p?.paused || p?.playing?.nothingPlaying) return;
	globalTickInterval = setInterval(() => {
		if (sessionState.activeGuildOwner === 'guild-page') return;
		if (sessionState.activePositionDragging) return;
		const duration = sessionState.activePlayer?.playing?.duration ?? 0;
		const next = sessionState.activePositionCurrent + 1000;
		sessionState.activePositionCurrent = duration > 0 ? Math.min(next, duration) : next;
	}, 1000);
}

export function detachGlobalPlayerListeners() {
	if (!globalListenersAttached) return;
	globalListenersAttached = false;
	states.socket.off('intervalTrackUpdate', onGlobalIntervalTrackUpdate);
	states.socket.off('pauseUpdate', onGlobalPauseUpdate);
	states.socket.off('volumeUpdate', onGlobalVolumeUpdate);
	states.socket.off('loopUpdate', onGlobalLoopUpdate);
	states.socket.off('shuffleUpdate', onGlobalShuffleUpdate);
	states.socket.off('channelUpdate', onGlobalChannelUpdate);
	states.socket.off('timeoutUpdate', onGlobalTimeoutUpdate);
	states.socket.off('pauseTimeoutUpdate', onGlobalPauseTimeoutUpdate);
	states.socket.off('playerDisconnect', onGlobalPlayerDisconnect);
}

export function stopGlobalPlayerSync() {
	detachGlobalPlayerListeners();
	if (globalTickInterval) {
		clearInterval(globalTickInterval);
		globalTickInterval = null;
	}
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function onGlobalIntervalTrackUpdate(playing: any) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, playing };
	const elapsed = getTrackElapsedMs(playing);
	if (!sessionState.activePositionDragging) {
		sessionState.activePositionCurrent = elapsed;
	}
	sessionState.activePositionLastKnown = elapsed;
	if (sessionState.activeGuildId) {
		syncGuildListPlayback(sessionState.activeGuildId, sessionState.activePlayer);
	}
	restartGlobalTick();
}

function onGlobalPauseUpdate(paused: boolean) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, paused };
	restartGlobalTick();
}

function onGlobalVolumeUpdate(vol: number) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, volume: vol };
}

function onGlobalLoopUpdate(loop: number) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, loop };
}

function onGlobalShuffleUpdate(shuffle: boolean) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, shuffle };
}

function onGlobalChannelUpdate(channel: string) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, channel };
}

function onGlobalTimeoutUpdate(timeout: number | false) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, timeout };
	if (sessionState.activeGuildId) {
		syncGuildListPlayback(sessionState.activeGuildId, sessionState.activePlayer);
	}
}

function onGlobalPauseTimeoutUpdate(pauseTimeout: number | false) {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	sessionState.activePlayer = { ...sessionState.activePlayer, pauseTimeout };
	if (sessionState.activeGuildId) {
		syncGuildListPlayback(sessionState.activeGuildId, sessionState.activePlayer);
	}
}

function onGlobalPlayerDisconnect() {
	if (sessionState.activeGuildOwner === 'guild-page') return;
	const gid = sessionState.activeGuildId;
	sessionState.activePlayer = createEmptyPlayer();
	sessionState.activeUserInVoice = false;
	sessionState.activePositionCurrent = 0;
	sessionState.activePositionLastKnown = 0;
	if (gid) {
		syncGuildListPlayback(gid, sessionState.activePlayer, false);
	}
	sessionState.activeGuildId = null;
	sessionState.activeInstanceId = undefined;
	stopGlobalPlayerSync();
}

function attachGlobalPlayerListeners() {
	if (globalListenersAttached) return;
	globalListenersAttached = true;
	states.socket.on('intervalTrackUpdate', onGlobalIntervalTrackUpdate);
	states.socket.on('pauseUpdate', onGlobalPauseUpdate);
	states.socket.on('volumeUpdate', onGlobalVolumeUpdate);
	states.socket.on('loopUpdate', onGlobalLoopUpdate);
	states.socket.on('shuffleUpdate', onGlobalShuffleUpdate);
	states.socket.on('channelUpdate', onGlobalChannelUpdate);
	states.socket.on('timeoutUpdate', onGlobalTimeoutUpdate);
	states.socket.on('pauseTimeoutUpdate', onGlobalPauseTimeoutUpdate);
	states.socket.on('playerDisconnect', onGlobalPlayerDisconnect);
}

export async function hydrateSessionAndVoiceDock(token: string, skipIfGuildPage = false) {
	if (!states.socket.connected) return false;
	const [userRes, versionRes] = await Promise.all([
		fetchUser(states.socket, token),
		states.serverCapabilities.length > 0
			? Promise.resolve(null)
			: fetchVersion(states.socket, 800)
	]);
	setSessionUser(userRes.user);
	if (versionRes?.status === 'success') {
		recordServerVersion(versionRes.version, versionRes.capabilities, versionRes.official);
	} else {
		recordServerVersion(userRes.version);
	}
	const guildsRes = await fetchGuilds(states.socket, token);
	recordServerVersion(guildsRes.version);
	setSessionGuilds(guildsRes.guilds ?? []);

	if (skipIfGuildPage || sessionState.activeGuildOwner === 'guild-page') {
		return true;
	}

	const voiceGuild = sessionState.guilds.find((g) => g.botInGuild && g.userInVoiceWithBot);
	if (voiceGuild) {
		const targetInstanceId = voiceGuild.userVoiceInstanceId ?? undefined;
		try {
			const joinRes = await join(states.socket, voiceGuild.id, targetInstanceId);
			const resolvedInstanceId = joinRes.instanceId ?? targetInstanceId;
			const p = await request(states.socket, voiceGuild.id, 'player', resolvedInstanceId);
			recordServerVersion(p.version, p.capabilities);
			if (p.response) {
				sessionState.activeGuildId = voiceGuild.id;
				sessionState.activeInstanceId = resolvedInstanceId;
				sessionState.activeUserInVoice = true;
				sessionState.activePlayer = { ...p.response, connected: true };
				sessionState.activePositionCurrent = getTrackElapsedMs(p.response.playing);
				sessionState.activePositionLastKnown = sessionState.activePositionCurrent;
				syncGuildListPlayback(voiceGuild.id, sessionState.activePlayer, true, resolvedInstanceId);
				attachGlobalPlayerListeners();
				restartGlobalTick();
			} else {
				sessionState.activeUserInVoice = false;
				sessionState.activePlayer = createEmptyPlayer();
				stopGlobalPlayerSync();
			}
		} catch {
			// Ignore transient failures when probing background voice session
		}
	} else if (sessionState.activeGuildId) {
		// User is no longer reported in a voice channel with Quaver
		sessionState.activeUserInVoice = false;
		sessionState.activeGuildId = null;
		sessionState.activeInstanceId = undefined;
		sessionState.activePlayer = createEmptyPlayer();
		stopGlobalPlayerSync();
	}

	return true;
}

export function emitGlobalPlayerUpdate(
	type: string,
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	value?: any,
	fallbackError = 'Action failed.'
) {
	const guildId = sessionState.activeGuildId;
	if (!guildId) return;
	const args: unknown[] = sessionState.activeInstanceId
		? [guildId, { type, value }, sessionState.activeInstanceId]
		: [guildId, { type, value }];
	states.socket.emit('update', args, (response: { status: string }) => {
		if (response.status !== 'success') {
			errorToast(getUpdateErrorMessage(response.status, fallbackError));
		}
	});
}

export function canControlGlobalTrack(): boolean {
	const guild = sessionState.guilds.find((g) => g.id === sessionState.activeGuildId);
	const track = sessionState.activePlayer?.playing?.track;
	if (!track || track.isAd === true) return false;
	return (
		track.requesterId === sessionState.user.id ||
		hasManageServerPermissions(guild?.permissions)
	);
}

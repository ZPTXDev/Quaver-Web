import type { APIGuild, APIUser, Snowflake } from 'discord-api-types/v10';
import type { Socket } from 'socket.io-client';
import { msToTime, msToTimeString, type TimeObject } from '@zptxdev/zptx-lib';
import { toast } from '@zerodevx/svelte-toast';

export type WebGuildInstance = {
	instanceId: string;
	botUserId: Snowflake | null;
	botTag: string;
	role: 'main' | 'secondary';
	idle: boolean;
	track: string;
	channelId: Snowflake | null;
	channelName: string | null;
};

export type WebInstancesResponse = {
	instances: WebGuildInstance[];
	recommendedInstanceId: string;
};

export type WebSearchTrack = {
	title: string;
	author: string;
	uri: string;
	artworkUrl: string | null;
	length: number;
	isStream: boolean;
	sourceName: string;
	albumName: string | null;
};

export type WebSearchResponse = {
	status: string;
	loadType?: 'search' | 'track' | 'playlist';
	playlistInfo?: {
		name: string;
		trackCount: number;
	};
	tracks?: WebSearchTrack[];
};

export type WebVersionResponse = {
	status: string;
	version?: string;
	official?: boolean;
	capabilities?: string[];
};

export type SessionLogEntry = {
	timestamp: number;
	action: string;
	userId: string | null;
	userTag: string | null;
	details: string | null;
};

export type WebGuild = APIGuild & {
	botInGuild?: boolean;
	idle?: boolean;
	track?: string;
	premium?: boolean;
	instances?: WebGuildInstance[];
	userInVoiceWithBot?: boolean;
	userVoiceInstanceId?: string | null;
};

export type WebUser = APIUser & { manager?: boolean };

export type ActivityDetailToken =
	| { type: 'text'; value: string }
	| { type: 'link'; label: string; href: string }
	| { type: 'code'; value: string };

export const getInstanceLabel = (instance: WebGuildInstance): string =>
	instance.botTag.replace(/#0$/, '');

export const formatTrackDuration = (lengthMs?: number, isStream?: boolean): string => {
	if (isStream) return 'LIVE';
	if (!lengthMs || lengthMs <= 0) return '0:00';
	return msToTimeString(msToTime(lengthMs), true);
};

export const formatSourceName = (sourceName?: string | null): string => {
	if (!sourceName) return '';
	const normalized = sourceName.trim().toLowerCase();
	const names: Record<string, string> = {
		quavermusic: 'Quaver Music',
		'quaver-music': 'Quaver Music',
		deezer: 'Deezer',
		youtube: 'YouTube',
		youtubemusic: 'YouTube Music',
		ytmusic: 'YouTube Music',
		spotify: 'Spotify',
		soundcloud: 'SoundCloud',
		applemusic: 'Apple Music',
		bandcamp: 'Bandcamp',
		twitch: 'Twitch',
		vimeo: 'Vimeo',
		tidal: 'Tidal',
		jiosaavn: 'JioSaavn',
		yandexmusic: 'Yandex Music',
		flowerytts: 'TTS',
		http: 'Direct Link',
		local: 'Local'
	};
	if (names[normalized]) return names[normalized];
	return sourceName
		.trim()
		.split(/[\s_-]+/)
		.filter(Boolean)
		.map((part) => part[0].toUpperCase() + part.slice(1))
		.join(' ');
};

export const formatSessionAction = (action: string): string => {
	const labels: Record<string, string> = {
		PLAY: 'Started playing',
		JOIN: 'Joined voice channel',
		QUEUE_ADD: 'Added to queue',
		QUEUE_REMOVE: 'Removed from queue',
		QUEUE_MOVE: 'Reordered queue',
		QUEUE_CLEAR: 'Cleared queue',
		QUEUE_CLEAR_MINE: 'Cleared own tracks',
		QUEUE_FINISH: 'Queue finished',
		AUTOPLAY_START: 'Autoplay started',
		AUTOPLAY_STOP: 'Autoplay stopped',
		SMARTQUEUE: 'Toggled Smart Queue',
		SKIP: 'Skipped track',
		SKIPTO: 'Jumped to track',
		PREVIOUS: 'Played previous track',
		PAUSE: 'Paused playback',
		RESUME: 'Resumed playback',
		SEEK: 'Seeked track',
		STOP: 'Stopped playback',
		VOLUME: 'Adjusted volume',
		UNMUTE: 'Unmuted audio',
		LOOP: 'Changed loop mode',
		SHUFFLE: 'Toggled shuffle',
		BASSBOOST: 'Toggled Bass Boost',
		NIGHTCORE: 'Toggled Nightcore',
		STAY: 'Toggled 24/7 Stay',
		DISCONNECT: 'Disconnected session',
		BIND: 'Bound text channel'
	};
	if (labels[action]) return labels[action];
	const formatted = action.replace(/_/g, ' ').trim().toLowerCase();
	return formatted ? formatted[0].toUpperCase() + formatted.slice(1) : action;
};

export const parseActivityDetails = (details?: string | null): ActivityDetailToken[] => {
	if (!details) return [];
	const tokens: ActivityDetailToken[] = [];
	const pattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`/g;
	let lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = pattern.exec(details)) !== null) {
		if (match.index > lastIndex) {
			tokens.push({ type: 'text', value: details.slice(lastIndex, match.index) });
		}
		if (match[1] !== undefined && match[2] !== undefined) {
			tokens.push({ type: 'link', label: match[1], href: match[2] });
		} else if (match[3] !== undefined) {
			tokens.push({ type: 'code', value: match[3] });
		}
		lastIndex = pattern.lastIndex;
	}

	if (lastIndex < details.length) {
		tokens.push({ type: 'text', value: details.slice(lastIndex) });
	}

	return tokens;
};

export const getUpdateErrorMessage = (status: string, fallback: string): string => {
	switch (status) {
		case 'error-channel-mismatch':
			return 'You must be in the same voice channel as this instance.';
		case 'error-user-not-in-channel':
			return 'You need to join a voice channel first.';
		case 'error-no-free-instance':
			return 'All Quaver instances are currently busy or lack permissions to join your voice channel.';
		case 'error-bot-permission':
			return 'Quaver does not have permission to join or speak in your voice channel.';
		case 'error-bot-timed-out':
			return 'Quaver is currently timed out in this server.';
		case 'error-inactive-session':
			return 'There is no active session for this instance.';
		case 'error-no-results':
			return 'No results found for the provided query.';
		case 'error-ad-playing':
			return 'This action is unavailable while an ad is playing.';
		case 'error-no-previous-tracks':
			return 'No previous tracks in history.';
		case 'error-not-ready':
			return 'Quaver is not ready to play music right now.';
		case 'error-feature-conflict':
			return 'Disable conflicting mode (Shuffle, Smart Queue, or 24/7 Stay) before doing this.';
		case 'error-feature-disabled':
			return 'This feature is disabled on this Quaver instance.';
		case 'error-feature-not-whitelisted':
			return 'Quaver Premium is required to enable this feature.';
		case 'error-unknown-outcome':
			return 'Request timed out while applying. Check the queue before retrying.';
		case 'error-auth':
			return 'You do not have permission to perform this action.';
		default:
			return fallback;
	}
};

export const hasManageServerPermissions = (permissions?: string): boolean =>
	(Number(permissions) & 0x20) !== 0;

export const friendlyTimeString = (time: TimeObject): string => {
	if (time.s >= 30 && time.m > 0) {
		return `${time.m + 1} minute${time.m + 1 > 1 ? 's' : ''}`;
	} else if (time.m > 0) {
		return `${time.m} minute${time.m > 1 ? 's' : ''}`;
	} else {
		return `${time.s} second${time.s > 1 ? 's' : ''}`;
	}
};

export const getGuildIconURL = (guild: WebGuild): string =>
	`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=4096`;

export const getGuildBannerURL = (guild: WebGuild): string =>
	`https://cdn.discordapp.com/banners/${guild.id}/${guild.banner}.png?size=4096`;

export const getUserAvatarURL = (user: WebUser): string =>
	`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=4096`;

export const fetchUser = async (socket: Socket, token: string) => {
	return new Promise<{ status: string; user: WebUser; version: string }>((resolve, reject) => {
		socket.emit(
			'fetchuser',
			[token],
			(response: { status: string; user: WebUser; version: string }) => {
				if (response.status !== 'success') reject();
				else resolve(response);
			}
		);
	});
};

export const fetchGuilds = async (socket: Socket, token: string) => {
	return new Promise<{
		status: string;
		guilds: { message?: string } & WebGuild[];
		version: string;
	}>((resolve, reject) => {
		socket.emit(
			'fetchguilds',
			[token],
			(response: {
				status: string;
				guilds: { message?: string } & WebGuild[];
				version: string;
			}) => {
				if (response.status !== 'success') reject();
				else resolve(response);
			}
		);
	});
};

export const join = async (socket: Socket, guildId: Snowflake, instanceId?: string) => {
	const args: unknown[] = instanceId ? [guildId, instanceId] : [guildId];
	return new Promise<{ status: string; instanceId?: string }>((resolve, reject) => {
		socket.emit('join', args, (response: { status: string; instanceId?: string }) => {
			if (response.status !== 'success') reject();
			else resolve(response);
		});
	});
};

export const request = async (
	socket: Socket,
	guildId: Snowflake,
	type: string,
	instanceId?: string
) => {
	const args: unknown[] = instanceId ? [guildId, type, instanceId] : [guildId, type];
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return new Promise<{ status: string; response?: any; version?: string; capabilities?: string[] }>(
		(resolve, reject) => {
			socket.emit(
				'request',
				args,
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				(response: {
					status: string;
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					response?: any;
					version?: string;
					capabilities?: string[];
				}) => {
					if (response.status !== 'success') reject();
					else resolve(response);
				}
			);
		}
	);
};

export const fetchVersion = async (
	socket: Socket,
	timeoutMs = 1500
): Promise<WebVersionResponse | null> => {
	return new Promise<WebVersionResponse | null>((resolve) => {
		let settled = false;
		const timer = setTimeout(() => {
			if (settled) return;
			settled = true;
			resolve(null);
		}, timeoutMs);

		socket.emit('version', [], (response?: WebVersionResponse) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			if (!response || response.status !== 'success') {
				resolve(null);
				return;
			}
			resolve(response);
		});
	});
};

export const searchTracksSocket = async (
	socket: Socket,
	guildId: Snowflake,
	query: string,
	timeoutMs = 6000
): Promise<WebSearchResponse> => {
	return new Promise<WebSearchResponse>((resolve) => {
		let settled = false;
		const timer = setTimeout(() => {
			if (settled) return;
			settled = true;
			resolve({ status: 'error-timeout' });
		}, timeoutMs);

		socket.emit('search', [guildId, query], (response?: WebSearchResponse) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve(response ?? { status: 'error-generic' });
		});
	});
};

export const getInitials = (name: string): string => {
	const cleaned = name.replace(/\s+/g, ' ').trim();
	const parts = cleaned.split(/([ .\-#])/).filter(Boolean);
	let result = '';
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i];
		if (['.', '-', '#'].includes(part)) {
			result += part;
		} else if (part !== ' ') {
			result += part[0];
		}
	}
	return result;
};

export const preload = (src: string): Promise<string> => {
	if (src === '') return Promise.resolve('');
	return new Promise(function (resolve) {
		const img = new Image();
		img.onload = () => resolve(src);
		img.onerror = () => resolve('');
		img.src = src;
	});
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const lazy = (image: any, src: string) => {
	if (!src) return { destroy() {} };
	const loaded = () => {
		image.style.opacity = '1';
	};
	const observer = new IntersectionObserver(
		(entries) => {
			if (entries[0].isIntersecting) {
				image.src = src;
				if (image.complete) {
					loaded();
				} else {
					image.addEventListener('load', loaded);
				}
			}
		},
		{
			root: null,
			rootMargin: '0px',
			threshold: 0
		}
	);
	observer.observe(image);

	return {
		destroy() {
			observer.disconnect();
			image.removeEventListener('load', loaded);
		}
	};
};

export const scrollChildIntoView = (
	container: HTMLElement,
	target: HTMLElement,
	block: 'center' | 'nearest' = 'center'
) => {
	if (block === 'nearest') {
		target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
		return;
	}

	const containerRect = container.getBoundingClientRect();
	const targetRect = target.getBoundingClientRect();

	const containerScrollTop = container.scrollTop;
	const targetOffsetTop = targetRect.top - containerRect.top;

	const offsetToCenter = targetOffsetTop - containerRect.height / 2 + targetRect.height / 2;

	container.scrollTo({
		top: containerScrollTop + offsetToCenter,
		behavior: 'smooth'
	});
};

export const sortGuilds = (a: WebGuild, b: WebGuild) => {
	if (a.botInGuild && !a.idle && b.botInGuild && b.idle) return -1;
	if (b.botInGuild && !b.idle && a.botInGuild && a.idle) return 1;
	if (a.botInGuild && !b.botInGuild) return -1;
	if (b.botInGuild && !a.botInGuild) return 1;
	if (!a.permissions || !b.permissions) return 0;
	if ((Number(a.permissions) & 0x20) !== 0 && (Number(b.permissions) & 0x20) === 0) return -1;
	if ((Number(b.permissions) & 0x20) !== 0 && (Number(a.permissions) & 0x20) === 0) return 1;
	return a.name.localeCompare(b.name);
};

export const signout = async (guildId?: Snowflake) => {
	const result = await fetch('/signout', {
		method: 'POST',
		body: JSON.stringify({ guildId }),
		headers: { 'content-type': 'application/json' }
	});
	const json = (await result.json()) as { success: boolean };
	if (!json.success) throw new Error('Failed to sign out');
	return result;
};

export const successToast = (message: string) =>
	toast.push(message, {
		theme: {
			'--toastBackground': '#15803d',
			'--toastColor': '#ffffff'
		}
	});

export const errorToast = (message: string) =>
	toast.push(message, {
		theme: {
			'--toastBackground': '#dc2626',
			'--toastColor': '#ffffff'
		}
	});

export const infoToast = (message: string) =>
	toast.push(message, {
		theme: {
			'--toastBackground': '#2563eb',
			'--toastColor': '#ffffff'
		}
	});

export const warningToast = (message: string) =>
	toast.push(message, {
		theme: {
			'--toastBackground': '#d97706',
			'--toastColor': '#ffffff',
			'--toastBarBackground': '#b45309'
		}
	});
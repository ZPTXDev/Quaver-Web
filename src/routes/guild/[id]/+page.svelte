<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import {
		GuildSelector,
		Navbar,
		ServerSidebar,
		TrackCard,
		TrackSearchBar,
		VersionBanner
	} from '$components';
	import { AudioLines, Snooze } from '$components/icons';
	import { featureMap, initialWebUserState, toastOptions } from '$lib/constants';
	import { recordServerVersion, state as states } from '$lib/states.svelte';
	import {
		errorToast,
		fetchGuilds,
		fetchUser,
		fetchVersion,
		formatSessionAction,
		formatTrackDuration,
		friendlyTimeString,
		getGuildIconURL,
		getInitials,
		getInstanceLabel,
		getUpdateErrorMessage,
		hasManageServerPermissions as hasManageServerPermissionsUtil,
		infoToast,
		join,
		lazy,
		preload,
		request,
		scrollChildIntoView,
		signout,
		successToast,
		type SessionLogEntry,
		type WebGuild,
		type WebGuildInstance,
		type WebUser
	} from '$lib/util';
	import { SvelteToast } from '@zerodevx/svelte-toast';
	import { msToTime, msToTimeString } from '@zptxdev/zptx-lib';
	import chroma from 'chroma-js';
	import ColorThief from 'colorthief';
	import {
		Checkbox,
		Dropdown,
		DropdownGroup,
		DropdownHeader,
		DropdownItem,
		Toggle,
		Tooltip
	} from 'flowbite-svelte';
	import {
		AdjustmentsVerticalOutline,
		ArrowsRepeatCountOutline,
		ArrowsRepeatOutline,
		BackwardStepSolid,
		CheckOutline,
		ChevronDownOutline,
		ForwardStepSolid,
		ListMusicOutline,
		ShuffleOutline,
		VolumeDownOutline,
		VolumeMuteOutline,
		VolumeUpOutline
	} from 'flowbite-svelte-icons';
	import { onMount } from 'svelte';
	import RangeSlider from 'svelte-range-slider-pips';
	import { SvelteDate } from 'svelte/reactivity';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const colorThief = new (ColorThief as any)();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let positionUpdateInterval: any;
	let date = new SvelteDate();

	let guild: WebGuild = $state({} as WebGuild);
	let guilds: WebGuild[] = $state([]);
	let user: WebUser = $state(initialWebUserState);

	let addTrackLoading = $state(false);
	let addTrackValue = $state('');
	let queueSearchValue = $state('');
	let queueSearchFilterIds = $state([] as string[]);
	let lastRewindClick = $state(0);

	// Layout & View state
	let activeStageTab: 'queue' | 'lyrics' | 'activity' = $state('queue');
	let rightPanelOpen = $state(true);
	let rightPanelMode: 'now-playing' | 'lyrics' = $state('now-playing');
	let sidebarCollapsed = $state(false);
	let settingsPopoverOpen = $state(false);
	let capabilities: string[] = $state([]);
	let healthWarning: string | null = $state(null);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let player: any = $state({
		connected: false,
		playing: {
			nothingPlaying: true
		},
		paused: true,
		loop: 0,
		volume: 100,
		shuffle: false,
		sessionLogs: [] as SessionLogEntry[]
	});
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let settings: any = $state({});
	let position = $state({
		current: 0,
		lastKnown: 0,
		dragging: false
	});
	let currentVolume = $state(-1);
	let heroTintHex = $state('');

	let lyrics = $state({
		noHits: false,
		loading: false,
		text: [] as { text: string; time: number }[],
		artist: '',
		album: '',
		title: '',
		duration: 0,
		lastScrolledElementId: '',
		color: {
			bg: '',
			text: ''
		},
		autoScrollEnabled: true
	});

	let loading = $state(true);
	let gsOpen = $state(false);
	let instances: WebGuildInstance[] = $state([]);
	let selectedInstanceId: string | undefined = $state(undefined);
	let switchingInstance = $state(false);
	let instanceDropdownOpen = $state(false);

	let hasMultipleInstances = $derived(instances.length > 1);
	let selectedInstance = $derived(
		instances.find((inst) => inst.instanceId === selectedInstanceId) ?? instances[0]
	);
	let instanceBotIds = $derived(
		instances.map((inst) => inst.botUserId).filter((id): id is string => Boolean(id))
	);
	let inactiveLessTimeouts = $derived(!player.connected || player.playing?.nothingPlaying);
	let hasTimeout = $derived(player.timeout || player.pauseTimeout);
	let inactive = $derived(inactiveLessTimeouts || hasTimeout);
	let inVoiceChannel = $derived(Boolean(player.connected && player.channel));
	let leavingInMs = $derived((player.timeout || player.pauseTimeout) - date.getTime());
	let leavingIn = $derived(friendlyTimeString(msToTime(Math.max(0, leavingInMs))));
	let hasManageServerPermissions = $derived(hasManageServerPermissionsUtil(guild?.permissions));
	let isAd = $derived(player.playing.track?.isAd === true);
	let hasTrackPermissions = $derived(
		!isAd && (player.playing.track?.requesterId === user.id || hasManageServerPermissions)
	);
	let hasVoteSkipped = $derived(!inactive && player.playing.skip?.users?.includes(user.id));
	let skipVoteCount = $derived(player.playing.skip?.users?.length ?? 0);
	let skipVoteRequired = $derived(player.playing.skip?.required ?? 0);
	let volume = $derived(player.volume ?? 100);
	let hasSearchCapability = $derived(capabilities.includes('search'));
	let hasSkipToCapability = $derived(capabilities.includes('skipto'));
	let hasMoveCapability = $derived(capabilities.includes('move'));
	let hasClearCapability = $derived(capabilities.includes('clear'));
	let hasDisconnectCapability = $derived(capabilities.includes('disconnect'));

	let canReorderQueue = $derived(
		hasMoveCapability && !player.shuffle && !settings?.smartqueue?.enabled && !inactive
	);
	let canSkipToTrack = $derived(
		hasSkipToCapability && hasTrackPermissions && !inactive && !isAd && !player.shuffle
	);
	let hasOwnQueuedTracks = $derived(
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(player.queue ?? []).some((t: any) => t.requesterId === user.id)
	);
	let canClearAllQueue = $derived(
		(player.queue?.length ?? 0) > 0 &&
			(hasManageServerPermissions ||
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				(player.queue ?? []).every((t: any) => t.requesterId === user.id))
	);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let queue: any[] = $derived(
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(player.queue ?? []).filter((track: any) => {
			const q = queueSearchValue.trim().toLowerCase();
			const matchesQuery =
				!q ||
				track.info.title.toLowerCase().includes(q) ||
				track.info.author.toLowerCase().includes(q);
			const matchesRequester =
				queueSearchFilterIds.length === 0 || queueSearchFilterIds.includes(track.requesterId);
			return matchesQuery && matchesRequester;
		})
	);

	let totalQueueDurationMs = $derived(
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(player.queue ?? []).reduce((acc: number, track: any) => {
			if (track?.info?.isStream) return acc;
			return acc + (track?.info?.length ?? 0);
		}, 0)
	);

	let lyricsMetaMatchesTrack = $derived(
		player.playing.track?.info.title === lyrics.title &&
			player.playing.track?.info.author === lyrics.artist &&
			player.playing.track?.pluginInfo?.albumName === lyrics.album &&
			Math.round(player.playing.track?.info.length / 1000) === lyrics.duration
	);
	let lyricsExistsForTrack = $derived(lyrics.text.length > 0 && lyricsMetaMatchesTrack);
	let lyricsUnsynced = $derived(
		!lyricsExistsForTrack ||
			!lyrics.text.some((line: { text: string; time: number }) => line.time !== 0)
			? 'full'
			: lyrics.text.some((line: { text: string; time: number }) => line.time !== 0) &&
				  lyrics.text.filter(
						(line: { text: string; time: number }) => line.time === 0 && line.text !== ''
				  ).length > 0
				? 'partial'
				: false
	);

	let activeLyricIndex = $derived.by(() => {
		if (!lyricsExistsForTrack || lyricsUnsynced === 'full') return -1;
		let active = -1;
		for (let i = 0; i < lyrics.text.length; i++) {
			const line = lyrics.text[i];
			if (i !== 0 && line.time === 0) continue;
			if (position.current >= line.time) {
				active = i;
			} else {
				break;
			}
		}
		return active;
	});

	let activeLyricPreview = $derived(
		activeLyricIndex >= 0 ? lyrics.text[activeLyricIndex]?.text ?? '' : ''
	);

	let uniqueRequesterTracks = $derived(
		(player.queue ?? []).filter(
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(value: any, index: number, self: any[]) =>
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				self.findIndex((v: any) => v.requesterId === value.requesterId) === index
		)
	);

	let currentTrackRequesterLabel = $derived.by(() => {
		const track = player.playing?.track;
		if (!track || isAd) return '';
		const isAutoplayTrack =
			((instanceBotIds.length > 0 && instanceBotIds.includes(track.requesterId)) ||
				track.requesterId === env.PUBLIC_DISCORD_CLIENT_ID) &&
			!track.isAd;
		return isAutoplayTrack ? 'Auto-play' : (track.requesterTag ?? 'Unknown');
	});

	let sessionLogs: SessionLogEntry[] = $derived(
		[...(player.sessionLogs ?? [])].reverse()
	);

	function toggleAutoScroll() {
		if (lyricsUnsynced === 'full') return;
		lyrics.autoScrollEnabled = !lyrics.autoScrollEnabled;
	}

	function queueSearchFilterUpdated(event: Event) {
		if (!(event.target instanceof HTMLInputElement)) return;
		const val = event.target.value;
		if (event.target.checked) {
			if (!queueSearchFilterIds.includes(val)) queueSearchFilterIds.push(val);
		} else {
			const index = queueSearchFilterIds.indexOf(val);
			if (index > -1) queueSearchFilterIds.splice(index, 1);
		}
	}

	async function getLyrics() {
		if (inactiveLessTimeouts || player.playing.track?.info.isStream || isAd) return;
		if (lyrics.loading || lyricsExistsForTrack || (lyricsMetaMatchesTrack && lyrics.noHits)) return;
		lyrics.loading = true;
		lyrics.noHits = false;
		lyrics.artist = player.playing.track?.info.author;
		lyrics.album = player.playing.track?.pluginInfo?.albumName;
		lyrics.title = player.playing.track?.info.title;
		lyrics.duration = Math.round(player.playing.track?.info.length / 1000);
		const LYRICS_URL = `https://lrclib.net/api/get?track_name=${encodeURIComponent(player.playing.track?.info.title)}&artist_name=${encodeURIComponent(player.playing.track?.info.author)}&album_name=${encodeURIComponent(player.playing.track?.pluginInfo?.albumName ?? '')}&duration=${Math.round(player.playing.track?.info?.length / 1000)}`;
		try {
			const response = await fetch(LYRICS_URL);
			if (!response.ok) {
				lyrics.noHits = true;
				lyrics.loading = false;
				return;
			}
			const payload = await response.json();
			if (payload.code) {
				lyrics.noHits = true;
				if (payload.code !== 404) console.error('Error fetching lyrics:', payload);
				lyrics.loading = false;
				return;
			}
			if (payload?.syncedLyrics || payload.plainLyrics) {
				lyrics.lastScrolledElementId = '';
				if (payload.syncedLyrics) {
					lyrics.text = payload.syncedLyrics
						.trimEnd()
						.split('\n')
						.map((line: string) => {
							const match = line.trimEnd().match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?]\s*(.*)$/);
							if (match) {
								const minutes = parseInt(match[1], 10);
								const seconds = parseInt(match[2], 10);
								const milliseconds = match[3] ? parseInt(match[3], 10) : 0;
								return {
									text: match[4],
									time: (minutes * 60 + seconds) * 1000 + milliseconds
								};
							}
							return { text: line, time: 0 };
						});
				} else {
					lyrics.text = payload.plainLyrics
						.trimEnd()
						.split('\n')
						.map((line: string) => ({
							text: line.trimEnd(),
							time: 0
						}));
				}
			} else {
				lyrics.noHits = true;
			}
		} catch (error) {
			console.error('Error fetching lyrics:', error);
			lyrics.noHits = true;
		} finally {
			lyrics.loading = false;
		}
	}

	function lyricLineOpacity(index: number): string {
		if (lyricsUnsynced === 'full') return 'opacity-90';
		if (index === activeLyricIndex) return 'opacity-100 scale-[1.01]';
		if (activeLyricIndex >= 0 && index < activeLyricIndex) return 'opacity-40';
		return 'opacity-65';
	}

	async function artworkImgLoaded(event: Event) {
		if (!(event.target instanceof HTMLImageElement)) return;
		const img = event.target;
		if (!img.complete || img.naturalWidth === 0) return;
		try {
			const color = colorThief.getColor(img);
			const chromaColor = chroma(color);
			heroTintHex = chromaColor.hex();
			const blackContrast = chroma.contrastAPCA('black', chromaColor);
			const whiteContrast = chroma.contrastAPCA('white', chromaColor);
			lyrics.color.bg = `background-color: ${chromaColor.hex()}`;
			if (blackContrast >= 45) {
				lyrics.color.text = 'color: #0b0b0c';
				return;
			}
			if (whiteContrast <= -45) {
				lyrics.color.text = 'color: #ffffff';
				return;
			}
			lyrics.color.text = `color: ${blackContrast - 106 > whiteContrast - -108 ? '#0b0b0c' : '#ffffff'}`;
		} catch {
			// Ignore canvas tainting for hosts without CORS headers
		}
	}

	function emitUpdate(
		payload: { type: string; value?: unknown },
		callback: (response: { status: string; instanceId?: string }) => void
	) {
		const args: unknown[] = [guild.id, payload];
		if (selectedInstanceId) args.push(selectedInstanceId);
		states.socket.emit('update', args, callback);
	}

	function addTrackQuery(query: string) {
		if (addTrackLoading || !query.trim()) return;
		addTrackLoading = true;
		emitUpdate({ type: 'add', value: query.trim() }, async (response) => {
			if (response.status === 'success') {
				addTrackValue = '';
				if (response.instanceId && response.instanceId !== selectedInstanceId) {
					await switchInstance(response.instanceId);
				}
				successToast('Added to the queue.');
			} else {
				errorToast(
					getUpdateErrorMessage(response.status, 'An error occurred while adding the track.')
				);
			}
			addTrackLoading = false;
		});
	}

	function clearQueueAction(mode: 'all' | 'mine') {
		if (inactive || !hasClearCapability) return;
		emitUpdate({ type: 'clear', value: mode }, (response) => {
			if (response.status !== 'success') {
				errorToast(getUpdateErrorMessage(response.status, 'Failed to clear the queue.'));
				return;
			}
			successToast(mode === 'mine' ? 'Removed your tracks from the queue.' : 'Queue cleared.');
		});
	}

	function disconnectSession() {
		if (!inVoiceChannel || !hasDisconnectCapability) return;
		emitUpdate({ type: 'disconnect' }, (response) => {
			if (response.status !== 'success') {
				errorToast(
					getUpdateErrorMessage(
						response.status,
						'Failed to disconnect. Disable 24/7 Stay mode first if enabled.'
					)
				);
				return;
			}
			infoToast('Disconnected from voice channel.');
		});
	}

	function pausePlayPlayer() {
		if (inactive || isAd) return;
		player.paused = !player.paused;
		emitUpdate({ type: 'paused', value: player.paused }, (response) => {
			if (response.status !== 'success') {
				player.paused = !player.paused;
				if (response.status === 'error-ad-playing') {
					errorToast(
						`Cannot ${player.paused ? 'resume' : 'pause'} the player while an ad is playing.`
					);
				} else {
					errorToast(
						getUpdateErrorMessage(
							response.status,
							`Failed to ${player.paused ? 'pause' : 'resume'} the player.`
						)
					);
				}
			}
		});
	}

	function shuffle() {
		if (inactive) return;
		player.shuffle = !player.shuffle;
		emitUpdate({ type: 'shuffle', value: player.shuffle }, (response) => {
			if (response.status !== 'success') {
				player.shuffle = !player.shuffle;
				errorToast(getUpdateErrorMessage(response.status, 'Failed to shuffle the queue.'));
			}
		});
	}

	function seekTo(ms: number) {
		if (
			!hasTrackPermissions ||
			inactive ||
			isAd ||
			player.playing.duration === 0 ||
			player.playing.nothingPlaying ||
			player.playing.track?.info.isStream ||
			player.pauseTimeout
		)
			return;
		position.dragging = true;
		position.current = ms;
		if (player.connected && !player.playing?.nothingPlaying) {
			emitUpdate({ type: 'seek', value: ms }, (response) => {
				if (response.status !== 'success') {
					position.current = position.lastKnown;
					position.dragging = false;
					if (response.status === 'error-ad-playing') {
						errorToast('Cannot seek while an ad is playing.');
					} else {
						errorToast(getUpdateErrorMessage(response.status, 'Failed to seek the track.'));
					}
					return;
				}
				position.lastKnown = position.current;
				position.dragging = false;
			});
		}
	}

	function rewind() {
		if (
			!hasTrackPermissions ||
			isAd ||
			player.playing.duration === 0 ||
			player.playing.nothingPlaying ||
			player.playing.track?.info.isStream ||
			player.pauseTimeout
		)
			return;

		const now = Date.now();
		const timeSinceLastClick = now - lastRewindClick;

		if (timeSinceLastClick < 2000 && position.current < 3000) {
			lastRewindClick = 0;
			if (player.connected && !player.playing?.nothingPlaying) {
				emitUpdate({ type: 'previous' }, (response) => {
					if (response.status !== 'success') {
						if (response.status === 'error-ad-playing') {
							errorToast('Cannot go to previous track while an ad is playing.');
						} else if (response.status === 'error-no-previous-tracks') {
							errorToast('No previous tracks in history.');
						} else {
							errorToast(
								getUpdateErrorMessage(response.status, 'Failed to go to previous track.')
							);
						}
					}
				});
			}
			return;
		}

		lastRewindClick = now;
		position.dragging = true;
		position.current = 0;
		if (player.connected && !player.playing?.nothingPlaying) {
			emitUpdate({ type: 'seek', value: 0 }, (response) => {
				if (response.status !== 'success') {
					position.current = position.lastKnown;
					position.dragging = false;
					if (response.status === 'error-ad-playing') {
						errorToast('Cannot seek while an ad is playing.');
					} else {
						errorToast(getUpdateErrorMessage(response.status, 'Failed to rewind the track.'));
					}
					return;
				}
				position.lastKnown = position.current;
				position.dragging = false;
			});
		}
	}

	function skip() {
		if (inactive || hasVoteSkipped || isAd) return;
		emitUpdate({ type: 'skip' }, (response) => {
			if (response.status !== 'success') {
				if (response.status === 'error-ad-playing') {
					errorToast('Cannot skip while an ad is playing.');
				} else {
					errorToast(getUpdateErrorMessage(response.status, 'Failed to skip the track.'));
				}
			}
		});
	}

	function loop() {
		if (inactive) return;
		player.loop = (player.loop + 1) % 3;
		emitUpdate({ type: 'loop', value: player.loop }, (response) => {
			if (response.status !== 'success') {
				player.loop = (player.loop - 1 + 3) % 3;
				errorToast(
					getUpdateErrorMessage(
						response.status,
						`Failed to ${player.loop === 0 ? 'disable looping' : player.loop === 2 ? 'enable single track loop' : 'enable queue loop'}.`
					)
				);
			}
		});
	}

	function mute() {
		if (!inVoiceChannel) return;
		const isMuted = player.volume === 0;
		if (isMuted) {
			emitUpdate({ type: 'unmute' }, (response) => {
				if (response.status !== 'success') {
					errorToast(getUpdateErrorMessage(response.status, 'Failed to unmute the player.'));
				}
			});
		} else {
			currentVolume = 0;
			emitUpdate({ type: 'volume', value: 0 }, (response) => {
				if (response.status !== 'success') {
					errorToast(getUpdateErrorMessage(response.status, 'Failed to mute the player.'));
					currentVolume = -1;
					return;
				}
				player.volume = 0;
				currentVolume = -1;
			});
		}
	}

	function bassboostToggle() {
		if (inactive) return;
		player.filters = player.filters ?? { bassboost: false, nightcore: false };
		player.filters.bassboost = !player.filters.bassboost;
		emitUpdate({ type: 'bassboost', value: player.filters.bassboost }, (response) => {
			if (response.status !== 'success') {
				errorToast(
					getUpdateErrorMessage(
						response.status,
						`Failed to ${player.filters.bassboost ? 'enable' : 'disable'} Bass Boost.`
					)
				);
				player.filters.bassboost = !player.filters.bassboost;
				return;
			}
			infoToast(
				`<div class="flex flex-col gap-0.5"><span>Bass Boost <strong>${player.filters.bassboost ? 'enabled' : 'disabled'}</strong>.</span><span class="text-xs opacity-85">Filters may take a few seconds to apply.</span></div>`
			);
		});
	}

	function nightcoreToggle() {
		if (inactive) return;
		player.filters = player.filters ?? { bassboost: false, nightcore: false };
		player.filters.nightcore = !player.filters.nightcore;
		emitUpdate({ type: 'nightcore', value: player.filters.nightcore }, (response) => {
			if (response.status !== 'success') {
				errorToast(
					getUpdateErrorMessage(
						response.status,
						`Failed to ${player.filters.nightcore ? 'enable' : 'disable'} Nightcore.`
					)
				);
				player.filters.nightcore = !player.filters.nightcore;
				return;
			}
			infoToast(
				`<div class="flex flex-col gap-0.5"><span>Nightcore <strong>${player.filters.nightcore ? 'enabled' : 'disabled'}</strong>.</span><span class="text-xs opacity-85">Filters may take a few seconds to apply.</span></div>`
			);
		});
	}

	function settingsToggle(event: Event) {
		if (!event.target || !(event.target instanceof HTMLInputElement)) return;
		const enabled = event.target.checked;
		const id = event.target.dataset.feature ?? event.target.id;
		if (!featureMap[id] || !settings[id]) return;
		if (enabled && !settings[id].whitelisted) {
			event.target.checked = false;
			errorToast(`You need <strong>Quaver Premium</strong> to enable ${featureMap[id].name}.`);
			return;
		}
		emitUpdate({ type: `${featureMap[id].id}Feature`, value: enabled }, (response) => {
			if (response.status !== 'success' && event.target instanceof HTMLInputElement) {
				event.target.checked = settings[id].enabled;
				errorToast(
					getUpdateErrorMessage(
						response.status,
						`Failed to ${enabled ? 'enable' : 'disable'} ${featureMap[id].name}.`
					)
				);
				return;
			}
			settings[id].enabled = enabled;
		});
	}

	function positionFormatter(val: number): string {
		return msToTimeString(msToTime(val), true);
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function getPosition(playing: any): number {
		return playing.nothingPlaying ? 0 : playing.elapsed;
	}
	function positionUpdateIntervalFn() {
		if (!inactive && !position.dragging) {
			position.current += 1000;
		}
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function positionDragStarted(event: any) {
		position.dragging = true;
		position.current = parseInt(event.detail.value);
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function positionDragChanged(event: any) {
		position.dragging = true;
		position.current = parseInt(event.detail.value);
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function positionDragStopped(event: any) {
		position.dragging = true;
		position.current = parseInt(event.detail.value);
		if (player.connected && !player.playing?.nothingPlaying) {
			emitUpdate({ type: 'seek', value: parseInt(event.detail.value) }, (response) => {
				if (response.status !== 'success') {
					position.current = position.lastKnown;
					position.dragging = false;
					errorToast(getUpdateErrorMessage(response.status, 'Failed to seek the track.'));
					return;
				}
				position.lastKnown = position.current;
				position.dragging = false;
			});
		}
	}
	function volumeFormatter(val: number): string {
		return `${val}%`;
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function volumeDragStarted(event: any) {
		currentVolume = parseInt(event.detail.value);
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function volumeDragChanged(event: any) {
		currentVolume = parseInt(event.detail.value);
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function volumeDragStopped(event: any) {
		currentVolume = parseInt(event.detail.value);
		emitUpdate({ type: 'volume', value: parseInt(event.detail.value) }, (response) => {
			if (response.status !== 'success') {
				player.volume = parseInt(event.detail.startValue);
				currentVolume = -1;
				errorToast(getUpdateErrorMessage(response.status, 'Failed to update the volume.'));
				return;
			}
			player.volume = parseInt(event.detail.value);
			currentVolume = -1;
		});
	}

	function formatRelativeLogTime(ts: number): string {
		const diffSec = Math.max(0, Math.floor((date.getTime() - ts) / 1000));
		if (diffSec < 10) return 'just now';
		if (diffSec < 60) return `${diffSec}s ago`;
		const diffMin = Math.floor(diffSec / 60);
		if (diffMin < 60) return `${diffMin}m ago`;
		const diffHr = Math.floor(diffMin / 60);
		return `${diffHr}h ago`;
	}

	function resetPlayerView() {
		clearInterval(positionUpdateInterval);
		heroTintHex = '';
		player = {
			connected: false,
			playing: {
				nothingPlaying: true
			},
			paused: true,
			loop: 0,
			volume: 100,
			shuffle: false,
			sessionLogs: []
		};
		position = {
			current: 0,
			lastKnown: 0,
			dragging: false
		};
		lyrics = {
			noHits: false,
			loading: false,
			text: [],
			artist: '',
			album: '',
			title: '',
			duration: 0,
			lastScrolledElementId: '',
			color: {
				bg: '',
				text: ''
			},
			autoScrollEnabled: true
		};
		queueSearchValue = '';
		queueSearchFilterIds = [];
	}

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	async function applyPlayerState(playerState: any) {
		if (playerState !== null) {
			player = { ...playerState, connected: true };
		}
		if (!player.playing?.nothingPlaying) {
			position.current = getPosition(player.playing);
			position.lastKnown = position.current;
			if (!player.paused) {
				clearInterval(positionUpdateInterval);
				positionUpdateInterval = setInterval(positionUpdateIntervalFn, 1000);
			}
			await getLyrics();
		}
	}

	async function switchInstance(targetInstanceId: string) {
		if (!guild?.id || switchingInstance || targetInstanceId === selectedInstanceId) return;
		switchingInstance = true;
		instanceDropdownOpen = false;
		try {
			resetPlayerView();
			const joinRes = await join(states.socket, guild.id, targetInstanceId);
			selectedInstanceId = joinRes.instanceId ?? targetInstanceId;
			const p = await request(states.socket, guild.id, 'player', selectedInstanceId);
			if (Array.isArray(p.capabilities)) capabilities = p.capabilities;
			recordServerVersion(p.version, p.capabilities);
			await applyPlayerState(p.response);
		} catch {
			errorToast('Failed to switch Quaver instance.');
		} finally {
			switchingInstance = false;
		}
	}

	function detachSocketListeners() {
		states.socket.off('intervalTrackUpdate');
		states.socket.off('queueUpdate');
		states.socket.off('filterUpdate');
		states.socket.off('loopUpdate');
		states.socket.off('shuffleUpdate');
		states.socket.off('pauseUpdate');
		states.socket.off('volumeUpdate');
		states.socket.off('channelUpdate');
		states.socket.off('textChannelUpdate');
		states.socket.off('timeoutUpdate');
		states.socket.off('pauseTimeoutUpdate');
		states.socket.off('playerDisconnect');
		states.socket.off('stayFeatureUpdate');
		states.socket.off('autoLyricsFeatureUpdate');
		states.socket.off('autoPlayFeatureUpdate');
		states.socket.off('smartQueueFeatureUpdate');
		states.socket.off('instancesUpdate');
		states.socket.off('sessionLogUpdate');
		states.socket.off('gatewayHealthUpdate');
		states.socket.off('mediaHealthUpdate');
	}

	async function loadData() {
		loading = true;
		detachSocketListeners();

		const previousGuildId = guild?.id;
		resetPlayerView();
		healthWarning = null;
		if (previousGuildId !== data.guildId) {
			instances = [];
			selectedInstanceId = undefined;
		}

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
				if (Array.isArray(versionRes.capabilities) && capabilities.length === 0) {
					capabilities = versionRes.capabilities;
				}
			} else {
				recordServerVersion(userRes.version);
			}
			states.manualLoading = false;
			const guildsRes = await fetchGuilds(states.socket, data.token as string);
			recordServerVersion(guildsRes.version);
			guilds = guildsRes.guilds;
			if (!guilds?.some((g) => g.id === data.guildId)) {
				return goto('/dashboard');
			}
			guild = guilds.find((g) => g.id === data.guildId) as WebGuild;
			if (!guild.botInGuild) {
				if ((Number(guild.permissions) & 0x20) !== 0) {
					return goto(
						`https://discord.com/api/oauth2/authorize?client_id=${env.PUBLIC_DISCORD_CLIENT_ID}&redirect_uri=${location.origin}&response_type=code&scope=applications.commands%20bot&permissions=3459072&guild_id=${data.guildId}`
					);
				}
				return goto('/dashboard');
			}
			try {
				const instRes = await request(states.socket, guild.id, 'instances');
				if (Array.isArray(instRes.capabilities)) capabilities = instRes.capabilities;
				recordServerVersion(instRes.version, instRes.capabilities);
				if (instRes.response?.instances?.length) {
					instances = instRes.response.instances as WebGuildInstance[];
					const keepCurrent =
						selectedInstanceId &&
						instances.some((inst) => inst.instanceId === selectedInstanceId);
					selectedInstanceId = keepCurrent
						? selectedInstanceId
						: (instRes.response.recommendedInstanceId ?? instances[0].instanceId);
				} else {
					instances = [];
					selectedInstanceId = undefined;
				}
			} catch {
				instances = [];
				selectedInstanceId = undefined;
			}
			const joinRes = await join(states.socket, data.guildId, selectedInstanceId);
			if (joinRes.instanceId && instances.length > 0) {
				selectedInstanceId = joinRes.instanceId;
			}
			const p = await request(states.socket, guild.id, 'player', selectedInstanceId);
			if (Array.isArray(p.capabilities)) capabilities = p.capabilities;
			recordServerVersion(p.version, p.capabilities);
			if (p.response !== null) player = { ...p.response, connected: true };
			const s = await request(states.socket, guild.id, 'settings');
			if (Array.isArray(s.capabilities) && capabilities.length === 0) {
				capabilities = s.capabilities;
			}
			recordServerVersion(s.version, s.capabilities);
			if (s.response) settings = s.response;
			loading = false;
		} catch {
			await signout();
			return goto('/');
		} finally {
			if (!player.playing?.nothingPlaying) {
				position.current = getPosition(player.playing);
				position.lastKnown = position.current;
				if (!player.paused) {
					clearInterval(positionUpdateInterval);
					positionUpdateInterval = setInterval(positionUpdateIntervalFn, 1000);
				}
				await getLyrics();
			}
			states.socket.on('intervalTrackUpdate', (playing) => {
				player.playing = playing;
				player.connected = true;
				if (
					!position.dragging &&
					!player.paused &&
					(position.lastKnown !== getPosition(playing) || position.lastKnown > position.current)
				) {
					position.current = getPosition(playing);
					position.lastKnown = position.current;
					clearInterval(positionUpdateInterval);
					positionUpdateInterval = setInterval(positionUpdateIntervalFn, 1000);
				} else if (position.dragging) {
					position.lastKnown = getPosition(playing);
				}
				getLyrics();
			});
			states.socket.on('queueUpdate', (q) => {
				player.queue = q;
				queueSearchFilterIds = queueSearchFilterIds.filter((id) =>
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					uniqueRequesterTracks.some((track: any) => track.requesterId === id)
				);
			});
			states.socket.on('filterUpdate', (filters) => {
				player.filters = filters;
			});
			states.socket.on('loopUpdate', (loopVal) => {
				player.loop = loopVal;
			});
			states.socket.on('shuffleUpdate', (shuffleVal) => {
				player.shuffle = shuffleVal;
			});
			states.socket.on('pauseUpdate', (paused) => {
				player.paused = paused;
				if (paused) {
					clearInterval(positionUpdateInterval);
				} else {
					position.lastKnown = getPosition(player.playing);
					position.current = position.lastKnown;
					clearInterval(positionUpdateInterval);
					positionUpdateInterval = setInterval(positionUpdateIntervalFn, 1000);
				}
			});
			states.socket.on('volumeUpdate', (vol) => {
				player.volume = vol;
			});
			states.socket.on('channelUpdate', (channel) => {
				player.channel = channel;
			});
			states.socket.on('textChannelUpdate', (textChannel) => {
				player.textChannel = textChannel;
			});
			states.socket.on('timeoutUpdate', (timeout) => {
				player.timeout = timeout;
			});
			states.socket.on('pauseTimeoutUpdate', (pauseTimeout) => {
				player.pauseTimeout = pauseTimeout;
			});
			states.socket.on('playerDisconnect', () => {
				heroTintHex = '';
				player.queue = [];
				player.volume = 100;
				player.loop = 0;
				player.filters = { bassboost: false, nightcore: false };
				player.paused = false;
				player.playing = { track: {}, elapsed: 0, duration: 0, skip: {}, nothingPlaying: true };
				player.timeout = false;
				player.pauseTimeout = false;
				player.connected = false;
				player.channel = undefined;
				player.textChannel = undefined;
				position.current = 0;
				position.lastKnown = 0;
				clearInterval(positionUpdateInterval);
			});
			states.socket.on('stayFeatureUpdate', (st) => {
				if (settings.stay) settings.stay.enabled = st.enabled;
			});
			states.socket.on('autoLyricsFeatureUpdate', (st) => {
				if (settings.autolyrics) settings.autolyrics.enabled = st.enabled;
			});
			states.socket.on('autoPlayFeatureUpdate', (st) => {
				if (settings.autoplay) settings.autoplay.enabled = st.enabled;
			});
			states.socket.on('smartQueueFeatureUpdate', (st) => {
				if (settings.smartqueue) settings.smartqueue.enabled = st.enabled;
			});
			states.socket.on('sessionLogUpdate', (logs: SessionLogEntry[]) => {
				if (Array.isArray(logs)) player.sessionLogs = logs;
			});
			states.socket.on('gatewayHealthUpdate', (info: { unstable?: boolean }) => {
				if (info?.unstable) {
					healthWarning = 'Discord gateway connection is unstable';
				} else if (healthWarning?.includes('gateway')) {
					healthWarning = null;
				}
			});
			states.socket.on('mediaHealthUpdate', (info: { unstable?: boolean }) => {
				if (info?.unstable) {
					healthWarning = 'Audio connection is experiencing instability';
				} else if (healthWarning?.includes('Audio')) {
					healthWarning = null;
				}
			});
			states.socket.on('instancesUpdate', (updated: WebGuildInstance[]) => {
				if (!Array.isArray(updated)) return;
				instances = updated;
				if (
					selectedInstanceId &&
					updated.length > 0 &&
					!updated.some((inst) => inst.instanceId === selectedInstanceId)
				) {
					const fallback = updated.find((inst) => !inst.idle) ?? updated[0];
					infoToast(
						'Switched to another Quaver instance because the previous one disconnected.'
					);
					void switchInstance(fallback.instanceId);
				}
			});
		}
	}

	$effect(() => {
		const interval = setInterval(() => {
			date.setTime(Date.now());
			if (!inactive && !position.dragging && lyricsExistsForTrack && lyrics.autoScrollEnabled) {
				const idx = activeLyricIndex;
				if (idx >= 0 && lyrics.lastScrolledElementId !== `lyricline-${idx}`) {
					const containers = [
						{ containerId: 'stage-lyrics-scroll', prefix: 'lyricline-' },
						{ containerId: 'dock-lyrics-scroll', prefix: 'dock-lyricline-' }
					];
					let scrolled = false;
					for (const target of containers) {
						const container = document.getElementById(target.containerId);
						const el = document.getElementById(`${target.prefix}${idx}`);
						if (container && el) {
							scrollChildIntoView(container, el);
							scrolled = true;
						}
					}
					if (scrolled) {
						lyrics.lastScrolledElementId = `lyricline-${idx}`;
					}
				}
			}
		}, 150);

		return () => {
			clearInterval(interval);
		};
	});

	$effect(() => {
		if (page.data.guildId !== guild?.id && !loading) {
			loadData();
		}
	});

	onMount(() => {
		let hasLoadedOnce = false;

		const handleDisconnect = () => {
			states.connected = false;
			errorToast('Connection lost, attempting to reconnect...');
		};

		const handleConnect = async () => {
			if (hasLoadedOnce && !states.connected) {
				states.connected = true;
				successToast("You're back online!");
				await loadData();
			} else {
				states.connected = true;
			}
		};

		const handleKeydown = (event: KeyboardEvent) => {
			const activeEl = document.activeElement;
			const isTyping =
				activeEl instanceof HTMLInputElement ||
				activeEl instanceof HTMLTextAreaElement ||
				(activeEl as HTMLElement | null)?.isContentEditable;

			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'q' && !addTrackLoading) {
				if (gsOpen) return;
				const addTrackInput = document.getElementById('addtrack') as HTMLInputElement | null;
				if (addTrackInput) {
					addTrackInput.focus();
					event.preventDefault();
				}
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
				if (gsOpen) return;
				activeStageTab = 'queue';
				setTimeout(() => {
					const searchQueueInput = document.getElementById('searchqueue') as HTMLInputElement | null;
					searchQueueInput?.focus();
				}, 0);
				event.preventDefault();
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
				gsOpen = !gsOpen;
				event.preventDefault();
			} else if (
				event.code === 'Space' &&
				!isTyping &&
				!(activeEl instanceof HTMLButtonElement) &&
				!gsOpen
			) {
				if (!inactive && !isAd) {
					event.preventDefault();
					pausePlayPlayer();
				}
			}
		};

		document.addEventListener('keydown', handleKeydown);
		states.socket.on('disconnect', handleDisconnect);
		states.socket.on('connect', handleConnect);

		(async () => {
			if (!states.socket.connected) {
				return goto(`/?guild_id=${data.guildId}`);
			}
			await loadData();
			states.connected = true;
			hasLoadedOnce = true;
		})();

		return () => {
			clearInterval(positionUpdateInterval);
			detachSocketListeners();
			states.socket.off('disconnect', handleDisconnect);
			states.socket.off('connect', handleConnect);
			document.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

<svelte:head>
	<title>{guild.name ?? 'Loading...'} | Quaver</title>
</svelte:head>

{#snippet topLeftGuildTrigger()}
	<button
		type="button"
		id="guildicon"
		onclick={() => (gsOpen = true)}
		class="lg:hidden flex items-center gap-2 rounded-full border border-subtle bg-elevated hover:bg-highlight ps-1 pe-3 py-1 text-xs font-semibold text-ink transition-colors cursor-pointer max-w-44"
	>
		<span class="h-7 w-7 rounded-full overflow-hidden bg-highlight flex items-center justify-center shrink-0">
			{#if !loading && guild.icon}
				{#key guild.icon}
					<img
						src=""
						use:lazy={getGuildIconURL(guild)}
						alt={guild.name}
						class="h-full w-full object-cover opacity-0 transition-opacity"
					/>
				{/key}
			{:else if !loading}
				<span class="text-[10px] font-bold text-ink-secondary">{getInitials(guild.name || 'S')}</span>
			{/if}
		</span>
		<span class="truncate">{guild.name ?? 'Servers'}</span>
		<ChevronDownOutline class="w-3.5 h-3.5 text-ink-muted shrink-0" />
	</button>
{/snippet}

{#snippet topTrackSearch()}
	<div class="w-full max-md:hidden">
		<TrackSearchBar
			guildId={guild.id ?? ''}
			bind:value={addTrackValue}
			loading={addTrackLoading}
			searchSupported={hasSearchCapability}
			inputId="addtrack"
			onAddQuery={addTrackQuery}
		/>
	</div>
{/snippet}

{#snippet lyricsViewContent(compact = false)}
	{@const prefix = compact ? 'dock-lyricline-' : 'lyricline-'}
	<div
		id={compact ? 'dock-lyrics-scroll' : 'stage-lyrics-scroll'}
		style={!inactive && lyrics.color.bg ? lyrics.color.bg : ''}
		class="relative flex-1 overflow-y-auto transition-colors duration-700 {inactive || !lyrics.color.bg
			? 'bg-base'
			: ''}"
	>
		{#if lyricsExistsForTrack && lyricsUnsynced !== 'full'}
			<div class="sticky top-3 z-20 flex justify-end px-4 pointer-events-none">
				<button
					type="button"
					onclick={toggleAutoScroll}
					class="pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold backdrop-blur-md border transition-all cursor-pointer {lyrics.autoScrollEnabled
						? 'bg-black/45 text-white border-white/25'
						: 'bg-black/25 text-white/75 border-white/15 hover:bg-black/40'}"
				>
					<span
						class="h-1.5 w-1.5 rounded-full {lyrics.autoScrollEnabled
							? 'bg-live'
							: 'bg-white/40'}"
					></span>
					<span>Auto-scroll</span>
				</button>
			</div>
		{/if}

		<div
			style={!inactive && lyrics.color.text ? lyrics.color.text : ''}
			class="transition-colors duration-700 flex flex-col {compact
				? 'gap-4 p-5 text-lg sm:text-xl'
				: 'gap-6 p-6 sm:p-10 text-2xl sm:text-3xl lg:text-4xl max-w-4xl mx-auto'} font-display font-bold leading-snug {inactive ||
			!lyrics.color.text
				? 'text-ink'
				: ''} {loading ||
			inactive ||
			isAd ||
			lyrics.noHits ||
			player.playing.track?.info.isStream ||
			lyrics.loading
				? 'min-h-full items-center justify-center text-center'
				: ''}"
		>
			{#if loading}
				<span class="animate-pulse text-ink-secondary text-xl">Loading session...</span>
			{:else if inactive}
				<div class="flex flex-col items-center gap-2 max-w-xs">
					<span class="text-xl sm:text-2xl font-bold text-ink">No track playing</span>
					<span class="text-sm font-normal text-ink-secondary font-sans">
						Synced lyrics will appear here once music starts playing.
					</span>
				</div>
			{:else if isAd}
				<div class="flex flex-col items-center gap-2">
					<span>Ad Break</span>
					<span class="text-base font-normal opacity-80 font-sans">
						Lyrics will return shortly...
					</span>
				</div>
			{:else if player.playing.track?.info.isStream}
				<div class="flex flex-col items-center gap-2">
					<span class="text-xl sm:text-2xl">Live Stream</span>
					<span class="text-sm font-normal opacity-75 font-sans">
						Lyrics are not available for live streams.
					</span>
				</div>
			{:else if lyrics.noHits}
				<div class="flex flex-col items-center gap-2">
					<span class="text-xl sm:text-2xl">No lyrics found</span>
					<span class="text-sm font-normal opacity-75 font-sans">
						We couldn't find lyrics for this track on LRCLIB.
					</span>
				</div>
			{:else if lyrics.loading}
				<span class="animate-pulse text-xl">Finding lyrics...</span>
			{:else if lyricsExistsForTrack}
				{#if lyricsUnsynced === 'full'}
					<span class="text-xs font-sans font-medium opacity-60">
						These lyrics aren't time-synced yet.
					</span>
				{:else if lyricsUnsynced === 'partial'}
					<span class="text-xs font-sans font-medium opacity-60">
						Some lines aren't synced — auto-scroll may be approximate.
					</span>
				{/if}

				{#each lyrics.text as line, i (i)}
					{#if line.text.trim().length > 0}
						<button
							type="button"
							id="{prefix}{i}"
							onclick={() => (lyricsUnsynced === 'full' ? undefined : seekTo(line.time))}
							class="text-start transition-all duration-200 origin-left {lyricLineOpacity(i)} {lyricsUnsynced ===
								'full' ||
							!hasTrackPermissions ||
							inactive ||
							player.playing.duration === 0 ||
							player.playing.track?.info.isStream
								? 'cursor-default'
								: 'cursor-pointer hover:opacity-100'}"
						>
							{line.text}
						</button>
					{:else}
						<div class="h-2"></div>
					{/if}
				{/each}

				<span class="pt-4 text-xs font-sans font-medium opacity-55">
					Lyrics provided by
					<a
						href="https://lrclib.net"
						target="_blank"
						rel="noopener noreferrer"
						class="underline hover:opacity-100"
					>
						LRCLIB
					</a>
				</span>
			{/if}
		</div>
	</div>
{/snippet}

{#snippet volumeControl(mobile = false)}
	<div class="flex items-center gap-1.5 {mobile ? 'w-full' : ''}">
		<button
			id={mobile ? 'mute-mobile' : 'mute'}
			type="button"
			aria-label={(currentVolume !== -1 ? currentVolume : volume) === 0 ? 'Unmute' : 'Mute'}
			onclick={mute}
			disabled={!inVoiceChannel}
			class="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:text-ink transition-colors {inVoiceChannel
				? 'cursor-pointer'
				: 'opacity-40 cursor-not-allowed'}"
		>
			{#if (currentVolume !== -1 ? currentVolume : volume) >= 50}
				<VolumeUpOutline class="w-4.5 h-4.5" />
			{:else if (currentVolume !== -1 ? currentVolume : volume) > 0}
				<VolumeDownOutline class="w-4.5 h-4.5" />
			{:else}
				<VolumeMuteOutline class="w-4.5 h-4.5" />
			{/if}
		</button>
		<div class={mobile ? 'flex-1' : 'w-24'}>
			<RangeSlider
				class="w-full text-[10px] slider"
				range="min"
				float
				formatter={volumeFormatter}
				min={0}
				max={100}
				value={currentVolume !== -1 ? currentVolume : volume}
				disabled={!inVoiceChannel}
				on:start={volumeDragStarted}
				on:change={volumeDragChanged}
				on:stop={volumeDragStopped}
			/>
		</div>
	</div>
{/snippet}

<SvelteToast options={toastOptions} />

<GuildSelector bind:open={gsOpen} {guilds} currentGuildId={guild.id} />

<!-- Hidden CORS artwork loader so ambient tint & lyrics colors stay synced on every screen size -->
{#if !loading && !inactiveLessTimeouts && player.playing.track?.info.artworkUrl}
	{#key player.playing.track.info.artworkUrl}
		<img
			crossorigin="anonymous"
			src={player.playing.track.info.artworkUrl}
			alt=""
			aria-hidden="true"
			class="hidden"
			onload={artworkImgLoaded}
		/>
	{/key}
{/if}

<div class="h-dvh w-full flex flex-col bg-canvas overflow-hidden">
	<!-- Top Spotify-style Global Bar -->
	<Navbar {user} leftSnippet={topLeftGuildTrigger} centerSnippet={topTrackSearch} />

	<!-- Mobile Track Search Strip -->
	<div class="md:hidden px-2.5 pb-2 shrink-0">
		<TrackSearchBar
			guildId={guild.id ?? ''}
			bind:value={addTrackValue}
			loading={addTrackLoading}
			searchSupported={hasSearchCapability}
			inputId="addtrack-mobile"
			onAddQuery={addTrackQuery}
		/>
	</div>

	<VersionBanner class="px-2 pb-2 shrink-0" />

	<!-- Middle 3-Pane Workspace -->
	<div class="flex-1 min-h-0 flex gap-2 px-2 pb-2 overflow-hidden">
		<!-- Left Pane: Collapsible Server Library -->
		<ServerSidebar
			{guilds}
			currentGuildId={guild.id ?? ''}
			bind:collapsed={sidebarCollapsed}
			onOpenSwitcher={() => (gsOpen = true)}
		/>

		<!-- Center Pane: Main Stage (Queue / Lyrics / Activity) -->
		<main class="relative flex-1 min-w-0 surface-panel overflow-hidden flex flex-col">
			<!-- Dynamic Ambient Backdrop Tint -->
			<div
				aria-hidden="true"
				class="pointer-events-none absolute inset-x-0 top-0 h-64 transition-all duration-700"
				style="background: linear-gradient(180deg, {!inactive && heroTintHex
					? `${heroTintHex}38`
					: 'var(--brand-glow)'} 0%, transparent 100%);"
			></div>

			<!-- Stage Header -->
			<div class="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-subtle shrink-0">
				<div class="flex items-center gap-3 min-w-0">
					<button
						type="button"
						onclick={() => (gsOpen = true)}
						title="Switch server (Ctrl+K)"
						class="hidden lg:flex h-11 w-11 shrink-0 rounded-xl overflow-hidden bg-elevated border border-subtle items-center justify-center hover:ring-2 hover:ring-brand/50 transition-all cursor-pointer"
					>
						{#if !loading && guild.icon}
							{#key guild.icon}
								<img
									src=""
									use:lazy={getGuildIconURL(guild)}
									alt={guild.name}
									class="h-full w-full object-cover opacity-0 transition-opacity"
								/>
							{/key}
						{:else if !loading}
							<span class="font-display text-sm font-bold text-ink-secondary">
								{getInitials(guild.name || 'S')}
							</span>
						{/if}
					</button>

					<div class="min-w-0">
						<div class="flex items-center gap-2 flex-wrap">
							<h1 class="font-display text-lg sm:text-xl font-extrabold tracking-tight text-ink truncate">
								{guild.name ?? 'Loading...'}
							</h1>

							{#if hasMultipleInstances && selectedInstance}
								<button
									id="instance-switcher"
									type="button"
									disabled={switchingInstance}
									class="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-elevated/90 hover:bg-highlight px-2.5 py-1 text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-60 max-w-52 shrink-0"
								>
									<span
										class="h-2 w-2 rounded-full shrink-0 {!selectedInstance.idle
											? 'bg-live'
											: selectedInstance.channelName
												? 'bg-amber-400'
												: 'bg-ink-muted'}"
									></span>
									<span class="truncate">
										{getInstanceLabel(selectedInstance)}
										{#if selectedInstance.channelName}
											<span class="opacity-70 font-normal"> · #{selectedInstance.channelName}</span>
										{/if}
									</span>
									<ChevronDownOutline class="w-3 h-3 text-ink-muted shrink-0" />
								</button>
							{/if}
						</div>

						<div class="mt-0.5 flex items-center gap-2 text-xs text-ink-secondary">
							{#if inVoiceChannel}
								<span class="inline-flex items-center gap-1.5">
									<span class="h-1.5 w-1.5 rounded-full bg-live"></span>
									<span class="truncate">Voice: <strong class="text-ink font-medium">{player.channel}</strong></span>
								</span>
							{:else if !loading}
								<span class="inline-flex items-center gap-1.5 text-ink-muted">
									<span class="h-1.5 w-1.5 rounded-full bg-ink-muted"></span>
									<span>Not connected to voice</span>
								</span>
							{/if}

							{#if healthWarning}
								<span class="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-500 dark:text-amber-300 px-2 py-0.5 text-[11px] font-medium">
									{healthWarning}
								</span>
							{/if}
						</div>
					</div>
				</div>

				<!-- Segmented View Tabs -->
				<div class="inline-flex items-center rounded-full bg-canvas/80 border border-subtle p-1 shrink-0">
					<button
						type="button"
						onclick={() => (activeStageTab = 'queue')}
						class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer {activeStageTab ===
						'queue'
							? 'bg-elevated text-ink shadow-sm'
							: 'text-ink-secondary hover:text-ink'}"
					>
						Queue{#if (player.queue?.length ?? 0) > 0}
							<span class="ms-1 text-ink-muted tabular-nums">{player.queue.length}</span>
						{/if}
					</button>
					<button
						type="button"
						onclick={() => (activeStageTab = 'lyrics')}
						class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer {activeStageTab ===
						'lyrics'
							? 'bg-elevated text-ink shadow-sm'
							: 'text-ink-secondary hover:text-ink'}"
					>
						Lyrics
					</button>
					<button
						type="button"
						onclick={() => (activeStageTab = 'activity')}
						class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer {activeStageTab ===
						'activity'
							? 'bg-elevated text-ink shadow-sm'
							: 'text-ink-secondary hover:text-ink'}"
					>
						Activity
					</button>
				</div>
			</div>

			<!-- Tab Content -->
			{#if activeStageTab === 'queue'}
				<div class="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
					<!-- Featured Now Playing Hero Banner -->
					{#if !loading && !inactiveLessTimeouts && !player.pauseTimeout}
						<div class="px-4 sm:px-6 pt-4 pb-2 shrink-0">
							<div class="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-subtle bg-elevated/70 backdrop-blur-sm p-3.5 sm:p-4">
								<div class="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-xl overflow-hidden bg-highlight shadow-lg flex items-center justify-center">
									{#if player.playing.track?.info.artworkUrl}
										{#key player.playing.track.info.artworkUrl}
											<img
												crossorigin="anonymous"
												src=""
												use:lazy={player.playing.track.info.artworkUrl}
												alt={player.playing.track.info.title}
												class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
											/>
										{/key}
									{:else}
										<AudioLines size={28} class="text-brand" />
									{/if}
								</div>

								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-brand">
										<AudioLines size={12} class="text-brand" />
										<span>{isAd ? 'Ad Break' : player.paused ? 'Paused' : 'Now Playing'}</span>
										{#if player.filters?.bassboost}
											<span class="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] text-brand normal-case tracking-normal">
												Bass Boost
											</span>
										{/if}
										{#if player.filters?.nightcore}
											<span class="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] text-brand normal-case tracking-normal">
												Nightcore
											</span>
										{/if}
									</div>

									<h2 class="mt-1 font-display text-lg sm:text-2xl font-extrabold tracking-tight text-ink truncate">
										{isAd ? 'Ad Break' : player.playing.track?.info.title}
									</h2>
									<p class="text-sm text-ink-secondary truncate">
										{isAd ? 'Playback will resume shortly...' : player.playing.track?.info.author}
										{#if !isAd && player.playing.track?.pluginInfo?.albumName}
											<span class="text-ink-muted"> · {player.playing.track.pluginInfo.albumName}</span>
										{/if}
									</p>

									<div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
										{#if currentTrackRequesterLabel}
											<span>
												Requested by <strong class="text-ink-secondary font-medium">{currentTrackRequesterLabel}</strong>
											</span>
										{/if}
										{#if activeLyricPreview}
											<button
												type="button"
												onclick={() => (activeStageTab = 'lyrics')}
												class="inline-flex items-center gap-1.5 rounded-full bg-base/80 hover:bg-highlight border border-subtle px-2.5 py-0.5 text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer max-w-full"
											>
												<ListMusicOutline class="w-3.5 h-3.5 text-brand shrink-0" />
												<span class="truncate italic">"{activeLyricPreview}"</span>
											</button>
										{/if}
									</div>
								</div>
							</div>
						</div>
					{/if}

					<!-- Queue Toolbar -->
					<div class="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
						<div class="relative flex-1 min-w-[200px] max-w-sm group">
							<div class="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
								<svg class="w-4 h-4 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<circle cx="11" cy="11" r="7" />
									<path stroke-linecap="round" d="M20 20l-3.5-3.5" />
								</svg>
							</div>
							<input
								id="searchqueue"
								bind:value={queueSearchValue}
								type="text"
								placeholder="Filter queue..."
								class="w-full rounded-xl bg-elevated border border-subtle focus:border-brand text-xs sm:text-sm text-ink placeholder:text-ink-muted py-2 ps-9 pe-16 outline-none transition-colors"
							/>
							<div class="absolute inset-y-0 end-0 flex items-center pe-2 gap-1">
								{#if queueSearchValue}
									<button
										type="button"
										onclick={() => (queueSearchValue = '')}
										aria-label="Clear queue filter"
										class="p-1 text-ink-muted hover:text-ink cursor-pointer"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
										</svg>
									</button>
								{:else}
									<span class="pointer-events-none opacity-75 group-focus-within:opacity-0 transition-opacity flex items-center gap-0.5">
										<kbd class="kbd-pill">Ctrl</kbd>
										<kbd class="kbd-pill">F</kbd>
									</span>
								{/if}
							</div>
						</div>

						<div class="flex items-center gap-2">
							{#if (player.queue?.length ?? 0) > 0}
								<span class="hidden sm:inline text-xs text-ink-muted tabular-nums">
									{player.queue.length} up next
									{#if totalQueueDurationMs > 0}
										· {msToTimeString(msToTime(totalQueueDurationMs), true)}
									{/if}
								</span>
							{/if}

							<button
								id="filter"
								type="button"
								class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer {queueSearchFilterIds.length >
								0
									? 'border-brand bg-brand-soft text-brand'
									: 'border-subtle bg-elevated hover:bg-highlight text-ink-secondary hover:text-ink'}"
							>
								<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path stroke-linecap="round" stroke-linejoin="round" d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
								</svg>
								<span>Requester{queueSearchFilterIds.length > 0 ? ` (${queueSearchFilterIds.length})` : ''}</span>
							</button>

							{#if hasClearCapability && (player.queue?.length ?? 0) > 0 && (canClearAllQueue || hasOwnQueuedTracks)}
								<button
									id="clear-queue-trigger"
									type="button"
									class="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-elevated hover:bg-highlight px-3 py-2 text-xs font-semibold text-ink-secondary hover:text-rose-500 dark:hover:text-rose-400 transition-colors cursor-pointer"
								>
									<span>Clear</span>
								</button>
							{/if}
						</div>
					</div>

					<!-- Tracklist Table Header -->
					{#if !player.playing?.nothingPlaying}
						<div class="hidden sm:grid grid-cols-[32px_minmax(0,1fr)_56px_36px] xl:grid-cols-[32px_minmax(0,1fr)_168px_56px_36px] items-center gap-3 px-6 sm:px-9 pb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-subtle shrink-0">
							<span class="text-center">#</span>
							<span>Title</span>
							<span class="hidden xl:block">Requested by</span>
							<span class="text-end">Time</span>
							<span></span>
						</div>
					{/if}

					<!-- Scrollable Queue List -->
					<div class="flex-1 overflow-y-auto px-3 sm:px-6 py-2 space-y-0.5">
						{#if !player.playing?.nothingPlaying}
							<TrackCard
								track={player.playing.track}
								position={0}
								totalQueued={player.queue?.length ?? 0}
								guildId={guild.id}
								userId={user.id}
								{hasManageServerPermissions}
								canReorder={canReorderQueue}
								canSkipTo={canSkipToTrack}
								instanceId={selectedInstanceId}
								botUserIds={instanceBotIds}
							/>

							{#if queue.length > 0}
								<div class="pt-3 pb-1 px-2.5 flex items-center justify-between">
									<span class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
										Up Next
									</span>
									{#if player.shuffle || settings?.smartqueue?.enabled}
										<span class="text-[11px] text-ink-muted">
											Reordering paused while {player.shuffle ? 'Shuffle' : 'Smart Queue'} is active
										</span>
									{/if}
								</div>

								{#each queue as track, i (`${track.id ?? track.info.uri}-${i}`)}
									<TrackCard
										{track}
										position={i + 1}
										totalQueued={player.queue?.length ?? 0}
										guildId={guild.id}
										userId={user.id}
										{hasManageServerPermissions}
										canReorder={canReorderQueue}
										canSkipTo={canSkipToTrack}
										instanceId={selectedInstanceId}
										botUserIds={instanceBotIds}
									/>
								{/each}
							{/if}
						{/if}

						{#if player.playing?.nothingPlaying || queue.length === 0}
							<div class="flex flex-col items-center justify-center text-center py-12 px-4">
								<div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated border border-subtle text-ink-muted">
									<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
										<path stroke-linecap="round" stroke-linejoin="round" d="M9 18V5l12-2v13" />
										<circle cx="6" cy="18" r="3" />
										<circle cx="18" cy="16" r="3" />
									</svg>
								</div>
								<span class="font-display text-lg font-bold text-ink">
									{player.playing?.nothingPlaying
										? "Nothing's playing right now"
										: queueSearchValue || queueSearchFilterIds.length > 0
											? 'No matching tracks'
											: 'Your queue is clear'}
								</span>
								<span class="mt-1 text-sm text-ink-secondary max-w-sm">
									{player.playing?.nothingPlaying
										? 'Search for a song or paste a playlist link in the bar above to start listening.'
										: queueSearchValue || queueSearchFilterIds.length > 0
											? 'Try adjusting your search query or requester filter.'
											: 'Add more songs above to keep the music going.'}
								</span>
							</div>
						{/if}
					</div>
				</div>
			{:else if activeStageTab === 'lyrics'}
				<div class="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
					{@render lyricsViewContent(false)}
				</div>
			{:else}
				<!-- Session Activity Feed -->
				<div class="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4">
					{#if sessionLogs.length === 0}
						<div class="flex h-full flex-col items-center justify-center text-center py-12">
							<span class="font-display text-lg font-bold text-ink">No session activity yet</span>
							<span class="mt-1 text-sm text-ink-secondary">
								Playback actions and queue updates will appear here in real time.
							</span>
						</div>
					{:else}
						<div class="max-w-3xl space-y-2">
							{#each sessionLogs as entry, idx (`${entry.timestamp}-${idx}`)}
								<div class="flex items-start justify-between gap-4 rounded-xl border border-subtle bg-elevated/60 px-4 py-3">
									<div class="min-w-0 flex-1">
										<div class="flex items-center gap-2 flex-wrap">
											<span class="text-sm font-semibold text-ink">
												{formatSessionAction(entry.action)}
											</span>
											{#if entry.userTag}
												<span class="rounded-full bg-highlight px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
													{entry.userTag}
												</span>
											{/if}
										</div>
										{#if entry.details}
											<p class="mt-1 text-xs text-ink-secondary break-words">
												{entry.details}
											</p>
										{/if}
									</div>
									<span class="text-[11px] text-ink-muted tabular-nums shrink-0 pt-0.5">
										{formatRelativeLogTime(entry.timestamp)}
									</span>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</main>

		<!-- Right Pane: Toggleable Spotify Now Playing / Lyrics Side Dock (XL+) -->
		{#if rightPanelOpen}
			<aside
				aria-label="Now playing view"
				class="hidden xl:flex flex-col w-80 2xl:w-[340px] surface-panel overflow-hidden shrink-0"
			>
				<div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-subtle shrink-0">
					<div class="inline-flex items-center rounded-full bg-canvas p-0.5 border border-subtle">
						<button
							type="button"
							onclick={() => (rightPanelMode = 'now-playing')}
							class="rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer {rightPanelMode ===
							'now-playing'
								? 'bg-elevated text-ink'
								: 'text-ink-secondary hover:text-ink'}"
						>
							Now Playing
						</button>
						<button
							type="button"
							onclick={() => (rightPanelMode = 'lyrics')}
							class="rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer {rightPanelMode ===
							'lyrics'
								? 'bg-elevated text-ink'
								: 'text-ink-secondary hover:text-ink'}"
						>
							Lyrics
						</button>
					</div>

					<button
						type="button"
						onclick={() => (rightPanelOpen = false)}
						aria-label="Close side panel"
						class="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-highlight transition-colors cursor-pointer"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
						</svg>
					</button>
				</div>

				{#if rightPanelMode === 'now-playing'}
					<div class="flex-1 overflow-y-auto p-4 space-y-5">
						<!-- Large Album Cover -->
						<div class="aspect-square w-full rounded-2xl overflow-hidden bg-elevated border border-subtle shadow-xl flex items-center justify-center relative">
							{#if !loading && !inactiveLessTimeouts && !player.pauseTimeout && player.playing.track?.info.artworkUrl}
								{#key player.playing.track.info.artworkUrl}
									<img
										crossorigin="anonymous"
										src=""
										use:lazy={player.playing.track.info.artworkUrl}
										alt={player.playing.track.info.title}
										class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
									/>
								{/key}
							{:else if !loading && !inactiveLessTimeouts && !player.pauseTimeout}
								<div
									class="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center"
									style="background: radial-gradient(circle at 50% 40%, var(--brand-soft) 0%, transparent 72%);"
								>
									<AudioLines size={44} class="text-brand" />
									<span class="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
										{isAd ? 'Ad Break' : player.paused ? 'Paused' : 'Now Playing'}
									</span>
								</div>
							{:else}
								<div class="flex flex-col items-center gap-2 text-ink-muted p-6 text-center">
									<Snooze class="w-10 h-10 fill-current opacity-60" />
									<span class="text-xs font-medium">
										{inVoiceChannel ? 'Session idle' : 'No active playback'}
									</span>
								</div>
							{/if}
						</div>

						<!-- Track Metadata -->
						{#if !loading && !inactiveLessTimeouts && !player.pauseTimeout}
							<div>
								<h3 class="font-display text-lg font-bold text-ink leading-tight truncate">
									{isAd ? 'Ad Break' : player.playing.track?.info.title}
								</h3>
								<p class="mt-0.5 text-sm text-ink-secondary truncate">
									{isAd ? 'Please wait...' : player.playing.track?.info.author}
								</p>
								{#if !isAd && currentTrackRequesterLabel}
									<p class="mt-2 text-xs text-ink-muted">
										Queued by <span class="text-ink-secondary font-medium">{currentTrackRequesterLabel}</span>
									</p>
								{/if}
							</div>
						{/if}

						<!-- Audio Filters Card -->
						<div class="rounded-2xl border border-subtle bg-elevated/70 p-3.5 space-y-3">
							<div class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
								Audio Filters
							</div>
							<div class="flex items-center justify-between gap-2">
								<span class="text-sm font-medium text-ink">Bass Boost</span>
								<Toggle
									checked={player.filters?.bassboost}
									spanClass="!toggle-span-override"
									onchange={bassboostToggle}
									disabled={inactive || isAd}
								/>
							</div>
							<div class="flex items-center justify-between gap-2">
								<span class="text-sm font-medium text-ink">Nightcore</span>
								<Toggle
									checked={player.filters?.nightcore}
									spanClass="!toggle-span-override"
									onchange={nightcoreToggle}
									disabled={inactive || isAd}
								/>
							</div>
						</div>

						<!-- Server Features Card -->
						{#if !loading && Object.keys(settings).length > 0}
							<div class="rounded-2xl border border-subtle bg-elevated/70 p-3.5 space-y-3">
								<div class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
									Server Settings
								</div>
								{#each Object.keys(settings).filter((key) => featureMap[key]) as key (key)}
									<div class="flex items-center justify-between gap-2">
										<span class="text-sm font-medium text-ink">{featureMap[key].name}</span>
										<Toggle
											checked={settings[key].enabled}
											data-feature={key}
											spanClass="!toggle-span-override"
											onchange={settingsToggle}
											disabled={(['autolyrics', 'autoplay', 'smartqueue'].includes(key) &&
												!hasManageServerPermissions) ||
												(key === 'stay' && inactive)}
										/>
									</div>
								{/each}
							</div>
						{/if}

						{#if inVoiceChannel && hasDisconnectCapability}
							<button
								type="button"
								onclick={disconnectSession}
								class="w-full flex items-center justify-center gap-2 rounded-xl border border-subtle bg-elevated hover:bg-rose-500/15 hover:border-rose-500/30 hover:text-rose-500 dark:hover:text-rose-400 py-2.5 text-xs font-semibold text-ink-secondary transition-colors cursor-pointer"
							>
								<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path stroke-linecap="round" stroke-linejoin="round" d="M18.36 6.64a9 9 0 11-12.73 0M12 2v10" />
								</svg>
								<span>Disconnect from voice</span>
							</button>
						{/if}
					</div>
				{:else}
					{@render lyricsViewContent(true)}
				{/if}
			</aside>
		{/if}
	</div>

	<!-- Bottom Persistent Spotify-style Player Dock -->
	<footer class="h-[88px] sm:h-[90px] w-full bg-canvas border-t border-subtle px-3 sm:px-5 flex items-center justify-between gap-2.5 sm:gap-3 shrink-0 z-30">
		<!-- Left: Active Track Summary -->
		<div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 sm:flex-none sm:w-auto md:w-[30%] max-w-[46%] sm:max-w-[42%] md:max-w-none">
			{#if !loading && !inactiveLessTimeouts && !player.pauseTimeout}
				<div class="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-xl overflow-hidden bg-elevated border border-subtle shadow-md flex items-center justify-center">
					{#if player.playing.track?.info.artworkUrl}
						{#key player.playing.track.info.artworkUrl}
							<img
								crossorigin="anonymous"
								src=""
								use:lazy={player.playing.track.info.artworkUrl}
								alt={player.playing.track.info.title}
								class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
							/>
						{/key}
					{:else}
						<AudioLines size={18} class="text-brand" />
					{/if}
				</div>
				<div class="min-w-0 flex flex-col">
					<span class="text-xs sm:text-sm font-semibold text-ink truncate">
						{isAd ? 'Ad Break' : player.playing.track?.info.title}
					</span>
					<span class="text-[11px] sm:text-xs text-ink-secondary truncate">
						{isAd ? 'Please wait...' : player.playing.track?.info.author}
					</span>
				</div>
			{:else}
				<div class="min-w-0 flex flex-col">
					{#if loading || Object.keys(settings).length === 0}
						<div class="h-3.5 w-28 rounded-full bg-highlight animate-pulse"></div>
						<div class="h-2.5 w-40 rounded-full bg-elevated animate-pulse mt-2"></div>
					{:else}
						<span class="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
							<span>{!settings?.stay?.enabled && hasTimeout ? 'Idle' : 'Sleeping'}</span>
							<Snooze class="w-3.5 h-3.5 fill-current text-ink-muted" />
						</span>
						<span class="text-xs text-ink-secondary truncate">
							{#if !settings?.stay?.enabled && hasTimeout}
								Leaving {leavingInMs > 1000 ? `in ${leavingIn}` : 'now'}
							{:else if !player.connected}
								Add a song to start playing
							{:else}
								24/7 Stay active
							{/if}
						</span>
					{/if}
				</div>
			{/if}
		</div>

		<!-- Center: Transport Controls + Scrubber -->
		<div class="flex flex-col items-center justify-center gap-1.5 flex-1 max-w-xl">
			<div class="flex items-center justify-center gap-1.5 sm:gap-4 text-ink-secondary">
				<button
					id="shuffle"
					type="button"
					aria-label="Toggle shuffle"
					onclick={shuffle}
					disabled={inactive}
					class="hidden sm:flex relative h-8 w-8 items-center justify-center rounded-full transition-colors {inactive
						? 'opacity-35 cursor-not-allowed'
						: 'cursor-pointer hover:text-ink'} {player.shuffle ? 'text-brand' : ''}"
				>
					<ShuffleOutline class="w-4.5 h-4.5" />
					{#if player.shuffle}
						<span class="absolute -bottom-0.5 h-1 w-1 rounded-full bg-brand"></span>
					{/if}
				</button>

				<button
					id="rewind"
					type="button"
					aria-label="Restart or previous track"
					onclick={rewind}
					disabled={!hasTrackPermissions ||
						inactive ||
						isAd ||
						player.playing.duration === 0 ||
						player.playing.track?.info.isStream}
					class="flex h-8 w-8 items-center justify-center rounded-full transition-colors {!hasTrackPermissions ||
					inactive ||
					isAd ||
					player.playing.duration === 0 ||
					player.playing.track?.info.isStream
						? 'opacity-35 cursor-not-allowed'
						: 'cursor-pointer hover:text-ink'}"
				>
					<BackwardStepSolid class="w-5 h-5" />
				</button>

				<button
					id="pauseplay"
					type="button"
					aria-label={!player.paused && !hasTimeout ? 'Pause' : 'Play'}
					onclick={pausePlayPlayer}
					disabled={inactive || isAd}
					class="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-brand hover:bg-brand-hover text-brand-ink shadow-md transition-all {inactive ||
					isAd
						? 'opacity-40 cursor-not-allowed'
						: 'cursor-pointer hover:scale-105 active:scale-95'}"
				>
					{#if !player.paused && !hasTimeout}
						<svg class="w-4.5 h-4.5 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="currentColor">
							<rect x="6" y="5" width="4.5" height="14" rx="1.2" />
							<rect x="13.5" y="5" width="4.5" height="14" rx="1.2" />
						</svg>
					{:else}
						<svg class="w-4.5 h-4.5 sm:w-5 sm:h-5 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor">
							<path d="M8 5.14v14l11-7-11-7z" />
						</svg>
					{/if}
				</button>

				<button
					id="skip"
					type="button"
					aria-label="Skip track"
					onclick={skip}
					disabled={inactive || hasVoteSkipped || isAd}
					class="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors {inactive ||
					isAd
						? 'opacity-35 cursor-not-allowed'
						: hasVoteSkipped
							? 'text-brand cursor-not-allowed'
							: 'cursor-pointer hover:text-ink'}"
				>
					<ForwardStepSolid class="w-5 h-5" />
					{#if skipVoteCount > 0 && skipVoteRequired > 0}
						<span class="absolute -top-1 -right-2 rounded-full bg-brand px-1.5 text-[9px] font-bold text-brand-ink tabular-nums">
							{skipVoteCount}/{skipVoteRequired}
						</span>
					{/if}
				</button>

				<button
					id="loop"
					type="button"
					aria-label="Cycle loop mode"
					onclick={loop}
					disabled={inactive}
					class="hidden sm:flex relative h-8 w-8 items-center justify-center rounded-full transition-colors {inactive
						? 'opacity-35 cursor-not-allowed'
						: 'cursor-pointer hover:text-ink'} {player.loop > 0 ? 'text-brand' : ''}"
				>
					{#if player.loop === 2}
						<ArrowsRepeatCountOutline class="w-4.5 h-4.5" />
					{:else}
						<ArrowsRepeatOutline class="w-4.5 h-4.5" />
					{/if}
					{#if player.loop > 0}
						<span class="absolute -bottom-0.5 h-1 w-1 rounded-full bg-brand"></span>
					{/if}
				</button>

				<button
					id="settings-mobile"
					type="button"
					aria-label="Audio settings"
					aria-expanded={settingsPopoverOpen}
					onclick={() => (settingsPopoverOpen = !settingsPopoverOpen)}
					class="md:hidden flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer {settingsPopoverOpen
						? 'text-brand bg-brand-soft'
						: 'text-ink-secondary hover:text-ink'}"
				>
					<AdjustmentsVerticalOutline class="w-4.5 h-4.5" />
				</button>
			</div>

			<!-- Scrubber Row -->
			<div class="w-full flex items-center gap-1.5 sm:gap-2 text-[11px] font-medium text-ink-muted tabular-nums">
				<span class="w-9 sm:w-10 text-end shrink-0">
					{#if player.playing?.track?.info.isStream}
						<span class="rounded bg-rose-500/20 text-rose-500 dark:text-rose-400 px-1.5 py-0.5 text-[10px] font-bold">
							LIVE
						</span>
					{:else}
						{msToTimeString(msToTime(player.playing.nothingPlaying ? 0 : position.current), true)}
					{/if}
				</span>
				<div class="flex-1">
					<RangeSlider
						class="w-full text-xs slider"
						range="min"
						float
						formatter={positionFormatter}
						min={0}
						max={player.playing.nothingPlaying || player.playing.track?.info.isStream
							? 100
							: player.playing.duration}
						value={player.playing.nothingPlaying
							? 0
							: player.playing.track?.info.isStream
								? 100
								: position.current}
						disabled={!hasTrackPermissions ||
							player.playing.duration === 0 ||
							inactive ||
							isAd ||
							player.playing.track?.info.isStream}
						on:start={positionDragStarted}
						on:change={positionDragChanged}
						on:stop={positionDragStopped}
					/>
				</div>
				<span class="w-9 sm:w-10 text-start shrink-0">
					{#if player.playing?.track?.info?.isStream}
						-:--
					{:else}
						{msToTimeString(
							msToTime(!player.playing?.nothingPlaying ? player.playing.duration : 0),
							true
						)}
					{/if}
				</span>
			</div>
		</div>

		<!-- Right: Lyrics, Dock Toggle, Settings, Volume (Desktop MD+) -->
		<div class="hidden md:flex items-center justify-end gap-1.5 w-[30%] text-ink-secondary">
			<button
				id="dock-lyrics-btn"
				type="button"
				aria-label="Toggle lyrics view"
				onclick={() => (activeStageTab = activeStageTab === 'lyrics' ? 'queue' : 'lyrics')}
				class="relative flex h-8 w-8 items-center justify-center rounded-full hover:text-ink transition-colors cursor-pointer {activeStageTab ===
				'lyrics'
					? 'text-brand'
					: ''}"
			>
				<ListMusicOutline class="w-4.5 h-4.5" />
				{#if activeStageTab === 'lyrics'}
					<span class="absolute -bottom-0.5 h-1 w-1 rounded-full bg-brand"></span>
				{/if}
			</button>

			<button
				id="toggle-right-panel"
				type="button"
				aria-label="Toggle Now Playing side panel"
				onclick={() => (rightPanelOpen = !rightPanelOpen)}
				class="hidden xl:flex relative h-8 w-8 items-center justify-center rounded-full hover:text-ink transition-colors cursor-pointer {rightPanelOpen
					? 'text-brand'
					: ''}"
			>
				<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<rect x="3" y="4" width="18" height="16" rx="2" />
					<path d="M15 4v16" />
				</svg>
				{#if rightPanelOpen}
					<span class="absolute -bottom-0.5 h-1 w-1 rounded-full bg-brand"></span>
				{/if}
			</button>

			<button
				id="settings"
				type="button"
				aria-label="Audio filters and server settings"
				aria-expanded={settingsPopoverOpen}
				onclick={() => (settingsPopoverOpen = !settingsPopoverOpen)}
				class="flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer {settingsPopoverOpen
					? 'text-brand bg-brand-soft'
					: 'hover:text-ink'}"
			>
				<AdjustmentsVerticalOutline class="w-4.5 h-4.5" />
			</button>

			{@render volumeControl(false)}
		</div>
	</footer>
</div>

<!-- Multi-Instance Switcher Dropdown -->
{#if hasMultipleInstances}
	<Dropdown
		bind:isOpen={instanceDropdownOpen}
		simple
		offset={10}
		triggeredBy="#instance-switcher"
		class="!dropdown-override min-w-64 max-w-80"
	>
		<DropdownHeader class="py-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
			Instances ({instances.length})
		</DropdownHeader>
		<DropdownGroup class="!dropdown-group-override">
			{#each instances as inst (inst.instanceId)}
				<DropdownItem
					onclick={() => switchInstance(inst.instanceId)}
					class="!dropdown-item-override flex flex-row items-center gap-2.5 py-2"
				>
					<span
						class="w-2.5 h-2.5 rounded-full shrink-0 {!inst.idle
							? 'bg-live'
							: inst.channelName
								? 'bg-amber-400'
								: 'bg-ink-muted'}"
					></span>
					<div class="flex flex-col min-w-0 flex-1 text-start">
						<div class="flex flex-row items-center gap-1.5">
							<span class="font-semibold text-sm truncate text-ink">
								{getInstanceLabel(inst)}
							</span>
							{#if inst.role === 'main'}
								<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-highlight text-ink-secondary shrink-0">
									Main
								</span>
							{/if}
						</div>
						<span class="text-xs text-ink-secondary truncate">
							{#if !inst.idle && inst.track}
								{inst.channelName ? `#${inst.channelName} · ` : ''}{inst.track}
							{:else if inst.channelName}
								#{inst.channelName} · Idle
							{:else}
								Idle
							{/if}
						</span>
					</div>
					{#if inst.instanceId === selectedInstanceId}
						<CheckOutline class="w-4 h-4 shrink-0 text-brand" />
					{/if}
				</DropdownItem>
			{/each}
		</DropdownGroup>
	</Dropdown>
{/if}

<!-- Clear Queue Dropdown -->
{#if hasClearCapability}
	<Dropdown simple offset={8} triggeredBy="#clear-queue-trigger" class="!dropdown-override min-w-48">
		<DropdownHeader class="py-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
			Clear Queue
		</DropdownHeader>
		<DropdownGroup class="!dropdown-group-override">
			{#if hasOwnQueuedTracks}
				<DropdownItem
					onclick={() => clearQueueAction('mine')}
					class="!dropdown-item-override text-xs font-medium py-2"
				>
					Clear my tracks
				</DropdownItem>
			{/if}
			{#if canClearAllQueue}
				<DropdownItem
					onclick={() => clearQueueAction('all')}
					class="!dropdown-item-override text-xs font-semibold py-2 !text-rose-500 dark:!text-rose-400"
				>
					Clear entire queue
				</DropdownItem>
			{/if}
		</DropdownGroup>
	</Dropdown>
{/if}

<!-- Requester Filter Dropdown -->
<Dropdown simple offset={8} triggeredBy="#filter" class="!dropdown-override min-w-56">
	<DropdownHeader class="py-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
		Filter by requester
	</DropdownHeader>
	<DropdownGroup class="!dropdown-group-override">
		{#each uniqueRequesterTracks.toSorted(
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(a: any, b: any) => (a.requesterTag ?? '').localeCompare(b.requesterTag ?? '')
		) as track (track.requesterId)}
			<DropdownItem class="!dropdown-item-override flex flex-row items-center gap-2 py-2">
				<Checkbox
					checked={queueSearchFilterIds.includes(track.requesterId)}
					value={track.requesterId}
					class="!checkbox-override focus:ring-0"
					onchange={queueSearchFilterUpdated}
				/>
				<span class="font-medium text-sm text-ink truncate">
					{track.requesterTag ?? 'Unknown'}
				</span>
			</DropdownItem>
		{/each}
		{#if uniqueRequesterTracks.length === 0}
			<DropdownItem class="!dropdown-item-override text-xs text-ink-muted pointer-events-none">
				The queue is empty.
			</DropdownItem>
		{/if}
	</DropdownGroup>
</Dropdown>

<!-- Filters & Server Settings Sheet (Desktop & Mobile) -->
{#if settingsPopoverOpen}
	<div
		role="button"
		tabindex="-1"
		aria-label="Close audio settings"
		class="fixed inset-0 z-40 bg-black/35 md:bg-transparent"
		onclick={() => (settingsPopoverOpen = false)}
		onkeydown={(e) => e.key === 'Escape' && (settingsPopoverOpen = false)}
	></div>
	<div
		id="audio-settings-sheet"
		role="dialog"
		aria-label="Audio filters and server settings"
		class="fixed bottom-[98px] right-3 sm:right-5 z-50 w-[min(320px,calc(100vw-1.5rem))] max-h-[70dvh] overflow-y-auto rounded-2xl border border-subtle bg-overlay p-4 shadow-2xl space-y-4"
	>
		<div class="flex items-center justify-between">
			<span class="font-display text-sm font-bold text-ink">Playback &amp; Settings</span>
			<button
				type="button"
				onclick={() => (settingsPopoverOpen = false)}
				aria-label="Close settings"
				class="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-highlight transition-colors cursor-pointer"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
				</svg>
			</button>
		</div>

		<!-- Mobile Shuffle & Loop Quick Pills -->
		<div class="sm:hidden grid grid-cols-2 gap-2">
			<button
				type="button"
				onclick={shuffle}
				disabled={inactive}
				class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors {inactive
					? 'opacity-40 cursor-not-allowed border-subtle bg-elevated text-ink-muted'
					: player.shuffle
						? 'border-brand bg-brand-soft text-brand cursor-pointer'
						: 'border-subtle bg-elevated text-ink cursor-pointer'}"
			>
				<ShuffleOutline class="w-4 h-4" />
				<span>Shuffle</span>
			</button>
			<button
				type="button"
				onclick={loop}
				disabled={inactive}
				class="flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors {inactive
					? 'opacity-40 cursor-not-allowed border-subtle bg-elevated text-ink-muted'
					: player.loop > 0
						? 'border-brand bg-brand-soft text-brand cursor-pointer'
						: 'border-subtle bg-elevated text-ink cursor-pointer'}"
			>
				{#if player.loop === 2}
					<ArrowsRepeatCountOutline class="w-4 h-4" />
					<span>Loop Track</span>
				{:else if player.loop === 1}
					<ArrowsRepeatOutline class="w-4 h-4" />
					<span>Loop Queue</span>
				{:else}
					<ArrowsRepeatOutline class="w-4 h-4" />
					<span>Loop Off</span>
				{/if}
			</button>
		</div>

		<!-- Audio Filters -->
		<div class="space-y-2.5">
			<div class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
				Audio Filters
			</div>
			<div class="flex items-center justify-between gap-2">
				<span class="text-sm font-medium text-ink">Bass Boost</span>
				<Toggle
					checked={player.filters?.bassboost}
					spanClass="!toggle-span-override"
					onchange={bassboostToggle}
					disabled={inactive || isAd}
				/>
			</div>
			<div class="flex items-center justify-between gap-2">
				<span class="text-sm font-medium text-ink">Nightcore</span>
				<Toggle
					checked={player.filters?.nightcore}
					spanClass="!toggle-span-override"
					onchange={nightcoreToggle}
					disabled={inactive || isAd}
				/>
			</div>
		</div>

		{#if !loading && Object.keys(settings).length > 0}
			<div class="h-px bg-subtle"></div>
			<div class="space-y-2.5">
				<div class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
					Server Settings
				</div>
				{#each Object.keys(settings).filter((key) => featureMap[key]) as key (key)}
					<div class="flex items-center justify-between gap-2">
						<span class="text-sm font-medium text-ink">{featureMap[key].name}</span>
						<Toggle
							checked={settings[key].enabled}
							id="sheet-{key}"
							data-feature={key}
							spanClass="!toggle-span-override"
							onchange={settingsToggle}
							disabled={(['autolyrics', 'autoplay', 'smartqueue'].includes(key) &&
								!hasManageServerPermissions) ||
								(key === 'stay' && inactive)}
						/>
					</div>
				{/each}
			</div>
		{/if}

		<!-- Mobile Volume Control -->
		<div class="md:hidden pt-1 border-t border-subtle">
			<div class="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
				Volume
			</div>
			{@render volumeControl(true)}
		</div>

		{#if inVoiceChannel && hasDisconnectCapability}
			<div class="h-px bg-subtle"></div>
			<button
				type="button"
				onclick={() => {
					settingsPopoverOpen = false;
					disconnectSession();
				}}
				class="w-full flex items-center justify-center gap-2 rounded-xl border border-subtle bg-elevated hover:bg-rose-500/15 hover:border-rose-500/30 text-rose-500 dark:text-rose-400 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
			>
				<span>Disconnect from voice</span>
			</button>
		{/if}
	</div>
{/if}

<!-- Tooltips -->
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#shuffle">
	{player.shuffle ? 'Shuffle enabled' : 'Shuffle'}
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#rewind">
	{Date.now() - lastRewindClick < 2000 && position.current < 3000
		? 'Previous track'
		: 'Restart track'}
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#pauseplay">
	{!player.paused && !hasTimeout ? 'Pause (Space)' : 'Play (Space)'}
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#loop">
	{player.loop === 2 ? 'Looping track' : player.loop === 1 ? 'Looping queue' : 'Loop'}
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#skip">
	{hasVoteSkipped ? 'Voted to skip' : 'Skip'}
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#dock-lyrics-btn">
	Lyrics
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#toggle-right-panel">
	Now Playing view
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#settings">
	Filters &amp; Settings
</Tooltip>
<Tooltip class="!tooltip-override" arrow={false} triggeredBy="#mute">
	{(currentVolume !== -1 ? currentVolume : volume) === 0 ? 'Unmute' : 'Mute'}
</Tooltip>

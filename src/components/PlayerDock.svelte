<script lang="ts">
	import { goto } from '$app/navigation';
	import { Icon } from '$components';
	import { formatTrackDuration, lazy } from '$lib/util';
	import { msToTime, msToTimeString } from '@zptxdev/zptx-lib';
	import RangeSlider from 'svelte-range-slider-pips';
	import { fade, fly } from 'svelte/transition';

	let {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		player,
		guildId = '',
		guildName = '',
		positionCurrent = $bindable(0),
		positionDragging = $bindable(false),
		currentVolume = $bindable(-1),
		heroTintHex = '',
		loading = false,
		inactive = true,
		inactiveLessTimeouts = true,
		inVoiceChannel = false,
		isAd = false,
		hasTrackPermissions = false,
		hasVoteSkipped = false,
		skipVoteCount = 0,
		skipVoteRequired = 0,
		hasDisconnectCapability = false,
		showGuildPageControls = false,
		activeStageTab = 'queue',
		rightPanelOpen = false,
		rightPanelMode = 'now-playing',
		settingsOpen = false,
		idleTitle = '',
		idleSubtitle = '',
		onPlayPause,
		onSkip,
		onPrevious,
		onShuffle,
		onLoop,
		onMute,
		onPositionStart,
		onPositionChange,
		onPositionStop,
		onVolumeStart,
		onVolumeChange,
		onVolumeStop,
		onToggleLyrics,
		onToggleRightPanel,
		onToggleSettings,
		onDisconnect
	}: {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		player: any;
		guildId?: string;
		guildName?: string;
		positionCurrent?: number;
		positionDragging?: boolean;
		currentVolume?: number;
		heroTintHex?: string;
		loading?: boolean;
		inactive?: boolean;
		inactiveLessTimeouts?: boolean;
		inVoiceChannel?: boolean;
		isAd?: boolean;
		hasTrackPermissions?: boolean;
		hasVoteSkipped?: boolean;
		skipVoteCount?: number;
		skipVoteRequired?: number;
		hasDisconnectCapability?: boolean;
		showGuildPageControls?: boolean;
		activeStageTab?: 'queue' | 'lyrics' | 'activity';
		rightPanelOpen?: boolean;
		rightPanelMode?: 'now-playing' | 'lyrics';
		settingsOpen?: boolean;
		idleTitle?: string;
		idleSubtitle?: string;
		onPlayPause: () => void;
		onSkip: () => void;
		onPrevious: () => void;
		onShuffle: () => void;
		onLoop: () => void;
		onMute: () => void;
		onPositionStart?: () => void;
		onPositionChange?: (value: number) => void;
		onPositionStop?: (value: number) => void;
		onVolumeStart?: () => void;
		onVolumeChange?: (value: number) => void;
		onVolumeStop?: (value: number) => void;
		onToggleLyrics?: () => void;
		onToggleRightPanel?: () => void;
		onToggleSettings?: () => void;
		onDisconnect?: () => void;
	} = $props();

	let mobileExpanded = $state(false);

	let volume = $derived(player?.volume ?? 100);
	let effectiveVolume = $derived(currentVolume !== -1 ? currentVolume : volume);
	let duration = $derived(player?.playing?.duration ?? 0);
	let isStream = $derived(Boolean(player?.playing?.track?.info?.isStream));
	let isPausedOrInactive = $derived(inactive || Boolean(player?.paused));
	let progressPercent = $derived(
		inactive || duration <= 0
			? 0
			: isStream
				? 100
				: Math.min(100, Math.max(0, (positionCurrent / duration) * 100))
	);
	let canSeek = $derived(
		!inactive && hasTrackPermissions && duration > 0 && !isStream && !isAd
	);
	let trackTitle = $derived(
		isAd
			? 'Ad Break'
			: inactive
				? idleTitle || 'Nothing playing'
				: (player?.playing?.track?.info?.title ?? 'Nothing playing')
	);
	let trackAuthor = $derived(
		isAd
			? 'Playback will resume shortly...'
			: inactive
				? idleSubtitle || (player?.channel ? player.channel : 'Not connected')
				: (player?.playing?.track?.info?.author ??
						(player?.channel ? player.channel : 'Not connected'))
	);
	let artworkUrl = $derived(
		!loading && !inactive ? (player?.playing?.track?.info?.artworkUrl ?? null) : null
	);

	function positionFormatter(val: number): string {
		return msToTimeString(msToTime(val), true);
	}

	function volumeFormatter(val: number): string {
		return `${val}%`;
	}

	function handlePosStart() {
		positionDragging = true;
		onPositionStart?.();
	}

	function handlePosChange(e: CustomEvent<{ value: number }>) {
		positionCurrent = e.detail.value;
		onPositionChange?.(e.detail.value);
	}

	function handlePosStop(e: CustomEvent<{ value: number }>) {
		positionDragging = false;
		positionCurrent = e.detail.value;
		onPositionStop?.(e.detail.value);
	}

	function handleVolStart() {
		onVolumeStart?.();
	}

	function handleVolChange(e: CustomEvent<{ value: number }>) {
		currentVolume = e.detail.value;
		onVolumeChange?.(e.detail.value);
	}

	function handleVolStop(e: CustomEvent<{ value: number }>) {
		currentVolume = e.detail.value;
		onVolumeStop?.(e.detail.value);
	}

	async function openServerPage() {
		if (!guildId) return;
		mobileExpanded = false;
		await goto(`/guild/${guildId}`);
	}
</script>

<!-- Desktop Persistent Player Dock -->
<footer
	class="hidden md:grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] items-center gap-4 px-4 h-[86px] bg-canvas border-t border-subtle shrink-0 z-30"
>
	<!-- Left: Current Track Info -->
	<div class="flex items-center gap-3 min-w-0">
		{#if !showGuildPageControls && guildId}
			<button
				type="button"
				onclick={openServerPage}
				title="Open {guildName || 'server'} player"
				class="group flex items-center gap-3 min-w-0 text-left rounded-xl p-1 -m-1 hover:bg-elevated/70 transition-colors cursor-pointer"
			>
				<div
					class="h-13 w-13 shrink-0 rounded-lg overflow-hidden bg-elevated border border-subtle flex items-center justify-center shadow"
				>
					{#if artworkUrl}
						{#key artworkUrl}
							<img
								src=""
								use:lazy={artworkUrl}
								alt={trackTitle}
								class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
							/>
						{/key}
					{:else}
						<Icon
							name={inactiveLessTimeouts ? 'music-note-2' : 'waveform'}
							size={20}
							class={inactiveLessTimeouts ? 'text-ink-muted' : 'text-brand'}
						/>
					{/if}
				</div>
				<div class="min-w-0 flex-1">
					<div class="truncate text-sm font-semibold text-ink group-hover:text-brand transition-colors">
						{trackTitle}
					</div>
					<div class="truncate text-xs text-ink-secondary flex items-center gap-1.5">
						<span class="truncate">{trackAuthor}</span>
						{#if guildName}
							<span class="text-ink-muted shrink-0">· {guildName}</span>
						{/if}
					</div>
				</div>
			</button>
		{:else}
			<div
				class="h-13 w-13 shrink-0 rounded-lg overflow-hidden bg-elevated border border-subtle flex items-center justify-center shadow"
			>
				{#if artworkUrl}
					{#key artworkUrl}
						<img
							src=""
							use:lazy={artworkUrl}
							alt={trackTitle}
							class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
						/>
					{/key}
				{:else}
					<Icon
						name={inactiveLessTimeouts ? 'music-note-2' : 'waveform'}
						size={20}
						class={inactiveLessTimeouts ? 'text-ink-muted' : 'text-brand'}
					/>
				{/if}
			</div>
			<div class="min-w-0 flex-1">
				<div class="truncate text-sm font-semibold text-ink">
					{loading ? 'Loading...' : trackTitle}
				</div>
				<div class="truncate text-xs text-ink-secondary flex items-center gap-1.5">
					{#if !loading && inactiveLessTimeouts && player?.channel}
						<Icon name="headphones" size={13} class="text-brand shrink-0" />
					{/if}
					<span class="truncate">{loading ? 'Syncing session' : trackAuthor}</span>
				</div>
			</div>
		{/if}
	</div>

	<!-- Center: Transport Controls + Scrubber (with clean margin on both ends) -->
	<div class="flex flex-col items-center justify-center gap-1.5 min-w-0 max-w-xl w-full mx-auto">
		<div class="flex items-center gap-2.5">
			<button
				type="button"
				aria-label="Shuffle"
				title={player?.shuffle ? 'Disable shuffle' : 'Enable shuffle'}
				onclick={onShuffle}
				disabled={inactive}
				class="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors {inactive
					? 'text-ink-muted/40 cursor-not-allowed'
					: player?.shuffle
						? 'text-brand hover:bg-highlight cursor-pointer'
						: 'text-ink-secondary hover:text-ink hover:bg-highlight cursor-pointer'}"
			>
				<Icon name="arrow-shuffle" size={17} />
				{#if player?.shuffle && !inactive}
					<span class="absolute bottom-0.5 h-1 w-1 rounded-full bg-brand"></span>
				{/if}
			</button>

			<button
				type="button"
				aria-label="Previous track"
				title="Previous track"
				onclick={onPrevious}
				disabled={inactive || !hasTrackPermissions || isAd}
				class="flex h-8 w-8 items-center justify-center rounded-full transition-colors {inactive ||
				!hasTrackPermissions ||
				isAd
					? 'text-ink-muted/40 cursor-not-allowed'
					: 'text-ink-secondary hover:text-ink hover:bg-highlight cursor-pointer'}"
			>
				<Icon name="previous" variant="solid" size={17} />
			</button>

			<button
				type="button"
				aria-label={isPausedOrInactive ? 'Play' : 'Pause'}
				title={isPausedOrInactive ? 'Play (Space)' : 'Pause (Space)'}
				onclick={onPlayPause}
				disabled={inactive || isAd}
				class="flex h-9 w-9 items-center justify-center rounded-full transition-all shadow-md {inactive ||
				isAd
					? 'bg-highlight text-ink-muted cursor-not-allowed'
					: 'bg-brand hover:bg-brand-hover text-brand-ink hover:scale-105 active:scale-95 cursor-pointer'}"
			>
				<Icon name={isPausedOrInactive ? 'play' : 'pause'} variant="solid" size={18} />
			</button>

			<button
				type="button"
				aria-label="Skip track"
				title={hasTrackPermissions
					? 'Skip track'
					: skipVoteRequired > 0
						? `Vote skip (${skipVoteCount}/${skipVoteRequired})`
						: 'Skip track'}
				onclick={onSkip}
				disabled={inactive || isAd || (!hasTrackPermissions && hasVoteSkipped)}
				class="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors {inactive ||
				isAd ||
				(!hasTrackPermissions && hasVoteSkipped)
					? 'text-ink-muted/40 cursor-not-allowed'
					: 'text-ink-secondary hover:text-ink hover:bg-highlight cursor-pointer'}"
			>
				<Icon name="next" variant="solid" size={17} />
				{#if !inactive && skipVoteRequired > 0 && skipVoteCount > 0}
					<span
						class="absolute -top-1 -right-2 rounded-full bg-brand px-1 text-[9px] font-bold text-brand-ink leading-tight"
					>
						{skipVoteCount}/{skipVoteRequired}
					</span>
				{/if}
			</button>

			<button
				type="button"
				aria-label="Loop mode"
				title={player?.loop === 2
					? 'Loop: Track'
					: player?.loop === 1
						? 'Loop: Queue'
						: 'Loop: Off'}
				onclick={onLoop}
				disabled={inactive}
				class="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors {inactive
					? 'text-ink-muted/40 cursor-not-allowed'
					: player?.loop > 0
						? 'text-brand hover:bg-highlight cursor-pointer'
						: 'text-ink-secondary hover:text-ink hover:bg-highlight cursor-pointer'}"
			>
				<Icon name={player?.loop === 2 ? 'arrow-repeat-1' : 'arrow-repeat-all'} size={17} />
				{#if player?.loop > 0 && !inactive}
					<span class="absolute bottom-0.5 h-1 w-1 rounded-full bg-brand"></span>
				{/if}
			</button>
		</div>

		<!-- Scrubber Row with generous padding on both sides -->
		<div class="w-full flex items-center gap-3.5">
			<span class="text-[11px] font-mono tabular-nums text-ink-muted min-w-[2.5rem] text-right shrink-0">
				{#if !inactive && isStream}
					<span class="rounded bg-rose-500/20 text-rose-500 dark:text-rose-400 px-1.5 py-0.5 text-[10px] font-bold font-sans">
						LIVE
					</span>
				{:else}
					{inactive ? '0:00' : positionFormatter(positionCurrent)}
				{/if}
			</span>
			<div class="flex-1 min-w-0 px-2">
				<RangeSlider
					class="w-full text-[10px] slider"
					range="min"
					float
					formatter={positionFormatter}
					min={0}
					max={inactive ? 1 : isStream ? 100 : duration > 0 ? duration : 1}
					value={inactive ? 0 : isStream ? 100 : positionCurrent}
					disabled={!canSeek}
					on:start={handlePosStart}
					on:change={handlePosChange}
					on:stop={handlePosStop}
				/>
			</div>
			<span class="text-[11px] font-mono tabular-nums text-ink-muted min-w-[2.5rem] text-left shrink-0">
				{inactive ? '0:00' : isStream ? '-:--' : formatTrackDuration(duration, isStream)}
			</span>
		</div>
	</div>

	<!-- Right: View Toggles + Volume -->
	<div class="flex items-center justify-end gap-1.5 min-w-0">
		{#if showGuildPageControls}
			<button
				type="button"
				title="Lyrics"
				aria-label="Toggle Lyrics"
				onclick={onToggleLyrics}
				class="flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer {activeStageTab ===
					'lyrics' || (rightPanelOpen && rightPanelMode === 'lyrics')
					? 'text-brand bg-brand-soft'
					: 'text-ink-secondary hover:text-ink hover:bg-highlight'}"
			>
				<Icon name="waveform-text" size={17} />
			</button>

			<button
				type="button"
				title="Now Playing panel"
				aria-label="Toggle Now Playing panel"
				onclick={onToggleRightPanel}
				class="hidden xl:flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer {rightPanelOpen &&
				rightPanelMode === 'now-playing'
					? 'text-brand bg-brand-soft'
					: 'text-ink-secondary hover:text-ink hover:bg-highlight'}"
			>
				<Icon name="panel-right" size={17} />
			</button>

			<button
				type="button"
				title="Audio & Server Settings"
				aria-label="Open Audio and Server Settings"
				onclick={onToggleSettings}
				class="flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer {settingsOpen
					? 'text-brand bg-brand-soft'
					: 'text-ink-secondary hover:text-ink hover:bg-highlight'}"
			>
				<Icon name="equalizer" size={17} />
			</button>
		{:else if guildId}
			<button
				type="button"
				onclick={openServerPage}
				title="Open {guildName || 'server'} queue"
				aria-label="Open server queue"
				class="inline-flex items-center gap-1.5 rounded-full bg-elevated hover:bg-highlight border border-subtle px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
			>
				<Icon name="playlist" size={15} />
				<span class="hidden lg:inline">Queue</span>
			</button>
		{/if}

		<!-- Volume Control -->
		<div class="flex items-center gap-2 ms-1">
			<button
				type="button"
				aria-label={effectiveVolume === 0 ? 'Unmute' : 'Mute'}
				onclick={onMute}
				disabled={!inVoiceChannel}
				class="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:text-ink transition-colors {inVoiceChannel
					? 'cursor-pointer'
					: 'opacity-40 cursor-not-allowed'}"
			>
				{#if effectiveVolume >= 50}
					<Icon name="speaker" size={17} />
				{:else if effectiveVolume > 0}
					<Icon name="speaker-1" size={17} />
				{:else}
					<Icon name="speaker-mute" size={17} />
				{/if}
			</button>
			<div class="w-24 px-1">
				<RangeSlider
					class="w-full text-[10px] slider"
					range="min"
					float
					formatter={volumeFormatter}
					min={0}
					max={100}
					value={effectiveVolume}
					disabled={!inVoiceChannel}
					on:start={handleVolStart}
					on:change={handleVolChange}
					on:stop={handleVolStop}
				/>
			</div>
		</div>
	</div>
</footer>

<!-- Mobile Compact Spotify-Style Mini-Player -->
<div class="md:hidden px-2 pb-2 pt-0.5 bg-canvas shrink-0 z-30">
	<div
		class="relative rounded-2xl border border-subtle bg-elevated/95 backdrop-blur-xl shadow-2xl overflow-hidden"
	>
		<!-- Sleek top progress bar -->
		<div class="h-0.5 w-full bg-highlight">
			<div
				class="h-full bg-brand transition-[width] duration-500 ease-linear"
				style="width: {progressPercent}%;"
			></div>
		</div>

		<div class="flex items-center gap-2.5 px-2.5 py-2">
			<!-- Tappable Track Info Area -> Expands full Mobile Now Playing sheet -->
			<button
				type="button"
				onclick={() => (mobileExpanded = true)}
				aria-label="Expand Now Playing"
				class="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
			>
				<div
					class="h-11 w-11 shrink-0 rounded-xl overflow-hidden bg-highlight border border-subtle flex items-center justify-center"
				>
					{#if artworkUrl}
						{#key artworkUrl}
							<img
								src=""
								use:lazy={artworkUrl}
								alt={trackTitle}
								class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
							/>
						{/key}
					{:else}
						<Icon
							name={inactiveLessTimeouts ? 'music-note-2' : 'waveform'}
							size={18}
							class={inactiveLessTimeouts ? 'text-ink-muted' : 'text-brand'}
						/>
					{/if}
				</div>
				<div class="min-w-0 flex-1">
					<div class="truncate text-sm font-semibold text-ink leading-tight">
						{loading ? 'Loading...' : trackTitle}
					</div>
					<div class="truncate text-xs text-ink-secondary mt-0.5 flex items-center gap-1">
						{#if !loading && inactiveLessTimeouts && player?.channel}
							<Icon name="headphones" size={12} class="text-brand shrink-0" />
						{/if}
						<span class="truncate">{loading ? 'Syncing session' : trackAuthor}</span>
					</div>
				</div>
			</button>

			<!-- Clean, spacious right-side controls (Play/Pause + Skip + Expand) -->
			<div class="flex items-center gap-1 shrink-0">
				<button
					type="button"
					aria-label={isPausedOrInactive ? 'Play' : 'Pause'}
					onclick={onPlayPause}
					disabled={inactive || isAd}
					class="flex h-9 w-9 items-center justify-center rounded-full transition-all {inactive ||
					isAd
						? 'bg-highlight text-ink-muted cursor-not-allowed'
						: 'bg-brand text-brand-ink active:scale-95 cursor-pointer'}"
				>
					<Icon name={isPausedOrInactive ? 'play' : 'pause'} variant="solid" size={17} />
				</button>

				<button
					type="button"
					aria-label="Skip track"
					onclick={onSkip}
					disabled={inactive || isAd || (!hasTrackPermissions && hasVoteSkipped)}
					class="relative flex h-9 w-9 items-center justify-center rounded-full transition-colors {inactive ||
					isAd ||
					(!hasTrackPermissions && hasVoteSkipped)
						? 'text-ink-muted/40 cursor-not-allowed'
						: 'text-ink hover:bg-highlight cursor-pointer'}"
				>
					<Icon name="next" variant="solid" size={17} />
					{#if !inactive && skipVoteRequired > 0 && skipVoteCount > 0}
						<span
							class="absolute top-0.5 right-0.5 rounded-full bg-brand px-1 text-[8px] font-bold text-brand-ink leading-tight"
						>
							{skipVoteCount}/{skipVoteRequired}
						</span>
					{/if}
				</button>

				<button
					type="button"
					aria-label="Open full player"
					onclick={() => (mobileExpanded = true)}
					class="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:text-ink hover:bg-highlight transition-colors cursor-pointer"
				>
					<Icon name="chevron-up" size={17} />
				</button>
			</div>
		</div>
	</div>
</div>

<!-- Mobile Expanded Full-Screen Spotify-Style Now Playing Sheet -->
{#if mobileExpanded}
	<div
		transition:fade={{ duration: 150 }}
		class="md:hidden fixed inset-0 z-50 bg-canvas flex flex-col overflow-hidden"
	>
		<!-- Ambient color backdrop -->
		<div
			aria-hidden="true"
			class="pointer-events-none absolute inset-x-0 top-0 h-96 opacity-90"
			style="background: linear-gradient(180deg, {!inactive && heroTintHex
				? `${heroTintHex}45`
				: 'var(--brand-glow)'} 0%, transparent 100%);"
		></div>

		<div
			transition:fly={{ y: 36, duration: 220 }}
			class="relative z-10 flex-1 flex flex-col justify-between px-6 pt-4 pb-7 overflow-y-auto"
		>
			<!-- Sheet Top Header -->
			<div class="flex items-center justify-between gap-3 shrink-0">
				<button
					type="button"
					aria-label="Close full player"
					onclick={() => (mobileExpanded = false)}
					class="flex h-10 w-10 items-center justify-center rounded-full bg-elevated/80 border border-subtle text-ink cursor-pointer"
				>
					<Icon name="chevron-down" size={20} />
				</button>

				<div class="min-w-0 flex-1 text-center">
					{#if guildName}
						<div class="truncate text-xs font-semibold uppercase tracking-wider text-ink-secondary">
							{guildName}
						</div>
					{/if}
					{#if player?.channel}
						<div class="mt-0.5 inline-flex items-center justify-center gap-1.5 text-xs text-ink-muted max-w-full">
							<Icon name="headphones" size={13} class="text-brand shrink-0" />
							<span class="truncate">{player.channel}</span>
						</div>
					{/if}
				</div>

				{#if showGuildPageControls && onToggleSettings}
					<button
						type="button"
						aria-label="Audio and Server Settings"
						onclick={() => {
							mobileExpanded = false;
							onToggleSettings?.();
						}}
						class="flex h-10 w-10 items-center justify-center rounded-full bg-elevated/80 border border-subtle text-ink cursor-pointer"
					>
						<Icon name="equalizer" size={18} />
					</button>
				{:else if guildId}
					<button
						type="button"
						aria-label="Open server queue"
						onclick={openServerPage}
						class="flex h-10 w-10 items-center justify-center rounded-full bg-elevated/80 border border-subtle text-ink cursor-pointer"
					>
						<Icon name="playlist" size={18} />
					</button>
				{:else}
					<div class="w-10"></div>
				{/if}
			</div>

			<!-- Large Centered Artwork -->
			<div class="my-6 flex items-center justify-center">
				<div
					class="w-full max-w-[290px] aspect-square rounded-2xl overflow-hidden bg-elevated border border-subtle shadow-2xl flex items-center justify-center"
				>
					{#if artworkUrl}
						{#key artworkUrl}
							<img
								src=""
								use:lazy={artworkUrl}
								alt={trackTitle}
								class="h-full w-full object-cover opacity-0 transition-opacity duration-300 drag-none"
							/>
						{/key}
					{:else}
						<div class="flex flex-col items-center gap-3 text-ink-muted">
							<Icon
								name={inactiveLessTimeouts ? 'music-note-2' : 'waveform'}
								size={48}
								class={inactiveLessTimeouts ? 'text-ink-muted' : 'text-brand'}
							/>
							<span class="text-xs font-medium">
								{inactiveLessTimeouts ? 'No track playing' : 'Audio playing'}
							</span>
						</div>
					{/if}
				</div>
			</div>

			<!-- Track Metadata + Controls Stack -->
			<div class="flex flex-col gap-5">
				<div class="min-w-0">
					<h2 class="font-display text-2xl font-extrabold tracking-tight text-ink truncate">
						{trackTitle}
					</h2>
					<p class="mt-0.5 text-sm text-ink-secondary truncate">
						{trackAuthor}
						{#if !inactive && !isAd && player?.playing?.track?.pluginInfo?.albumName}
							<span class="text-ink-muted"> · {player.playing.track.pluginInfo.albumName}</span>
						{/if}
					</p>
				</div>

				<!-- Full-Width Scrubber with generous spacing -->
				<div class="flex flex-col gap-1.5">
					<div class="px-1.5">
						<RangeSlider
							class="w-full text-[10px] slider"
							range="min"
							float
							formatter={positionFormatter}
							min={0}
							max={inactive ? 1 : isStream ? 100 : duration > 0 ? duration : 1}
							value={inactive ? 0 : isStream ? 100 : positionCurrent}
							disabled={!canSeek}
							on:start={handlePosStart}
							on:change={handlePosChange}
							on:stop={handlePosStop}
						/>
					</div>
					<div class="flex items-center justify-between text-xs font-mono tabular-nums text-ink-muted px-1">
						<span>
							{#if !inactive && isStream}
								<span class="rounded bg-rose-500/20 text-rose-500 dark:text-rose-400 px-1.5 py-0.5 text-[10px] font-bold font-sans">
									LIVE
								</span>
							{:else}
								{inactive ? '0:00' : positionFormatter(positionCurrent)}
							{/if}
						</span>
						<span>{inactive ? '0:00' : isStream ? '-:--' : formatTrackDuration(duration, isStream)}</span>
					</div>
				</div>

				<!-- Transport Row -->
				<div class="flex items-center justify-between px-1">
					<button
						type="button"
						aria-label="Shuffle"
						onclick={onShuffle}
						disabled={inactive}
						class="relative flex h-11 w-11 items-center justify-center rounded-full transition-colors {inactive
							? 'text-ink-muted/40 cursor-not-allowed'
							: player?.shuffle
								? 'text-brand bg-brand-soft cursor-pointer'
								: 'text-ink-secondary hover:text-ink cursor-pointer'}"
					>
						<Icon name="arrow-shuffle" size={20} />
					</button>

					<button
						type="button"
						aria-label="Previous track"
						onclick={onPrevious}
						disabled={inactive || !hasTrackPermissions || isAd}
						class="flex h-12 w-12 items-center justify-center rounded-full transition-colors {inactive ||
						!hasTrackPermissions ||
						isAd
							? 'text-ink-muted/40 cursor-not-allowed'
							: 'text-ink hover:bg-highlight cursor-pointer'}"
					>
						<Icon name="previous" variant="solid" size={24} />
					</button>

					<button
						type="button"
						aria-label={isPausedOrInactive ? 'Play' : 'Pause'}
						onclick={onPlayPause}
						disabled={inactive || isAd}
						class="flex h-15 w-15 items-center justify-center rounded-full shadow-xl transition-transform {inactive ||
						isAd
							? 'bg-highlight text-ink-muted cursor-not-allowed'
							: 'bg-brand text-brand-ink active:scale-95 cursor-pointer'}"
					>
						<Icon name={isPausedOrInactive ? 'play' : 'pause'} variant="solid" size={26} />
					</button>

					<button
						type="button"
						aria-label="Skip track"
						onclick={onSkip}
						disabled={inactive || isAd || (!hasTrackPermissions && hasVoteSkipped)}
						class="relative flex h-12 w-12 items-center justify-center rounded-full transition-colors {inactive ||
						isAd ||
						(!hasTrackPermissions && hasVoteSkipped)
							? 'text-ink-muted/40 cursor-not-allowed'
							: 'text-ink hover:bg-highlight cursor-pointer'}"
					>
						<Icon name="next" variant="solid" size={24} />
						{#if !inactive && skipVoteRequired > 0 && skipVoteCount > 0}
							<span
								class="absolute top-1 right-0 rounded-full bg-brand px-1.5 text-[10px] font-bold text-brand-ink leading-tight"
							>
								{skipVoteCount}/{skipVoteRequired}
							</span>
						{/if}
					</button>

					<button
						type="button"
						aria-label="Loop mode"
						onclick={onLoop}
						disabled={inactive}
						class="relative flex h-11 w-11 items-center justify-center rounded-full transition-colors {inactive
							? 'text-ink-muted/40 cursor-not-allowed'
							: player?.loop > 0
								? 'text-brand bg-brand-soft cursor-pointer'
								: 'text-ink-secondary hover:text-ink cursor-pointer'}"
					>
						<Icon name={player?.loop === 2 ? 'arrow-repeat-1' : 'arrow-repeat-all'} size={20} />
					</button>
				</div>

				<!-- Volume Row -->
				<div class="flex items-center gap-3 px-1">
					<button
						type="button"
						aria-label={effectiveVolume === 0 ? 'Unmute' : 'Mute'}
						onclick={onMute}
						disabled={!inVoiceChannel}
						class="flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:text-ink {inVoiceChannel
							? 'cursor-pointer'
							: 'opacity-40 cursor-not-allowed'}"
					>
						{#if effectiveVolume >= 50}
							<Icon name="speaker" size={18} />
						{:else if effectiveVolume > 0}
							<Icon name="speaker-1" size={18} />
						{:else}
							<Icon name="speaker-mute" size={18} />
						{/if}
					</button>
					<div class="flex-1 px-1.5">
						<RangeSlider
							class="w-full text-[10px] slider"
							range="min"
							float
							formatter={volumeFormatter}
							min={0}
							max={100}
							value={effectiveVolume}
							disabled={!inVoiceChannel}
							on:start={handleVolStart}
							on:change={handleVolChange}
							on:stop={handleVolStop}
						/>
					</div>
					<span class="text-xs font-mono tabular-nums text-ink-muted min-w-[2.4rem] text-right">
						{effectiveVolume}%
					</span>
				</div>

				<!-- Quick Actions Footer -->
				<div class="flex items-center justify-center gap-2 pt-1">
					{#if showGuildPageControls}
						{#if onToggleLyrics}
							<button
								type="button"
								onclick={() => {
									mobileExpanded = false;
									onToggleLyrics?.();
								}}
								class="inline-flex items-center gap-1.5 rounded-full bg-elevated border border-subtle px-3.5 py-2 text-xs font-semibold text-ink cursor-pointer"
							>
								<Icon name="waveform-text" size={15} />
								<span>Lyrics</span>
							</button>
						{/if}
						{#if onToggleSettings}
							<button
								type="button"
								onclick={() => {
									mobileExpanded = false;
									onToggleSettings?.();
								}}
								class="inline-flex items-center gap-1.5 rounded-full bg-elevated border border-subtle px-3.5 py-2 text-xs font-semibold text-ink cursor-pointer"
							>
								<Icon name="equalizer" size={15} />
								<span>Settings</span>
							</button>
						{/if}
						{#if hasDisconnectCapability && inVoiceChannel && onDisconnect}
							<button
								type="button"
								onclick={() => {
									mobileExpanded = false;
									onDisconnect?.();
								}}
								class="inline-flex items-center gap-1.5 rounded-full bg-rose-500/12 border border-rose-500/25 px-3.5 py-2 text-xs font-semibold text-rose-500 dark:text-rose-400 cursor-pointer"
							>
								<Icon name="plug-disconnected" size={15} />
								<span>Disconnect</span>
							</button>
						{/if}
					{:else if guildId}
						<button
							type="button"
							onclick={openServerPage}
							class="inline-flex items-center gap-2 rounded-full bg-brand text-brand-ink px-5 py-2.5 text-xs font-semibold cursor-pointer"
						>
							<Icon name="playlist" size={15} />
							<span>Open {guildName || 'Server'} Player</span>
						</button>
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}

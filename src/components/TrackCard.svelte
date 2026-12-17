<script lang="ts">
	import { env } from '$env/dynamic/public';
	import { AudioLines } from '$components/icons';
	import { state as states } from '$lib/states.svelte';
	import {
		errorToast,
		formatTrackDuration,
		getInitials,
		getUpdateErrorMessage,
		lazy,
		preload
	} from '$lib/util';
	import { onMount } from 'svelte';
	import { scale } from 'svelte/transition';

	let {
		track,
		position,
		totalQueued = 0,
		guildId,
		userId,
		hasManageServerPermissions,
		canReorder = false,
		canSkipTo = false,
		instanceId = undefined,
		botUserIds = []
	}: {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		track: any;
		position: number;
		totalQueued?: number;
		guildId: string;
		userId: string;
		hasManageServerPermissions: boolean;
		canReorder?: boolean;
		canSkipTo?: boolean;
		instanceId?: string;
		botUserIds?: string[];
	} = $props();

	let menuOpen = $state(false);
	let menuWrapper: HTMLDivElement | null = $state(null);

	let isPlayingRow = $derived(position === 0);
	let queueIndex = $derived(position - 1);
	let isAutoplay = $derived(
		((botUserIds.length > 0 && botUserIds.includes(track.requesterId)) ||
			track.requesterId === env.PUBLIC_DISCORD_CLIENT_ID) &&
			!track.isAd
	);
	let canModifyTrack = $derived(hasManageServerPermissions || track.requesterId === userId);
	let requesterLabel = $derived(isAutoplay ? 'Auto-play' : (track.requesterTag ?? 'Unknown'));

	function emitTrackUpdate(
		payload: { type: string; value?: unknown },
		fallbackError: string
	) {
		const args: unknown[] = [guildId, payload];
		if (instanceId) args.push(instanceId);
		states.socket.emit('update', args, (response?: { status: string }) => {
			if (response && response.status !== 'success') {
				errorToast(getUpdateErrorMessage(response.status, fallbackError));
			}
			menuOpen = false;
		});
	}

	function playNow() {
		if (isPlayingRow || !canSkipTo) return;
		emitTrackUpdate({ type: 'skipto', value: queueIndex }, 'Failed to skip to this track.');
	}

	function moveTrack(targetIndex: number) {
		if (isPlayingRow || !canModifyTrack || !canReorder) return;
		if (targetIndex < 0 || targetIndex >= totalQueued || targetIndex === queueIndex) return;
		emitTrackUpdate(
			{ type: 'move', value: { from: queueIndex, to: targetIndex } },
			'Failed to move the track.'
		);
	}

	function remove() {
		if (isPlayingRow || !canModifyTrack) return;
		emitTrackUpdate({ type: 'remove', value: queueIndex }, 'Failed to remove the track.');
	}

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

	onMount(() => {
		window.addEventListener('click', handleWindowClick);
		window.addEventListener('keydown', handleKeydown);
		return () => {
			window.removeEventListener('click', handleWindowClick);
			window.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

<div
	id="track-{position}"
	class="group relative grid grid-cols-[28px_minmax(0,1fr)_auto] sm:grid-cols-[32px_minmax(0,1fr)_56px_36px] xl:grid-cols-[32px_minmax(0,1fr)_168px_56px_36px] items-center gap-3 px-2.5 sm:px-3 py-2 rounded-xl transition-colors {isPlayingRow
		? 'bg-brand-soft/60 hover:bg-brand-soft'
		: 'hover:bg-highlight/80'}"
>
	<!-- Position / Play Now Trigger -->
	<div class="flex items-center justify-center w-7">
		{#if isPlayingRow}
			<AudioLines size={16} class="text-brand" />
		{:else if canSkipTo}
			<span class="text-xs font-medium text-ink-muted tabular-nums group-hover:hidden">
				{position}
			</span>
			<button
				type="button"
				onclick={playNow}
				aria-label="Play {track.info.title} now"
				title="Play now"
				class="hidden group-hover:flex h-7 w-7 items-center justify-center rounded-full text-ink hover:text-brand cursor-pointer transition-colors"
			>
				<svg class="w-4 h-4 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor">
					<path d="M8 5.14v14l11-7-11-7z" />
				</svg>
			</button>
		{:else}
			<span class="text-xs font-medium text-ink-muted tabular-nums">
				{position}
			</span>
		{/if}
	</div>

	<!-- Artwork + Title + Artist -->
	<div class="flex items-center gap-3 min-w-0">
		<div class="relative h-11 w-11 shrink-0 rounded-lg overflow-hidden bg-elevated border border-subtle flex items-center justify-center">
			{#if track.info.artworkUrl}
				{#key track.info.artworkUrl}
					<img
						crossorigin="anonymous"
						src=""
						use:lazy={track.info.artworkUrl}
						alt={track.info.title}
						class="h-full w-full object-cover opacity-0 transition-opacity duration-200 drag-none"
					/>
				{/key}
			{:else}
				<svg class="w-5 h-5 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
					<path stroke-linecap="round" stroke-linejoin="round" d="M9 18V5l12-2v13" />
					<circle cx="6" cy="18" r="3" />
					<circle cx="18" cy="16" r="3" />
				</svg>
			{/if}
		</div>

		<div class="min-w-0 flex flex-col">
			<span
				class="text-sm font-semibold truncate {isPlayingRow ? 'text-brand' : 'text-ink'}"
			>
				{track.isAd ? 'Ad Break' : track.info.title}
			</span>
			<span class="text-xs text-ink-secondary truncate">
				{track.isAd ? 'Please wait...' : track.info.author}
			</span>
		</div>
	</div>

	<!-- Requester (Desktop XL+) -->
	<div class="hidden xl:flex items-center gap-2 min-w-0">
		{#if !track.isAd}
			<div class="h-5 w-5 rounded-full overflow-hidden bg-elevated border border-subtle flex items-center justify-center text-[9px] font-bold text-ink-secondary shrink-0">
				{#if !isAutoplay && track.requesterAvatar}
					{#await preload(`https://cdn.discordapp.com/avatars/${track.requesterId}/${track.requesterAvatar}.png`) then source}
						{#if source}
							<img src={source} alt={requesterLabel} class="h-full w-full object-cover" />
						{:else}
							{getInitials(requesterLabel)}
						{/if}
					{/await}
				{:else}
					{getInitials(requesterLabel)}
				{/if}
			</div>
			<span class="text-xs text-ink-secondary truncate">
				{requesterLabel}{#if track.requesterId === userId}<span class="text-ink-muted">&nbsp;(you)</span>{/if}
			</span>
		{/if}
	</div>

	<!-- Duration -->
	<div class="hidden sm:flex justify-end text-xs text-ink-muted tabular-nums">
		{formatTrackDuration(track.info.length, track.info.isStream)}
	</div>

	<!-- Context Menu -->
	<div bind:this={menuWrapper} class="relative flex justify-end">
		<button
			type="button"
			aria-label="Track options"
			aria-haspopup="true"
			aria-expanded={menuOpen}
			onclick={(e) => {
				e.stopPropagation();
				menuOpen = !menuOpen;
			}}
			class="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary hover:text-ink hover:bg-elevated transition-all cursor-pointer {menuOpen
				? 'opacity-100 bg-elevated'
				: 'sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100'}"
		>
			<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor">
				<circle cx="5" cy="12" r="1.75" />
				<circle cx="12" cy="12" r="1.75" />
				<circle cx="19" cy="12" r="1.75" />
			</svg>
		</button>

		{#if menuOpen}
			<div
				transition:scale={{ duration: 130, start: 0.96 }}
				role="menu"
				class="absolute right-0 top-full mt-1.5 z-50 w-56 rounded-2xl border border-subtle bg-overlay p-1.5 shadow-2xl"
			>
				<div class="px-2.5 py-2 border-b border-subtle mb-1">
					<span class="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
						Requested by
					</span>
					<div class="mt-1 flex items-center gap-2">
						<div class="h-5 w-5 rounded-full overflow-hidden bg-elevated flex items-center justify-center text-[9px] font-bold text-ink shrink-0">
							{#if !isAutoplay && track.requesterAvatar}
								{#await preload(`https://cdn.discordapp.com/avatars/${track.requesterId}/${track.requesterAvatar}.png`) then source}
									{#if source}
										<img src={source} alt={requesterLabel} class="h-full w-full object-cover" />
									{:else}
										{getInitials(requesterLabel)}
									{/if}
								{/await}
							{:else}
								{getInitials(requesterLabel)}
							{/if}
						</div>
						<span class="text-xs font-semibold text-ink truncate">
							{requesterLabel}
							{#if track.requesterId === userId}
								<span class="font-normal text-ink-muted">(you)</span>
							{/if}
						</span>
					</div>
				</div>

				{#if !isPlayingRow && canSkipTo}
					<button
						type="button"
						role="menuitem"
						onclick={playNow}
						class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-ink hover:bg-highlight transition-colors cursor-pointer"
					>
						<svg class="w-4 h-4 text-brand" viewBox="0 0 24 24" fill="currentColor">
							<path d="M8 5.14v14l11-7-11-7z" />
						</svg>
						<span>Play now</span>
					</button>
				{/if}

				{#if !isPlayingRow && canReorder && canModifyTrack}
					{#if queueIndex > 0}
						<button
							type="button"
							role="menuitem"
							onclick={() => moveTrack(0)}
							class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-ink hover:bg-highlight transition-colors cursor-pointer"
						>
							<svg class="w-4 h-4 text-ink-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path stroke-linecap="round" stroke-linejoin="round" d="M5 10l7-7 7 7M12 3v18" />
							</svg>
							<span>Play next</span>
						</button>
						<button
							type="button"
							role="menuitem"
							onclick={() => moveTrack(queueIndex - 1)}
							class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-ink hover:bg-highlight transition-colors cursor-pointer"
						>
							<svg class="w-4 h-4 text-ink-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path stroke-linecap="round" stroke-linejoin="round" d="M18 15l-6-6-6 6" />
							</svg>
							<span>Move up</span>
						</button>
					{/if}
					{#if queueIndex < totalQueued - 1}
						<button
							type="button"
							role="menuitem"
							onclick={() => moveTrack(queueIndex + 1)}
							class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-ink hover:bg-highlight transition-colors cursor-pointer"
						>
							<svg class="w-4 h-4 text-ink-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" />
							</svg>
							<span>Move down</span>
						</button>
					{/if}
				{/if}

				{#if track.info.uri}
					<button
						type="button"
						role="menuitem"
						onclick={() => {
							window.open(track.info.uri, '_blank', 'noopener,noreferrer');
							menuOpen = false;
						}}
						class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-ink hover:bg-highlight transition-colors cursor-pointer"
					>
						<svg class="w-4 h-4 text-ink-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M14 3h7v7M21 3l-9 9M10 5H6a3 3 0 00-3 3v10a3 3 0 003 3h10a3 3 0 003-3v-4" />
						</svg>
						<span>Open track source</span>
					</button>
				{/if}

				{#if !isPlayingRow}
					<div class="my-1 h-px bg-subtle"></div>
					<button
						type="button"
						role="menuitem"
						disabled={!canModifyTrack}
						onclick={remove}
						class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors {canModifyTrack
							? 'text-rose-500 dark:text-rose-400 hover:bg-highlight cursor-pointer'
							: 'text-ink-muted opacity-50 cursor-not-allowed'}"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M18 6L6 18M6 6l12 12" />
						</svg>
						<span>
							Remove{#if hasManageServerPermissions && track.requesterId !== userId}
								<span class="opacity-70"> (force)</span>
							{/if}
						</span>
					</button>
				{/if}
			</div>
		{/if}
	</div>
</div>
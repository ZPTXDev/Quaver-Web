<script lang="ts">
	import { state as states } from '$lib/states.svelte';
	import {
		formatTrackDuration,
		searchTracksSocket,
		type WebSearchTrack
	} from '$lib/util';
	import { onMount } from 'svelte';
	import { scale } from 'svelte/transition';

	let {
		guildId,
		value = $bindable(''),
		loading = false,
		searchSupported = true,
		inputId = 'addtrack',
		onAddQuery
	}: {
		guildId: string;
		value?: string;
		loading?: boolean;
		searchSupported?: boolean;
		inputId?: string;
		onAddQuery: (query: string) => void;
	} = $props();

	let wrapperEl: HTMLDivElement | null = $state(null);
	let dropdownOpen = $state(false);
	let searching = $state(false);
	let results: WebSearchTrack[] = $state([]);
	let loadType: 'search' | 'track' | 'playlist' | null = $state(null);
	let playlistInfo: { name: string; trackCount: number } | null = $state(null);
	let searchError = $state('');
	let debounceTimer: ReturnType<typeof setTimeout> | null = null;
	let latestQueryId = 0;

	function triggerDebouncedSearch(raw: string) {
		if (debounceTimer) clearTimeout(debounceTimer);
		const trimmed = raw.trim();
		if (!trimmed || trimmed.length < 2 || !searchSupported || !guildId) {
			results = [];
			playlistInfo = null;
			loadType = null;
			searchError = '';
			searching = false;
			if (!trimmed) dropdownOpen = false;
			return;
		}
		dropdownOpen = true;
		searching = true;
		searchError = '';
		const queryId = ++latestQueryId;

		debounceTimer = setTimeout(async () => {
			const res = await searchTracksSocket(states.socket, guildId, trimmed);
			if (queryId !== latestQueryId) return;
			searching = false;
			if (res.status === 'success' && res.tracks && res.tracks.length > 0) {
				results = res.tracks.slice(0, 8);
				loadType = res.loadType ?? 'search';
				playlistInfo = res.playlistInfo ?? null;
				searchError = '';
			} else if (res.status === 'error-timeout') {
				results = [];
				playlistInfo = null;
				loadType = null;
				searchError = '';
			} else {
				results = [];
				playlistInfo = null;
				loadType = null;
				searchError = 'No matching tracks found. Press Enter to try adding directly.';
			}
		}, 320);
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const trimmed = value.trim();
		if (!trimmed || loading) return;
		dropdownOpen = false;
		onAddQuery(trimmed);
	}

	function pickTrack(uriOrQuery: string) {
		if (loading || !uriOrQuery) return;
		dropdownOpen = false;
		results = [];
		playlistInfo = null;
		onAddQuery(uriOrQuery);
	}

	function clearInput() {
		value = '';
		results = [];
		playlistInfo = null;
		loadType = null;
		searchError = '';
		dropdownOpen = false;
	}

	function handleWindowClick(event: MouseEvent) {
		if (!dropdownOpen || !wrapperEl) return;
		if (!wrapperEl.contains(event.target as Node)) {
			dropdownOpen = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (dropdownOpen && event.key === 'Escape') {
			dropdownOpen = false;
		}
	}

	onMount(() => {
		window.addEventListener('click', handleWindowClick);
		window.addEventListener('keydown', handleKeydown);
		return () => {
			if (debounceTimer) clearTimeout(debounceTimer);
			window.removeEventListener('click', handleWindowClick);
			window.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

<div bind:this={wrapperEl} class="relative w-full">
	<form class="relative w-full group" onsubmit={handleSubmit}>
		<div class="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5">
			<svg
				class="w-4 h-4 text-ink-muted group-focus-within:text-brand transition-colors"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<circle cx="11" cy="11" r="7" />
				<path stroke-linecap="round" d="M20 20l-3.5-3.5" />
			</svg>
		</div>

		<input
			id={inputId}
			bind:value
			oninput={() => triggerDebouncedSearch(value)}
			onfocus={() => {
				if (results.length > 0 || searching) dropdownOpen = true;
			}}
			type="text"
			autocomplete="off"
			placeholder="Search songs or paste a URL..."
			disabled={loading}
			class="w-full rounded-full bg-elevated hover:bg-highlight/80 focus:bg-elevated border border-subtle focus:border-brand text-sm text-ink placeholder:text-ink-muted py-2.5 ps-10 pe-24 outline-none transition-colors disabled:opacity-60"
		/>

		<div class="absolute inset-y-0 end-0 flex items-center pe-2 gap-1">
			{#if !value}
				<span class="pointer-events-none opacity-80 group-focus-within:opacity-0 transition-opacity flex items-center gap-0.5 pe-1.5">
					<kbd class="kbd-pill">Ctrl</kbd>
					<kbd class="kbd-pill">Q</kbd>
				</span>
			{:else}
				<button
					type="button"
					onclick={clearInput}
					aria-label="Clear search"
					class="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-highlight transition-colors cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
					</svg>
				</button>
			{/if}

			<button
				type="submit"
				disabled={loading || !value.trim()}
				aria-label="Add track to queue"
				class="flex h-7 px-3 items-center justify-center rounded-full bg-brand hover:bg-brand-hover text-brand-ink text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
			>
				{loading ? '...' : 'Add'}
			</button>
		</div>
	</form>

	{#if dropdownOpen && (searching || results.length > 0 || searchError)}
		<div
			transition:scale={{ duration: 140, start: 0.98 }}
			class="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-subtle bg-overlay shadow-2xl overflow-hidden max-h-[420px] flex flex-col"
		>
			{#if searching}
				<div class="p-3 space-y-2">
					{#each Array(4) as _, i (i)}
						<div class="flex items-center gap-3 p-1.5 animate-pulse">
							<div class="h-10 w-10 rounded-lg bg-highlight shrink-0"></div>
							<div class="flex-1 space-y-1.5">
								<div class="h-3.5 w-2/3 rounded-full bg-highlight"></div>
								<div class="h-2.5 w-1/3 rounded-full bg-highlight"></div>
							</div>
						</div>
					{/each}
				</div>
			{:else if results.length > 0}
				<div class="overflow-y-auto p-1.5 space-y-0.5">
					{#if loadType === 'playlist' && playlistInfo}
						<button
							type="button"
							onclick={() => pickTrack(value.trim())}
							class="w-full flex items-center justify-between gap-3 rounded-xl bg-brand-soft hover:bg-brand/25 px-3 py-2.5 text-start transition-colors cursor-pointer mb-1"
						>
							<div class="min-w-0">
								<div class="text-xs font-semibold uppercase tracking-wider text-brand">
									Playlist · {playlistInfo.trackCount} tracks
								</div>
								<div class="text-sm font-bold text-ink truncate">
									{playlistInfo.name}
								</div>
							</div>
							<span class="shrink-0 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-brand-ink">
								Queue all
							</span>
						</button>
					{/if}

					{#each results as track, i (`${track.uri}-${i}`)}
						<button
							type="button"
							onclick={() => pickTrack(track.uri || `${track.title} ${track.author}`)}
							class="group w-full flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-highlight text-start transition-colors cursor-pointer"
						>
							<div class="h-10 w-10 rounded-lg overflow-hidden bg-elevated border border-subtle shrink-0 flex items-center justify-center">
								{#if track.artworkUrl}
									<img
										src={track.artworkUrl}
										alt={track.title}
										class="h-full w-full object-cover"
									/>
								{:else}
									<svg class="w-4 h-4 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
										<path stroke-linecap="round" stroke-linejoin="round" d="M9 18V5l12-2v13" />
										<circle cx="6" cy="18" r="3" />
										<circle cx="18" cy="16" r="3" />
									</svg>
								{/if}
							</div>

							<div class="min-w-0 flex-1">
								<div class="text-sm font-semibold text-ink truncate group-hover:text-brand transition-colors">
									{track.title}
								</div>
								<div class="flex items-center gap-1.5 text-xs text-ink-secondary truncate">
									<span class="truncate">{track.author}</span>
									{#if track.sourceName}
										<span class="text-ink-muted">· {track.sourceName}</span>
									{/if}
								</div>
							</div>

							<span class="text-xs text-ink-muted tabular-nums shrink-0">
								{formatTrackDuration(track.length, track.isStream)}
							</span>

							<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-elevated group-hover:bg-brand group-hover:text-brand-ink text-ink-secondary transition-colors">
								<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
									<path stroke-linecap="round" d="M12 5v14M5 12h14" />
								</svg>
							</span>
						</button>
					{/each}
				</div>
			{:else if searchError}
				<div class="px-4 py-5 text-center text-xs text-ink-secondary">
					{searchError}
				</div>
			{/if}
		</div>
	{/if}
</div>

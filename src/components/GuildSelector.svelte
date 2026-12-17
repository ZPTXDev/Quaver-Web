<script lang="ts">
	import { goto } from '$app/navigation';
	import { AudioLines } from '$components/icons';
	import {
		getGuildIconURL,
		getInitials,
		lazy,
		scrollChildIntoView,
		type WebGuild
	} from '$lib/util';
	import { onMount } from 'svelte';
	import { fade, scale } from 'svelte/transition';

	let {
		guilds,
		currentGuildId = '',
		open = $bindable(false)
	}: {
		guilds: WebGuild[];
		currentGuildId?: string;
		open?: boolean;
	} = $props();

	let searchInput: HTMLInputElement | null = $state(null);
	let listContainer: HTMLDivElement | null = $state(null);
	let value = $state('');
	let focused = $state('');

	let filteredGuilds = $derived(
		guilds
			.toSorted((a: WebGuild, b: WebGuild) => {
				if (!a.idle && b.idle) return -1;
				if (a.idle && !b.idle) return 1;
				return a.name.localeCompare(b.name);
			})
			.filter(
				(guild: WebGuild) =>
					guild.botInGuild && guild.name.toLowerCase().includes(value.toLowerCase())
			)
	);

	function reset() {
		value = '';
		open = false;
		focused = '';
	}

	function setFocused(guildId: string) {
		focused = guildId;
	}

	function arrowFocusChange(guildId: string) {
		setFocused(guildId);
		const guildElement = document.getElementById(`guild-${guildId}`);
		if (!listContainer || !guildElement) return;
		scrollChildIntoView(listContainer, guildElement, 'nearest');
	}

	function onClickEvent(e: MouseEvent, guildId: string) {
		if (currentGuildId === guildId) {
			e.preventDefault();
		}
		reset();
	}

	$effect(() => {
		if (filteredGuilds.length > 0 && focused === '') {
			focused = filteredGuilds[0].id;
		}
		if (value && !filteredGuilds.some((guild: WebGuild) => guild.id === focused)) {
			focused = filteredGuilds[0]?.id || '';
		}
		if (open && searchInput) {
			searchInput.focus();
		}
	});

	onMount(() => {
		const handleKeydown = (event: KeyboardEvent) => {
			if (!open) return;
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				const currentIndex = filteredGuilds.findIndex((guild: WebGuild) => guild.id === focused);
				if (currentIndex < filteredGuilds.length - 1) {
					arrowFocusChange(filteredGuilds[currentIndex + 1].id);
				}
			} else if (event.key === 'ArrowUp') {
				event.preventDefault();
				const currentIndex = filteredGuilds.findIndex((guild: WebGuild) => guild.id === focused);
				if (currentIndex > 0) {
					arrowFocusChange(filteredGuilds[currentIndex - 1].id);
				}
			} else if (event.key === 'Enter' && focused) {
				event.preventDefault();
				const target = focused;
				reset();
				if (target === currentGuildId) return;
				goto(`/guild/${target}`);
			} else if (event.key === 'Escape') {
				event.preventDefault();
				reset();
			}
		};

		document.addEventListener('keydown', handleKeydown);
		return () => {
			document.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

{#if open}
	<div
		role="button"
		tabindex="-1"
		aria-label="Close server switcher"
		transition:fade={{ duration: 160 }}
		class="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm"
		onclick={reset}
		onkeydown={(e) => e.key === 'Escape' && reset()}
	></div>

	<div
		role="dialog"
		aria-label="Switch Discord server"
		transition:scale={{ duration: 160, start: 0.96 }}
		class="fixed top-[14vh] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-subtle bg-overlay shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
	>
		<div class="relative flex items-center border-b border-subtle px-4">
			<svg class="w-5 h-5 text-ink-muted shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="11" cy="11" r="7" />
				<path stroke-linecap="round" d="M20 20l-3.5-3.5" />
			</svg>
			<input
				id="selectorsearch"
				bind:this={searchInput}
				bind:value
				type="text"
				placeholder="Jump to a server..."
				class="w-full bg-transparent px-3 py-4 text-base text-ink placeholder:text-ink-muted outline-none border-0 focus:ring-0"
			/>
			{#if value}
				<button
					type="button"
					onclick={() => (value = '')}
					class="p-1 text-ink-muted hover:text-ink cursor-pointer"
					aria-label="Clear search"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
					</svg>
				</button>
			{:else}
				<kbd class="kbd-pill">ESC</kbd>
			{/if}
		</div>

		<div
			bind:this={listContainer}
			id="guildcontainer"
			class="flex-1 overflow-y-auto p-2 space-y-0.5"
		>
			{#if filteredGuilds.length === 0}
				<div class="flex flex-col items-center justify-center py-12 text-center px-4">
					<span class="font-display text-base font-semibold text-ink">No matching servers</span>
					{#if currentGuildId}
						<span class="mt-1 text-xs text-ink-secondary">
							Check your full server list in the
							<a href="/dashboard" onclick={reset} class="text-brand hover:underline font-medium">
								dashboard
							</a>
						</span>
					{/if}
				</div>
			{:else}
				{#each filteredGuilds as guild (guild.id)}
					{@const isCurrent = guild.id === currentGuildId}
					{@const isFocused = guild.id === focused}
					<a
						id="guild-{guild.id}"
						href={`/guild/${guild.id}`}
						class="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors {isFocused
							? 'bg-highlight'
							: 'hover:bg-elevated'}"
						onmouseover={() => setFocused(guild.id)}
						onfocus={() => setFocused(guild.id)}
						onclick={(e) => onClickEvent(e, guild.id)}
					>
						<div class="h-9 w-9 shrink-0 rounded-xl overflow-hidden bg-elevated border border-subtle flex items-center justify-center">
							{#if guild.icon}
								{#key guild.icon}
									<img
										src=""
										use:lazy={getGuildIconURL(guild)}
										alt={guild.name}
										class="pointer-events-none h-full w-full opacity-0 transition-opacity object-cover"
									/>
								{/key}
							{:else}
								<span class="font-display text-xs font-bold text-ink-secondary">
									{getInitials(guild.name)}
								</span>
							{/if}
						</div>

						<div class="min-w-0 flex-1">
							<div class="flex items-center gap-2">
								<span class="truncate text-sm font-semibold text-ink">{guild.name}</span>
								{#if isCurrent}
									<span class="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand shrink-0">
										Current
									</span>
								{/if}
							</div>
							{#if !guild.idle && guild.track}
								<div class="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
									<AudioLines size={11} class="text-brand shrink-0" />
									<span class="truncate">{guild.track}</span>
								</div>
							{/if}
						</div>
					</a>
				{/each}
			{/if}
		</div>
	</div>
{/if}
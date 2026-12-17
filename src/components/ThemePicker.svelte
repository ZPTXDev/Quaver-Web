<script lang="ts">
	import {
		setColorMode,
		setTheme,
		THEMES,
		themeState,
		type ColorMode
	} from '$lib/theme.svelte';
	import { onMount } from 'svelte';
	import { scale } from 'svelte/transition';

	let {
		align = 'right',
		compact = false
	}: {
		align?: 'left' | 'right';
		compact?: boolean;
	} = $props();

	let open = $state(false);
	let wrapperEl: HTMLDivElement | null = $state(null);

	const modes: { id: ColorMode; label: string }[] = [
		{ id: 'dark', label: 'Dark' },
		{ id: 'light', label: 'Light' },
		{ id: 'system', label: 'System' }
	];

	let activeThemeObj = $derived(THEMES.find((t) => t.id === themeState.theme) ?? THEMES[0]);

	function handleWindowClick(event: MouseEvent) {
		if (!open || !wrapperEl) return;
		if (!wrapperEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') {
			open = false;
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

<div bind:this={wrapperEl} class="relative">
	<button
		id="theme-picker-button"
		type="button"
		aria-haspopup="true"
		aria-expanded={open}
		aria-label="Appearance and themes"
		onclick={() => (open = !open)}
		class="inline-flex items-center gap-2 rounded-full border border-subtle bg-elevated hover:bg-highlight text-ink transition-colors cursor-pointer {compact
			? 'h-9 w-9 justify-center'
			: 'h-9 px-3 text-xs font-medium'}"
	>
		<span
			class="h-3.5 w-3.5 rounded-full shrink-0 ring-2 ring-white/15"
			style="background-color: {themeState.resolvedDark
				? activeThemeObj.accentDark
				: activeThemeObj.accentLight};"
		></span>
		{#if !compact}
			<span class="hidden sm:inline">{activeThemeObj.name}</span>
		{/if}
	</button>

	{#if open}
		<div
			transition:scale={{ duration: 150, start: 0.96 }}
			role="dialog"
			aria-label="Theme settings"
			class="absolute top-full mt-2 {align === 'right'
				? 'right-0'
				: 'left-0'} z-50 w-[344px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-subtle bg-overlay p-4 shadow-2xl"
		>
			<div class="flex items-center justify-between mb-3">
				<span class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
					Appearance
				</span>
				<span class="text-[11px] text-ink-muted">
					{activeThemeObj.name}
				</span>
			</div>

			<div class="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1 border border-subtle mb-4">
				{#each modes as item (item.id)}
					<button
						type="button"
						onclick={() => setColorMode(item.id)}
						class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer {themeState.mode ===
						item.id
							? 'bg-elevated text-ink shadow-sm'
							: 'text-ink-secondary hover:text-ink'}"
					>
						{#if item.id === 'dark'}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
							</svg>
						{:else if item.id === 'light'}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<circle cx="12" cy="12" r="4" />
								<path stroke-linecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
							</svg>
						{:else}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<rect x="2" y="3" width="20" height="14" rx="2" />
								<path stroke-linecap="round" d="M8 21h8m-4-4v4" />
							</svg>
						{/if}
						<span>{item.label}</span>
					</button>
				{/each}
			</div>

			<div class="mb-2">
				<span class="text-xs font-semibold uppercase tracking-wider text-ink-muted">
					Color Theme
				</span>
			</div>

			<div class="grid grid-cols-2 gap-2">
				{#each THEMES as item (item.id)}
					{@const isSelected = themeState.theme === item.id}
					{@const swatchAccent = themeState.resolvedDark ? item.accentDark : item.accentLight}
					{@const swatchSurface = themeState.resolvedDark ? item.surfaceDark : item.surfaceLight}
					<button
						type="button"
						data-theme-option={item.id}
						onclick={() => setTheme(item.id)}
						class="group flex items-center gap-2.5 rounded-xl p-2 text-start border transition-all cursor-pointer {isSelected
							? 'border-brand bg-brand-soft'
							: 'border-subtle bg-elevated/70 hover:bg-highlight'}"
					>
						<span
							class="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-subtle overflow-hidden"
							style="background-color: {swatchSurface};"
						>
							<span
								class="h-3.5 w-3.5 rounded-full shadow-sm transition-transform group-hover:scale-110"
								style="background-color: {swatchAccent};"
							></span>
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-xs font-semibold text-ink truncate">
								{item.name}
							</span>
							<span class="block text-[10px] text-ink-muted truncate">
								{item.tagline}
							</span>
						</span>
					</button>
				{/each}
			</div>
		</div>
	{/if}
</div>

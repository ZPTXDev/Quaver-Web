<script lang="ts">
	import { Icon } from '$components';
	import {
		setColorMode,
		setTheme,
		THEMES,
		themeState,
		type ColorMode
	} from '$lib/theme.svelte';
	import type { JiggiconName } from '$lib/jiggicons';
	import { onMount } from 'svelte';
	import { scale } from 'svelte/transition';

	let {
		embedded = false
	}: {
		embedded?: boolean;
	} = $props();

	let open = $state(false);
	let wrapper: HTMLDivElement | null = $state(null);

	const modes: { id: ColorMode; label: string; icon: JiggiconName }[] = [
		{ id: 'dark', label: 'Dark', icon: 'weather-moon' },
		{ id: 'light', label: 'Light', icon: 'weather-sunny' },
		{ id: 'system', label: 'System', icon: 'laptop' }
	];

	let activeTheme = $derived(THEMES.find((t) => t.id === themeState.theme) ?? THEMES[0]);

	function handleWindowClick(event: MouseEvent) {
		if (!open || !wrapper) return;
		if (!wrapper.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') {
			open = false;
		}
	}

	onMount(() => {
		if (embedded) return;
		window.addEventListener('click', handleWindowClick);
		window.addEventListener('keydown', handleKeydown);
		return () => {
			window.removeEventListener('click', handleWindowClick);
			window.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

{#snippet pickerContent()}
	<div class="flex flex-col gap-3">
		<div>
			<div class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
				Appearance
			</div>
			<div class="grid grid-cols-3 gap-1 rounded-xl bg-base p-1 border border-subtle">
				{#each modes as mode (mode.id)}
					<button
						type="button"
						onclick={() => setColorMode(mode.id)}
						class="flex items-center justify-center gap-1 rounded-lg py-1.5 px-2 text-xs font-medium transition-all cursor-pointer {themeState.mode ===
						mode.id
							? 'bg-elevated text-ink shadow-sm ring-1 ring-inset ring-black/10 dark:ring-white/10'
							: 'text-ink-secondary hover:text-ink'}"
					>
						<Icon name={mode.icon} size={14} />
						<span>{mode.label}</span>
					</button>
				{/each}
			</div>
		</div>

		<div>
			<div class="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
				Color Theme
			</div>
			<div class="grid grid-cols-2 gap-1.5">
				{#each THEMES as theme (theme.id)}
					{@const selected = themeState.theme === theme.id}
					{@const swatch = themeState.resolvedDark ? theme.accentDark : theme.accentLight}
					<button
						type="button"
						onclick={() => setTheme(theme.id)}
						class="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-all cursor-pointer border {selected
							? 'border-brand bg-brand-soft'
							: 'border-subtle bg-base/70 hover:bg-highlight'}"
					>
						<span
							class="h-4 w-4 rounded-full shrink-0 flex items-center justify-center shadow-sm ring-1 ring-inset ring-black/15 dark:ring-white/15"
							style="background-color: {swatch};"
						>
							{#if selected}
								<Icon
									name="checkmark"
									size={11}
									class={theme.id === 'monochrome' && themeState.resolvedDark
										? 'text-zinc-900'
										: 'text-white'}
								/>
							{/if}
						</span>
						<span class="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
							{theme.name}
						</span>
					</button>
				{/each}
			</div>
		</div>
	</div>
{/snippet}

{#if embedded}
	<div class="px-2.5 py-2">
		{@render pickerContent()}
	</div>
{:else}
	<div bind:this={wrapper} class="relative">
		<button
			type="button"
			onclick={() => (open = !open)}
			aria-haspopup="true"
			aria-expanded={open}
			aria-label="Appearance and color theme"
			title="Theme & appearance"
			class="flex items-center gap-2 h-9 px-2.5 sm:px-3 rounded-full bg-elevated hover:bg-highlight border border-subtle text-ink transition-colors cursor-pointer"
		>
			<span
				class="h-3.5 w-3.5 rounded-full ring-2 ring-white/15 shrink-0"
				style="background-color: {themeState.resolvedDark
					? activeTheme.accentDark
					: activeTheme.accentLight};"
			></span>
			<span class="hidden md:inline text-xs font-medium text-ink-secondary">
				{activeTheme.name}
			</span>
		</button>

		{#if open}
			<div
				transition:scale={{ duration: 150, start: 0.96 }}
				role="dialog"
				aria-label="Theme settings"
				class="absolute right-0 top-full mt-2 z-50 w-72 rounded-2xl border border-subtle bg-overlay p-4 shadow-2xl"
			>
				{@render pickerContent()}
			</div>
		{/if}
	</div>
{/if}

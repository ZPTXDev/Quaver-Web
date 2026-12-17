<script lang="ts">
	import { dismissVersionNotice, state as states } from '$lib/states.svelte';
	import { checkQuaverCompatibility } from '$lib/version';
	import { slide } from 'svelte/transition';

	let { class: className = '' }: { class?: string } = $props();

	let compatibility = $derived(
		states.serverVersion
			? checkQuaverCompatibility(states.serverVersion, states.serverCapabilities)
			: null
	);

	let visible = $derived(
		Boolean(
			compatibility &&
				compatibility.status !== 'compatible' &&
				(!compatibility.dismissible || states.versionDismissedFor !== states.serverVersion)
		)
	);

	let isCritical = $derived(compatibility?.status === 'outdated-critical');
</script>

{#if visible && compatibility}
	<div transition:slide={{ duration: 180 }} class={className}>
		<div
			role={isCritical ? 'alert' : 'status'}
			class="flex items-start sm:items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-xs sm:text-sm backdrop-blur-sm {isCritical
				? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-200'
				: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200'}"
		>
			<div class="flex items-start sm:items-center gap-2.5 min-w-0">
				<span
					class="mt-0.5 sm:mt-0 shrink-0 {isCritical
						? 'text-rose-500 dark:text-rose-400'
						: 'text-amber-500 dark:text-amber-400'}"
				>
					{#if isCritical}
						<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
							/>
						</svg>
					{:else}
						<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="9" />
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 8h.01M11 12h1v4h1" />
						</svg>
					{/if}
				</span>

				<div class="min-w-0 leading-snug">
					<span class="font-semibold">{compatibility.title}.</span>
					<span class="opacity-90 ms-1">{compatibility.message}</span>
				</div>
			</div>

			{#if compatibility.dismissible}
				<button
					type="button"
					onclick={dismissVersionNotice}
					aria-label="Dismiss version notice"
					class="shrink-0 rounded-lg p-1 opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path stroke-linecap="round" d="M18 6L6 18M6 6l12 12" />
					</svg>
				</button>
			{/if}
		</div>
	</div>
{/if}

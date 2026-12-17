<script lang="ts">
	import { env } from '$env/dynamic/public';
	import { AudioLines } from '$components/icons';
	import { getGuildIconURL, getInitials, lazy, type WebGuild } from '$lib/util';

	const DISCORD_BASE_URL = `https://discord.com/api/oauth2/authorize?client_id=${env.PUBLIC_DISCORD_CLIENT_ID}&redirect_uri=${location.origin}&response_type=code&scope=applications.commands%20bot&permissions=3459072`;

	let {
		guilds,
		currentGuildId,
		collapsed = $bindable(false),
		onOpenSwitcher
	}: {
		guilds: WebGuild[];
		currentGuildId: string;
		collapsed?: boolean;
		onOpenSwitcher: () => void;
	} = $props();

	let botGuilds = $derived(
		guilds
			.filter((g) => g.botInGuild)
			.toSorted((a, b) => {
				if (!a.idle && b.idle) return -1;
				if (a.idle && !b.idle) return 1;
				return a.name.localeCompare(b.name);
			})
	);
</script>

<aside
	aria-label="Your servers"
	class="hidden lg:flex flex-col surface-panel shrink-0 overflow-hidden transition-all duration-200 {collapsed
		? 'w-[76px]'
		: 'w-60 xl:w-64'}"
>
	<!-- Sidebar Header -->
	<div class="flex items-center {collapsed ? 'justify-center' : 'justify-between'} px-3 py-3.5 border-b border-subtle shrink-0">
		<button
			type="button"
			onclick={() => (collapsed = !collapsed)}
			title={collapsed ? 'Expand server library' : 'Collapse server library'}
			aria-label={collapsed ? 'Expand server library' : 'Collapse server library'}
			class="flex items-center gap-2.5 text-ink-secondary hover:text-ink transition-colors cursor-pointer min-w-0"
		>
			<svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h10M4 18h16" />
			</svg>
			{#if !collapsed}
				<span class="font-display text-sm font-bold tracking-tight truncate">Your Servers</span>
			{/if}
		</button>

		{#if !collapsed}
			<button
				type="button"
				onclick={onOpenSwitcher}
				title="Quick switch (Ctrl+K)"
				aria-label="Quick switch server"
				class="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-highlight transition-colors cursor-pointer shrink-0"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<circle cx="11" cy="11" r="7" />
					<path stroke-linecap="round" d="M20 20l-3.5-3.5" />
				</svg>
			</button>
		{/if}
	</div>

	<!-- Server List -->
	<nav class="flex-1 overflow-y-auto p-2 space-y-1">
		{#each botGuilds as item (item.id)}
			{@const isActive = item.id === currentGuildId}
			<a
				href={`/guild/${item.id}`}
				title={collapsed ? item.name : undefined}
				class="group relative flex items-center {collapsed
					? 'justify-center p-1.5'
					: 'gap-3 px-2.5 py-2'} rounded-xl transition-colors {isActive
					? 'bg-highlight text-ink'
					: 'text-ink-secondary hover:bg-elevated hover:text-ink'}"
			>
				{#if isActive}
					<span
						aria-hidden="true"
						class="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full bg-brand"
					></span>
				{/if}

				<div class="relative h-10 w-10 shrink-0 rounded-xl overflow-hidden bg-elevated border border-subtle flex items-center justify-center">
					{#if item.icon}
						{#key item.icon}
							<img
								src=""
								use:lazy={getGuildIconURL(item)}
								alt={item.name}
								class="h-full w-full object-cover opacity-0 transition-opacity duration-200 drag-none"
							/>
						{/key}
					{:else}
						<span class="font-display text-xs font-bold text-ink-secondary">
							{getInitials(item.name)}
						</span>
					{/if}
					{#if !item.idle}
						<span
							class="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-live ring-2 ring-base"
						></span>
					{/if}
				</div>

				{#if !collapsed}
					<div class="min-w-0 flex-1">
						<div class="truncate text-sm font-semibold {isActive ? 'text-ink' : ''}">
							{item.name}
						</div>
						<div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-muted truncate">
							{#if !item.idle && item.track}
								<AudioLines size={11} class="text-brand shrink-0" />
								<span class="truncate text-ink-secondary">{item.track}</span>
							{:else}
								<span>Idle</span>
							{/if}
						</div>
					</div>
				{/if}
			</a>
		{/each}
	</nav>

	<!-- Footer Invite Action -->
	<div class="p-2 border-t border-subtle shrink-0">
		<a
			href={DISCORD_BASE_URL}
			target="_blank"
			rel="noopener noreferrer"
			title="Add Quaver to another server"
			class="flex items-center {collapsed
				? 'justify-center p-2.5'
				: 'gap-2.5 px-3 py-2'} rounded-xl text-xs font-semibold text-ink-secondary hover:text-ink hover:bg-elevated transition-colors"
		>
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" d="M12 5v14M5 12h14" />
			</svg>
			{#if !collapsed}
				<span class="truncate">Add to server</span>
			{/if}
		</a>
	</div>
</aside>

<script lang="ts">
	import { env } from '$env/dynamic/public';
	import { Icon } from '$components';
	import { getGuildBannerURL, getGuildIconURL, getInitials, type WebGuild } from '$lib/util';

	const DISCORD_BASE_URL = `https://discord.com/api/oauth2/authorize?client_id=${env.PUBLIC_DISCORD_CLIENT_ID}&redirect_uri=${location.origin}&response_type=code&scope=applications.commands%20bot&permissions=3459072`;

	let {
		guild,
		loading = false,
		variant = 'grid'
	}: {
		guild?: WebGuild;
		loading?: boolean;
		variant?: 'grid' | 'compact';
	} = $props();

	let iconLoaded = $state(false);
	let bannerLoaded = $state(false);
	let activeInstanceCount = $derived(
		guild?.instances?.filter((instance) => !instance.idle).length ?? 0
	);

	function getGuildURL(target?: WebGuild): string {
		if (!target) return DISCORD_BASE_URL;
		if (target.botInGuild) return `/guild/${target.id}`;
		return `${DISCORD_BASE_URL}&guild_id=${target.id}`;
	}

	function lazyLoad(image: HTMLImageElement, opts: { src: string; onLoad: () => void }) {
		if (!opts.src) return { destroy() {} };
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0].isIntersecting) {
					image.src = opts.src;
					if (image.complete && image.naturalWidth > 0) {
						opts.onLoad();
					} else {
						image.addEventListener('load', opts.onLoad, { once: true });
					}
					observer.disconnect();
				}
			},
			{ root: null, rootMargin: '80px', threshold: 0 }
		);
		observer.observe(image);

		return {
			destroy() {
				observer.disconnect();
				image.removeEventListener('load', opts.onLoad);
			}
		};
	}
</script>

{#if loading}
	{#if variant === 'compact'}
		<div class="flex items-center gap-3 rounded-xl bg-elevated/80 border border-subtle p-2 animate-pulse">
			<div class="h-14 w-14 rounded-lg bg-highlight shrink-0"></div>
			<div class="flex-1 space-y-2 pe-2">
				<div class="h-4 w-2/3 rounded-full bg-highlight"></div>
				<div class="h-3 w-1/2 rounded-full bg-highlight"></div>
			</div>
		</div>
	{:else}
		<div class="flex flex-col gap-3 rounded-2xl bg-elevated/60 border border-subtle p-3.5 animate-pulse">
			<div class="aspect-square w-full rounded-xl bg-highlight"></div>
			<div class="space-y-2">
				<div class="h-4 w-3/4 rounded-full bg-highlight"></div>
				<div class="h-3 w-1/2 rounded-full bg-highlight"></div>
			</div>
		</div>
	{/if}
{:else if variant === 'compact' && guild}
	<a
		href={getGuildURL(guild)}
		class="group relative flex items-center gap-3.5 rounded-xl bg-elevated/85 hover:bg-highlight border border-subtle overflow-hidden pr-4 transition-all duration-200"
	>
		<div class="relative h-16 w-16 shrink-0 bg-highlight overflow-hidden flex items-center justify-center">
			{#if guild.icon}
				{#key guild.icon}
					<img
						draggable="false"
						src=""
						use:lazyLoad={{ src: getGuildIconURL(guild), onLoad: () => (iconLoaded = true) }}
						alt={guild.name}
						class="h-full w-full object-cover drag-none transition-opacity duration-300 {iconLoaded
							? 'opacity-100'
							: 'opacity-0'}"
					/>
				{/key}
			{:else}
				<span class="font-display text-lg font-bold text-ink-secondary">
					{getInitials(guild.name)}
				</span>
			{/if}
		</div>

		<div class="min-w-0 flex-1 py-2">
			<div class="flex items-center gap-2">
				<span class="font-display text-sm font-bold text-ink truncate">
					{guild.name}
				</span>
				{#if activeInstanceCount > 1}
					<span class="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand">
						{activeInstanceCount} active
					</span>
				{/if}
			</div>
			{#if guild.track}
				<div class="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
					<Icon name="waveform" size={13} class="text-brand shrink-0" />
					<span class="truncate">{guild.track}</span>
				</div>
			{/if}
		</div>

		<span
			class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-ink shadow-lg opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
		>
			<Icon name="play" variant="solid" size={18} />
		</span>
	</a>
{:else}
	<a
		href={getGuildURL(guild)}
		class="group flex flex-col gap-3 rounded-2xl bg-elevated/55 hover:bg-highlight/90 border border-subtle p-3.5 transition-all duration-200 hover:-translate-y-0.5"
	>
		<div class="relative aspect-square w-full rounded-xl overflow-hidden bg-highlight flex items-center justify-center">
			{#if guild?.banner || guild?.icon}
				{#if guild.banner}
					{#key guild.banner}
						<img
							draggable="false"
							src=""
							use:lazyLoad={{ src: getGuildBannerURL(guild), onLoad: () => (bannerLoaded = true) }}
							alt=""
							class="pointer-events-none drag-none absolute inset-0 h-full w-full object-cover scale-110 blur-md opacity-40 transition-opacity duration-300 {bannerLoaded
								? 'opacity-40'
								: 'opacity-0'}"
						/>
					{/key}
				{:else if guild.icon}
					{#key guild.icon}
						<img
							draggable="false"
							src=""
							use:lazyLoad={{ src: getGuildIconURL(guild), onLoad: () => (bannerLoaded = true) }}
							alt=""
							class="pointer-events-none drag-none absolute inset-0 h-full w-full object-cover scale-125 blur-xl opacity-30 transition-opacity duration-300 {bannerLoaded
								? 'opacity-30'
								: 'opacity-0'}"
						/>
					{/key}
				{/if}

				{#if guild.icon}
					{#key guild.icon}
						<img
							draggable="false"
							src=""
							use:lazyLoad={{ src: getGuildIconURL(guild), onLoad: () => (iconLoaded = true) }}
							alt={guild.name}
							class="relative z-10 h-20 w-20 sm:h-22 sm:w-22 rounded-2xl object-cover shadow-xl ring-1 ring-white/15 drag-none transition-all duration-300 group-hover:scale-105 {iconLoaded
								? 'opacity-100'
								: 'opacity-0'}"
						/>
					{/key}
				{:else}
					<span class="relative z-10 font-display text-3xl font-bold text-ink">
						{getInitials(guild.name)}
					</span>
				{/if}
			{:else if guild}
				<span class="font-display text-3xl font-bold text-ink-secondary">
					{getInitials(guild.name)}
				</span>
			{:else}
				<div class="flex flex-col items-center justify-center gap-2 text-ink-secondary group-hover:text-brand transition-colors">
					<span class="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-strong group-hover:border-brand">
						<Icon name="add" size={22} />
					</span>
				</div>
			{/if}

			{#if guild?.botInGuild}
				<span
					class="absolute bottom-2.5 right-2.5 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-brand text-brand-ink shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
				>
					<Icon name="play" variant="solid" size={19} />
				</span>
			{/if}
		</div>

		<div class="min-w-0 flex flex-col gap-0.5 px-0.5">
			<span class="font-display text-sm font-bold text-ink truncate">
				{guild?.name ?? 'Add to a server'}
			</span>
			{#if guild?.track}
				<span class="flex items-center gap-1.5 text-xs text-ink-secondary">
					<Icon name="waveform" size={12} class="text-brand shrink-0" />
					<span class="truncate">{guild.track}</span>
				</span>
			{:else if guild && !guild.botInGuild}
				<span class="text-xs text-ink-muted truncate">Invite Quaver</span>
			{:else if guild}
				<span class="text-xs text-ink-muted truncate">Ready to play</span>
			{:else}
				<span class="text-xs text-ink-muted truncate">Invite bot via Discord</span>
			{/if}
		</div>
	</a>
{/if}
<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { recordServerVersion, state } from '$lib/states.svelte';
	import { initTheme } from '$lib/theme.svelte';
	import { fetchVersion } from '$lib/util';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import '../app.css';
	import { LogoLoading } from '$components/icons';

	if (page.url.pathname !== '/') state.manualLoading = true;
	beforeNavigate((navigation) => {
		if (navigation.to?.url.pathname !== navigation.from?.url.pathname) {
			state.manualLoading = true;
		}
	});

	onMount(() => {
		initTheme();

		const refreshServerVersion = async () => {
			const res = await fetchVersion(state.socket);
			if (res?.status === 'success') {
				recordServerVersion(res.version, res.capabilities, res.official);
			}
		};

		if (state.socket.connected) {
			void refreshServerVersion();
		}
		state.socket.on('connect', refreshServerVersion);

		return () => {
			state.socket.off('connect', refreshServerVersion);
		};
	});
</script>

{#if navigating.to || state.manualLoading}
	<div
		out:fade|global={{ duration: 220 }}
		class="fixed inset-0 z-[100] w-full h-screen overflow-hidden bg-canvas flex flex-col items-center justify-center gap-4"
	>
		<div transition:fade|global={{ duration: 200 }} class="w-20">
			<LogoLoading />
		</div>
	</div>
{/if}
<slot />

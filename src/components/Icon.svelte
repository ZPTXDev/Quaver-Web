<script lang="ts">
	import { JIGGICONS, type JiggiconName } from '$lib/jiggicons';
	import {
		bindTrigger,
		play,
		stop,
		toSvg,
		type JiggiconAnimate,
		type JiggiconVariant
	} from 'jiggicons';

	let {
		name,
		variant = 'outline',
		size = 18,
		animate = 'hover',
		sound = false,
		title,
		class: className = ''
	}: {
		name: JiggiconName;
		variant?: JiggiconVariant;
		size?: number | string;
		animate?: JiggiconAnimate | false;
		sound?: boolean;
		title?: string;
		class?: string;
	} = $props();

	let root: HTMLSpanElement | null = $state(null);
	const uid = $props.id();

	let icon = $derived(JIGGICONS[name]);
	let svgHtml = $derived(
		icon
			? toSvg(icon, {
					variant,
					size,
					title,
					uid
				})
			: ''
	);

	$effect(() => {
		const el = root;
		const currentIcon = icon;
		const currentVariant = variant;
		const currentAnimate = animate;
		const currentSound = sound;
		if (!el || !currentIcon) return;

		const unbind = bindTrigger(el, currentAnimate, () => {
			play(el, currentIcon, { variant: currentVariant, sound: currentSound });
		});

		return () => {
			unbind();
			stop(el);
		};
	});
</script>

<span
	bind:this={root}
	class="inline-flex items-center justify-center shrink-0 leading-none {className}"
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html svgHtml}
</span>

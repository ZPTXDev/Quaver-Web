import { browser } from '$app/environment';

export type ThemeId = 'quaver' | 'emerald' | 'ocean' | 'sunset' | 'rose' | 'monochrome';
export type ColorMode = 'dark' | 'light' | 'system';

export type ThemeDefinition = {
	id: ThemeId;
	name: string;
	tagline: string;
	accentDark: string;
	accentLight: string;
	surfaceDark: string;
	surfaceLight: string;
};

export const THEME_STORAGE_KEY = 'quaver-theme';
export const MODE_STORAGE_KEY = 'quaver-color-mode';
export const LEGACY_MODE_KEY = 'color-theme';

export const THEMES: ThemeDefinition[] = [
	{
		id: 'quaver',
		name: 'Quaver',
		tagline: 'Signature orchid',
		accentDark: '#a742f0',
		accentLight: '#9213ec',
		surfaceDark: '#121016',
		surfaceLight: '#f6f3f9'
	},
	{
		id: 'emerald',
		name: 'Emerald',
		tagline: 'Studio green',
		accentDark: '#1ed760',
		accentLight: '#169c46',
		surfaceDark: '#121212',
		surfaceLight: '#f4f6f5'
	},
	{
		id: 'ocean',
		name: 'Midnight Ocean',
		tagline: 'Crisp electric cyan',
		accentDark: '#38bdf8',
		accentLight: '#0284c7',
		surfaceDark: '#0e141b',
		surfaceLight: '#f2f7fb'
	},
	{
		id: 'sunset',
		name: 'Sunset Amber',
		tagline: 'Warm vinyl gold',
		accentDark: '#fb923c',
		accentLight: '#ea580c',
		surfaceDark: '#16110e',
		surfaceLight: '#faf5f0'
	},
	{
		id: 'rose',
		name: 'Rose Quartz',
		tagline: 'Velvet crimson',
		accentDark: '#fb7185',
		accentLight: '#e11d48',
		surfaceDark: '#160f13',
		surfaceLight: '#fbf3f5'
	},
	{
		id: 'monochrome',
		name: 'Monochrome',
		tagline: 'Minimalist studio',
		accentDark: '#f4f4f5',
		accentLight: '#18181b',
		surfaceDark: '#111111',
		surfaceLight: '#f5f5f5'
	}
];

export const VALID_THEME_IDS = new Set<ThemeId>(THEMES.map((t) => t.id));
export const VALID_COLOR_MODES = new Set<ColorMode>(['dark', 'light', 'system']);

export function isThemeId(value: unknown): value is ThemeId {
	return typeof value === 'string' && VALID_THEME_IDS.has(value as ThemeId);
}

export function isColorMode(value: unknown): value is ColorMode {
	return typeof value === 'string' && VALID_COLOR_MODES.has(value as ColorMode);
}

export const themeState = $state<{
	theme: ThemeId;
	mode: ColorMode;
	resolvedDark: boolean;
}>({
	theme: 'quaver',
	mode: 'dark',
	resolvedDark: true
});

let mediaQueryListenerAttached = false;

function computeResolvedDark(mode: ColorMode): boolean {
	if (mode === 'dark') return true;
	if (mode === 'light') return false;
	if (browser && typeof window.matchMedia === 'function') {
		return window.matchMedia('(prefers-color-scheme: dark)').matches;
	}
	return true;
}

export function applyThemeToDocument(theme: ThemeId, mode: ColorMode): boolean {
	const isDark = computeResolvedDark(mode);
	if (browser) {
		const root = document.documentElement;
		root.dataset.theme = theme;
		root.classList.toggle('dark', isDark);
		root.style.colorScheme = isDark ? 'dark' : 'light';
	}
	return isDark;
}

export function initTheme(): void {
	if (!browser) return;
	const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
	const storedMode = localStorage.getItem(MODE_STORAGE_KEY);
	const legacyMode = localStorage.getItem(LEGACY_MODE_KEY);

	const theme: ThemeId = isThemeId(storedTheme) ? storedTheme : 'quaver';
	const mode: ColorMode = isColorMode(storedMode)
		? storedMode
		: isColorMode(legacyMode)
			? legacyMode
			: 'dark';

	themeState.theme = theme;
	themeState.mode = mode;
	themeState.resolvedDark = applyThemeToDocument(theme, mode);

	if (!mediaQueryListenerAttached && typeof window.matchMedia === 'function') {
		mediaQueryListenerAttached = true;
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = () => {
			if (themeState.mode === 'system') {
				themeState.resolvedDark = applyThemeToDocument(themeState.theme, 'system');
			}
		};
		mq.addEventListener?.('change', onChange);
	}
}

export function setTheme(theme: ThemeId): void {
	if (!isThemeId(theme)) return;
	themeState.theme = theme;
	themeState.resolvedDark = applyThemeToDocument(theme, themeState.mode);
	if (browser) {
		localStorage.setItem(THEME_STORAGE_KEY, theme);
	}
}

export function setColorMode(mode: ColorMode): void {
	if (!isColorMode(mode)) return;
	themeState.mode = mode;
	const isDark = applyThemeToDocument(themeState.theme, mode);
	themeState.resolvedDark = isDark;
	if (browser) {
		localStorage.setItem(MODE_STORAGE_KEY, mode);
		localStorage.setItem(LEGACY_MODE_KEY, isDark ? 'dark' : 'light');
	}
}

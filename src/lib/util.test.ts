import { describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import {
	fetchVersion,
	formatSessionAction,
	formatSourceName,
	formatTrackDuration,
	getInstanceLabel,
	getUpdateErrorMessage,
	join,
	parseActivityDetails,
	request,
	searchTracksSocket,
	type WebGuildInstance
} from './util';
import { isColorMode, isThemeId, THEMES } from './theme.svelte';

describe('multi-instance and dashboard web utilities', () => {
	it('formats Discord bot tags cleanly with getInstanceLabel', () => {
		const base: WebGuildInstance = {
			instanceId: 'main',
			botUserId: '1',
			botTag: 'Quaver#0',
			role: 'main',
			idle: true,
			track: '',
			channelId: null,
			channelName: null
		};
		expect(getInstanceLabel(base)).toBe('Quaver');
		expect(getInstanceLabel({ ...base, botTag: 'Quaver#1234' })).toBe('Quaver#1234');
	});

	it('maps multi-instance, feature, and playback update error codes to friendly messages', () => {
		expect(getUpdateErrorMessage('error-channel-mismatch', 'fallback')).toContain(
			'same voice channel'
		);
		expect(getUpdateErrorMessage('error-user-not-in-channel', 'fallback')).toContain(
			'join a voice channel'
		);
		expect(getUpdateErrorMessage('error-no-free-instance', 'fallback')).toContain(
			'All Quaver instances'
		);
		expect(getUpdateErrorMessage('error-feature-conflict', 'fallback')).toContain(
			'conflicting mode'
		);
		expect(getUpdateErrorMessage('error-feature-disabled', 'fallback')).toContain('disabled');
		expect(getUpdateErrorMessage('error-feature-not-whitelisted', 'fallback')).toContain('Premium');
		expect(getUpdateErrorMessage('error-unknown-outcome', 'fallback')).toContain('timed out');
		expect(getUpdateErrorMessage('error-unknown', 'fallback')).toBe('fallback');
	});

	it('formats track durations, source names, and session activity labels accurately', () => {
		expect(formatTrackDuration(185_000, false)).toBe('3:05');
		expect(formatTrackDuration(0, true)).toBe('LIVE');
		expect(formatTrackDuration(0, false)).toBe('0:00');
		expect(formatSourceName('deezer')).toBe('Deezer');
		expect(formatSourceName('quavermusic')).toBe('Quaver Music');
		expect(formatSourceName('youtubemusic')).toBe('YouTube Music');
		expect(formatSourceName('spotify')).toBe('Spotify');
		expect(formatSourceName('applemusic')).toBe('Apple Music');
		expect(formatSourceName('custom_source')).toBe('Custom Source');
		expect(formatSessionAction('SKIPTO')).toBe('Jumped to track');
		expect(formatSessionAction('QUEUE_MOVE')).toBe('Reordered queue');
		expect(formatSessionAction('QUEUE_FINISH')).toBe('Queue finished');
		expect(formatSessionAction('CUSTOM_EVENT')).toBe('Custom event');
	});

	it('parses markdown links and inline code in activity details safely', () => {
		const tokens = parseActivityDetails(
			'Added [MAX, HUH YUNJIN - STUPID IN LOVE](https://musicbrainz.org/recording/c46938c9-6ccc-4d5d-b687-6280f56513f7) via `quavermusic`'
		);
		expect(tokens).toEqual([
			{ type: 'text', value: 'Added ' },
			{
				type: 'link',
				label: 'MAX, HUH YUNJIN - STUPID IN LOVE',
				href: 'https://musicbrainz.org/recording/c46938c9-6ccc-4d5d-b687-6280f56513f7'
			},
			{ type: 'text', value: ' via ' },
			{ type: 'code', value: 'quavermusic' }
		]);

		// Disallows non-http(s) links
		const unsafe = parseActivityDetails('Bad [click](javascript:alert(1))');
		expect(unsafe).toEqual([{ type: 'text', value: 'Bad [click](javascript:alert(1))' }]);
	});

	it('passes optional instanceId on join and request while preserving single-instance args', async () => {
		const emit = vi.fn((_event: string, _args: unknown[], cb: (res: unknown) => void) => {
			cb({
				status: 'success',
				instanceId: 'instance-2',
				response: { ok: true },
				capabilities: ['search', 'skipto']
			});
		});
		const socket = { emit } as unknown as Socket;

		await join(socket, 'g-1');
		expect(emit).toHaveBeenLastCalledWith('join', ['g-1'], expect.any(Function));

		await join(socket, 'g-1', 'instance-2');
		expect(emit).toHaveBeenLastCalledWith('join', ['g-1', 'instance-2'], expect.any(Function));

		await request(socket, 'g-1', 'instances');
		expect(emit).toHaveBeenLastCalledWith('request', ['g-1', 'instances'], expect.any(Function));

		const playerRes = await request(socket, 'g-1', 'player', 'instance-2');
		expect(emit).toHaveBeenLastCalledWith(
			'request',
			['g-1', 'player', 'instance-2'],
			expect.any(Function)
		);
		expect(playerRes.capabilities).toEqual(['search', 'skipto']);
	});

	it('emits search socket requests and resolves track previews or timeout fallback cleanly', async () => {
		const emitSuccess = vi.fn((_event: string, _args: unknown[], cb: (res: unknown) => void) => {
			cb({
				status: 'success',
				loadType: 'search',
				tracks: [
					{
						title: 'Midnight City',
						author: 'M83',
						uri: 'https://example.com/m83',
						artworkUrl: null,
						length: 243000,
						isStream: false,
						sourceName: 'youtube',
						albumName: null
					}
				]
			});
		});
		const res = await searchTracksSocket({ emit: emitSuccess } as unknown as Socket, 'g-1', 'm83');
		expect(emitSuccess).toHaveBeenCalledWith('search', ['g-1', 'm83'], expect.any(Function));
		expect(res.status).toBe('success');
		expect(res.tracks?.[0].title).toBe('Midnight City');

		const emitHang = vi.fn();
		const timeoutRes = await searchTracksSocket(
			{ emit: emitHang } as unknown as Socket,
			'g-1',
			'slow',
			30
		);
		expect(timeoutRes.status).toBe('error-timeout');
	});

	it('queries Quaver version via socket and falls back cleanly on older servers', async () => {
		const emitVersion = vi.fn((_event: string, _args: unknown[], cb: (res: unknown) => void) => {
			cb({
				status: 'success',
				version: '8.0.0-next.150',
				official: true,
				capabilities: ['search', 'skipto', 'move', 'clear', 'disconnect']
			});
		});
		const versionRes = await fetchVersion({ emit: emitVersion } as unknown as Socket);
		expect(emitVersion).toHaveBeenCalledWith('version', [], expect.any(Function));
		expect(versionRes?.version).toBe('8.0.0-next.150');
		expect(versionRes?.capabilities).toHaveLength(5);

		const emitLegacy = vi.fn();
		const legacyRes = await fetchVersion({ emit: emitLegacy } as unknown as Socket, 30);
		expect(legacyRes).toBeNull();
	});

	it('validates supported color themes and appearance modes with Default brand theme first', () => {
		expect(THEMES[0].id).toBe('quaver');
		expect(THEMES[0].name).toBe('Default');
		expect(THEMES.length).toBeGreaterThanOrEqual(6);
		expect(isThemeId('quaver')).toBe(true);
		expect(isThemeId('emerald')).toBe(true);
		expect(isThemeId('invalid-theme')).toBe(false);
		expect(isColorMode('dark')).toBe(true);
		expect(isColorMode('light')).toBe(true);
		expect(isColorMode('system')).toBe(true);
		expect(isColorMode('auto')).toBe(false);
	});
});

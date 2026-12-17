import { describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import {
	getInstanceLabel,
	getUpdateErrorMessage,
	join,
	request,
	type WebGuildInstance
} from './util';

describe('multi-instance web utilities', () => {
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

	it('maps multi-instance and playback update error codes to friendly messages', () => {
		expect(getUpdateErrorMessage('error-channel-mismatch', 'fallback')).toContain(
			'same voice channel'
		);
		expect(getUpdateErrorMessage('error-user-not-in-channel', 'fallback')).toContain(
			'join a voice channel'
		);
		expect(getUpdateErrorMessage('error-no-free-instance', 'fallback')).toContain(
			'All Quaver instances'
		);
		expect(getUpdateErrorMessage('error-unknown', 'fallback')).toBe('fallback');
	});

	it('passes optional instanceId on join and request while preserving single-instance args', async () => {
		const emit = vi.fn((_event: string, _args: unknown[], cb: (res: unknown) => void) => {
			cb({ status: 'success', instanceId: 'instance-2', response: { ok: true } });
		});
		const socket = { emit } as unknown as Socket;

		await join(socket, 'g-1');
		expect(emit).toHaveBeenLastCalledWith('join', ['g-1'], expect.any(Function));

		await join(socket, 'g-1', 'instance-2');
		expect(emit).toHaveBeenLastCalledWith('join', ['g-1', 'instance-2'], expect.any(Function));

		await request(socket, 'g-1', 'instances');
		expect(emit).toHaveBeenLastCalledWith('request', ['g-1', 'instances'], expect.any(Function));

		await request(socket, 'g-1', 'player', 'instance-2');
		expect(emit).toHaveBeenLastCalledWith(
			'request',
			['g-1', 'player', 'instance-2'],
			expect.any(Function)
		);
	});
});

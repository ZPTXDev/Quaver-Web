import { env } from '$env/dynamic/public';
import { io } from 'socket.io-client';

const url = new URL(env.PUBLIC_WEBSOCKET_HOST || 'http://localhost:3000');
export const state = $state({
	manualLoading: false,
	socket: url.pathname === '/' 
		? io(url.origin, {
			reconnection: true,
			reconnectionDelay: 1000,
			reconnectionDelayMax: 5000,
			reconnectionAttempts: Infinity,
		}) 
		: io(url.origin, { 
			path: `${url.pathname}/socket.io`,
			reconnection: true,
			reconnectionDelay: 1000,
			reconnectionDelayMax: 5000,
			reconnectionAttempts: Infinity,
		}),
	connected: false,
	serverVersion: null as string | null,
	serverOfficial: null as boolean | null,
	serverCapabilities: [] as string[],
	versionDismissedFor: null as string | null
});

export function recordServerVersion(
	version?: string | null,
	capabilities?: readonly string[],
	official?: boolean
) {
	if (typeof version === 'string' && version.trim().length > 0) {
		const trimmed = version.trim();
		if (state.serverVersion && state.serverVersion !== trimmed && !capabilities) {
			state.serverCapabilities = [];
		}
		state.serverVersion = trimmed;
	}
	if (Array.isArray(capabilities) && capabilities.length > 0) {
		state.serverCapabilities = [...capabilities];
	}
	if (typeof official === 'boolean') {
		state.serverOfficial = official;
	}
}

export function dismissVersionNotice() {
	state.versionDismissedFor = state.serverVersion;
}


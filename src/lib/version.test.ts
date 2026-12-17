import { describe, expect, it } from 'vitest';
import {
	checkQuaverCompatibility,
	compareSemver,
	FULL_CAPABILITIES,
	isVersionCompatibleForLogin,
	MIN_SUPPORTED_QUAVER_VERSION,
	parseSemver,
	RECOMMENDED_QUAVER_VERSION
} from './version';

describe('Quaver semantic version parsing and compatibility checks', () => {
	it('parses standard, prerelease, v-prefixed, and Quaver unofficial git build strings', () => {
		expect(parseSemver('8.0.0-next.52')).toEqual({
			raw: '8.0.0-next.52',
			core: '8.0.0-next.52',
			major: 8,
			minor: 0,
			patch: 0,
			prerelease: ['next', 52],
			build: null,
			suffix: null
		});

		expect(parseSemver('v8.0.0-staging.4+build.9')).toEqual({
			raw: 'v8.0.0-staging.4+build.9',
			core: '8.0.0-staging.4',
			major: 8,
			minor: 0,
			patch: 0,
			prerelease: ['staging', 4],
			build: 'build.9',
			suffix: null
		});

		expect(parseSemver('8.0.0-next.149 (a943ed9+dirty)')).toEqual({
			raw: '8.0.0-next.149 (a943ed9+dirty)',
			core: '8.0.0-next.149',
			major: 8,
			minor: 0,
			patch: 0,
			prerelease: ['next', 149],
			build: null,
			suffix: 'a943ed9+dirty'
		});

		expect(parseSemver('8.0.0 (nogit)')?.core).toBe('8.0.0');
		expect(parseSemver('')).toBeNull();
		expect(parseSemver('not-a-version')).toBeNull();
	});

	it('orders SemVer prerelease and release channels accurately (next < staging < stable)', () => {
		expect(compareSemver('8.0.0-next.9', '8.0.0-next.52')).toBe(-1);
		expect(compareSemver('8.0.0-next.52', '8.0.0-next.52')).toBe(0);
		expect(compareSemver('8.0.0-next.150', '8.0.0-next.52')).toBe(1);
		expect(compareSemver('8.0.0-next.150', '8.0.0-staging.1')).toBe(-1);
		expect(compareSemver('8.0.0-staging.12', '8.0.0')).toBe(-1);
		expect(compareSemver('8.0.0', '8.0.1-next.1')).toBe(-1);
		expect(compareSemver('8.0.0', '7.9.9')).toBe(1);
		expect(compareSemver('8.0.0-next.149 (abc123)', '8.0.0-next.149')).toBe(0);
	});

	it('classifies outdated-critical, outdated-partial, compatible, newer-major, and unknown versions', () => {
		const criticalOld = checkQuaverCompatibility('7.5.2');
		expect(criticalOld.status).toBe('outdated-critical');
		expect(criticalOld.dismissible).toBe(false);
		expect(criticalOld.message).toContain(MIN_SUPPORTED_QUAVER_VERSION);
		expect(isVersionCompatibleForLogin(criticalOld)).toBe(false);

		const criticalNext = checkQuaverCompatibility('8.0.0-next.15');
		expect(criticalNext.status).toBe('outdated-critical');
		expect(isVersionCompatibleForLogin(criticalNext)).toBe(false);

		const partial = checkQuaverCompatibility('8.0.0-next.52');
		expect(partial.status).toBe('outdated-partial');
		expect(partial.dismissible).toBe(true);
		expect(partial.message).toContain(RECOMMENDED_QUAVER_VERSION);
		expect(isVersionCompatibleForLogin(partial)).toBe(true);

		// Local dev build on 8.0.0-next.149 that advertises full capabilities is fully compatible
		const localDevWithCaps = checkQuaverCompatibility(
			'8.0.0-next.149 (a943ed9+dirty)',
			FULL_CAPABILITIES
		);
		expect(localDevWithCaps.status).toBe('compatible');
		expect(isVersionCompatibleForLogin(localDevWithCaps)).toBe(true);

		expect(checkQuaverCompatibility('8.0.0-next.150').status).toBe('compatible');
		expect(checkQuaverCompatibility('8.0.0-staging.1').status).toBe('compatible');
		expect(checkQuaverCompatibility('8.0.0').status).toBe('compatible');
		expect(checkQuaverCompatibility('8.3.0').status).toBe('compatible');

		const newerMajor = checkQuaverCompatibility('9.0.0-next.1');
		expect(newerMajor.status).toBe('newer-major');
		expect(newerMajor.dismissible).toBe(true);
		expect(isVersionCompatibleForLogin(newerMajor)).toBe(false);

		expect(isVersionCompatibleForLogin(checkQuaverCompatibility('custom-build'))).toBe(true);
		expect(checkQuaverCompatibility('custom-build').status).toBe('unknown');
		expect(checkQuaverCompatibility(null).status).toBe('unknown');
	});
});

export type ParsedSemver = {
	raw: string;
	core: string;
	major: number;
	minor: number;
	patch: number;
	prerelease: (string | number)[];
	build: string | null;
	suffix: string | null;
};

export type VersionCompatibilityStatus =
	| 'compatible'
	| 'outdated-partial'
	| 'outdated-critical'
	| 'newer-major'
	| 'unknown';

export type VersionCompatibility = {
	status: VersionCompatibilityStatus;
	serverVersion: string | null;
	parsed: ParsedSemver | null;
	minSupportedVersion: string;
	recommendedVersion: string;
	maxSupportedMajor: number;
	dismissible: boolean;
	title: string;
	message: string;
};

export const MIN_SUPPORTED_QUAVER_VERSION = '8.0.0-next.16';
export const RECOMMENDED_QUAVER_VERSION = '8.0.0-next.150';
export const MAX_SUPPORTED_QUAVER_MAJOR = 8;
export const FULL_CAPABILITIES = ['search', 'skipto', 'move', 'clear', 'disconnect'] as const;

const SEMVER_REGEX =
	/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/**
 * Parses a Quaver version string into SemVer 2.0.0 components.
 * Supports prerelease channels (e.g. `8.0.0-next.52`, `8.0.0-staging.3`),
 * optional `v` prefix, build metadata, and Quaver's unofficial build suffix
 * such as `8.0.0-next.149 (a943ed9+dirty)` or `8.0.0-next.149 (nogit)`.
 */
export function parseSemver(input: string | null | undefined): ParsedSemver | null {
	if (typeof input !== 'string') return null;
	const trimmed = input.trim();
	if (!trimmed) return null;

	// Strip optional Quaver unofficial suffix like " (a943ed9)" or " (nogit)"
	let semverPart = trimmed;
	let suffix: string | null = null;
	const suffixMatch = trimmed.match(/^([^\s]+)\s+\(([^)]+)\)$/);
	if (suffixMatch) {
		semverPart = suffixMatch[1];
		suffix = suffixMatch[2];
	}

	const match = semverPart.match(SEMVER_REGEX);
	if (!match) return null;

	const major = Number.parseInt(match[1], 10);
	const minor = Number.parseInt(match[2], 10);
	const patch = Number.parseInt(match[3], 10);
	const prereleaseRaw = match[4];
	const build = match[5] ?? null;

	const prerelease: (string | number)[] = prereleaseRaw
		? prereleaseRaw.split('.').map((part) => (/^\d+$/.test(part) ? Number.parseInt(part, 10) : part))
		: [];

	const core = `${major}.${minor}.${patch}${prereleaseRaw ? `-${prereleaseRaw}` : ''}`;

	return {
		raw: trimmed,
		core,
		major,
		minor,
		patch,
		prerelease,
		build,
		suffix
	};
}

/**
 * Compares two SemVer 2.0.0 versions according to official SemVer precedence:
 * - Numeric major/minor/patch comparison
 * - Release version > prerelease version (`8.0.0` > `8.0.0-staging.1` > `8.0.0-next.150` > `8.0.0-next.52`)
 * - Prerelease identifiers compared numerically if both are digits, else lexically;
 *   numeric identifiers have lower precedence than non-numeric identifiers.
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: ParsedSemver | string, b: ParsedSemver | string): number {
	const parsedA = typeof a === 'string' ? parseSemver(a) : a;
	const parsedB = typeof b === 'string' ? parseSemver(b) : b;
	if (!parsedA || !parsedB) {
		throw new Error('Cannot compare invalid semantic version strings');
	}

	if (parsedA.major !== parsedB.major) return parsedA.major < parsedB.major ? -1 : 1;
	if (parsedA.minor !== parsedB.minor) return parsedA.minor < parsedB.minor ? -1 : 1;
	if (parsedA.patch !== parsedB.patch) return parsedA.patch < parsedB.patch ? -1 : 1;

	const preA = parsedA.prerelease;
	const preB = parsedB.prerelease;

	// A version without prerelease has higher precedence than one with prerelease
	if (preA.length === 0 && preB.length === 0) return 0;
	if (preA.length === 0) return 1;
	if (preB.length === 0) return -1;

	const len = Math.max(preA.length, preB.length);
	for (let i = 0; i < len; i++) {
		if (i >= preA.length) return -1;
		if (i >= preB.length) return 1;

		const idA = preA[i];
		const idB = preB[i];
		if (idA === idB) continue;

		const numA = typeof idA === 'number';
		const numB = typeof idB === 'number';
		if (numA && numB) return idA < idB ? -1 : 1;
		if (numA && !numB) return -1;
		if (!numA && numB) return 1;
		return String(idA) < String(idB) ? -1 : 1;
	}

	return 0;
}

export function checkQuaverCompatibility(
	serverVersion: string | null | undefined,
	capabilities: readonly string[] = []
): VersionCompatibility {
	const base = {
		serverVersion: serverVersion ?? null,
		minSupportedVersion: MIN_SUPPORTED_QUAVER_VERSION,
		recommendedVersion: RECOMMENDED_QUAVER_VERSION,
		maxSupportedMajor: MAX_SUPPORTED_QUAVER_MAJOR
	};

	if (!serverVersion) {
		return {
			...base,
			status: 'unknown',
			parsed: null,
			dismissible: true,
			title: 'Unknown Quaver version',
			message: 'Could not determine the connected Quaver server version.'
		};
	}

	const parsed = parseSemver(serverVersion);
	if (!parsed) {
		return {
			...base,
			status: 'unknown',
			parsed: null,
			dismissible: true,
			title: 'Unrecognized Quaver version',
			message: `Connected Quaver reported "${serverVersion}", which could not be validated against semantic versioning.`
		};
	}

	if (parsed.major > MAX_SUPPORTED_QUAVER_MAJOR) {
		return {
			...base,
			status: 'newer-major',
			parsed,
			dismissible: true,
			title: `Quaver v${parsed.core} is newer than expected`,
			message: `This Quaver-Web build targets Quaver v${MAX_SUPPORTED_QUAVER_MAJOR}.x. Some controls or real-time updates may behave unexpectedly until Quaver-Web is updated.`
		};
	}

	if (compareSemver(parsed, MIN_SUPPORTED_QUAVER_VERSION) < 0) {
		return {
			...base,
			status: 'outdated-critical',
			parsed,
			dismissible: false,
			title: `Quaver v${parsed.core} is not supported`,
			message: `Quaver-Web requires Quaver v${MIN_SUPPORTED_QUAVER_VERSION} or newer. Please update your Quaver instance to avoid broken playback controls.`
		};
	}

	const hasAllCapabilities = FULL_CAPABILITIES.every((cap) => capabilities.includes(cap));
	if (!hasAllCapabilities && compareSemver(parsed, RECOMMENDED_QUAVER_VERSION) < 0) {
		return {
			...base,
			status: 'outdated-partial',
			parsed,
			dismissible: true,
			title: `Update Quaver for all dashboard features (v${parsed.core})`,
			message: `Update Quaver to v${RECOMMENDED_QUAVER_VERSION} or newer to unlock live track search previews, queue jump/reordering, clear queue, and voice disconnect.`
		};
	}

	return {
		...base,
		status: 'compatible',
		parsed,
		dismissible: true,
		title: `Quaver v${parsed.core}`,
		message: 'Connected Quaver server is compatible with Quaver-Web.'
	};
}

/**
 * Returns false when the connected Quaver server is fundamentally incompatible
 * with this Quaver-Web build (below minimum supported version or newer major version)
 * and logins should be blocked.
 */
export function isVersionCompatibleForLogin(
	compatibility: VersionCompatibility | null
): boolean {
	if (!compatibility) return true;
	return (
		compatibility.status !== 'outdated-critical' &&
		compatibility.status !== 'newer-major'
	);
}

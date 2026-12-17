import type { JiggiconData } from 'jiggicons';
import add from './add';
import arrowDown from './arrow-down';
import arrowRepeat1 from './arrow-repeat-1';
import arrowRepeatAll from './arrow-repeat-all';
import arrowShuffle from './arrow-shuffle';
import arrowUp from './arrow-up';
import checkmark from './checkmark';
import chevronDown from './chevron-down';
import chevronLeft from './chevron-left';
import chevronRight from './chevron-right';
import chevronUp from './chevron-up';
import clock from './clock';
import deleteIcon from './delete';
import dismiss from './dismiss';
import equalizer from './equalizer';
import filter from './filter';
import headphones from './headphones';
import home from './home';
import info from './info';
import laptop from './laptop';
import more from './more';
import musicLibrary from './music-library';
import musicNote2 from './music-note-2';
import next from './next';
import open from './open';
import palette from './palette';
import panelLeft from './panel-left';
import panelRight from './panel-right';
import pause from './pause';
import play from './play';
import playlist from './playlist';
import playlistPlay from './playlist-play';
import plugDisconnected from './plug-disconnected';
import previous from './previous';
import search from './search';
import server from './server';
import serverMultiple from './server-multiple';
import shield from './shield';
import signOut from './sign-out';
import sleep from './sleep';
import speaker from './speaker';
import speaker1 from './speaker-1';
import speakerMute from './speaker-mute';
import warning from './warning';
import waveform from './waveform';
import waveformText from './waveform-text';
import weatherMoon from './weather-moon';
import weatherSunny from './weather-sunny';

export const JIGGICONS = {
	add,
	'arrow-down': arrowDown,
	'arrow-repeat-1': arrowRepeat1,
	'arrow-repeat-all': arrowRepeatAll,
	'arrow-shuffle': arrowShuffle,
	'arrow-up': arrowUp,
	checkmark,
	'chevron-down': chevronDown,
	'chevron-left': chevronLeft,
	'chevron-right': chevronRight,
	'chevron-up': chevronUp,
	clock,
	delete: deleteIcon,
	dismiss,
	equalizer,
	filter,
	headphones,
	home,
	info,
	laptop,
	more,
	'music-library': musicLibrary,
	'music-note-2': musicNote2,
	next,
	open,
	palette,
	'panel-left': panelLeft,
	'panel-right': panelRight,
	pause,
	play,
	playlist,
	'playlist-play': playlistPlay,
	'plug-disconnected': plugDisconnected,
	previous,
	search,
	server,
	'server-multiple': serverMultiple,
	shield,
	'sign-out': signOut,
	sleep,
	speaker,
	'speaker-1': speaker1,
	'speaker-mute': speakerMute,
	warning,
	waveform,
	'waveform-text': waveformText,
	'weather-moon': weatherMoon,
	'weather-sunny': weatherSunny
} as const satisfies Record<string, JiggiconData>;

export type JiggiconName = keyof typeof JIGGICONS;

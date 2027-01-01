import type { Command } from './command';
import type { Team } from './types';

// Battle cues share a 120 BPM pulse. Each loop has half a second of repeated
// audio at both ends to keep MP3 padding outside the seam. Zero plays once.
const loopSeconds = {
	'kestrel-pass': 0,
	watchtower: 84,
	linebreaker: 88,
	redline: 60,
	victory: 0,
	'last-light': 0,
} as const;
export type Cue = keyof typeof loopSeconds;
type Voice = { cue: Cue; source: AudioBufferSourceNode; gain: GainNode };

export const musicCue = function(command: Command | undefined, outcome: Team | null): Cue {
	if (outcome !== null) return outcome === 0 ? 'victory' : 'last-light';
	if (!command) return 'kestrel-pass';
	const b = command.battle;
	if (b.mode === 'Conquest' ? Math.max(...b.scores) >= 400 : b.deadline - b.time <= 45) return 'redline';
	return command.pilot ? 'linebreaker' : 'watchtower';
};

export const createScore = function(ctx: AudioContext) {
	const bus = ctx.createGain();
	bus.gain.value = 0;
	bus.connect(ctx.destination);
	let level = 0;
	let requested: Cue | undefined;
	let playing: Voice | undefined;
	let beatOrigin: number | undefined;
	let themeFinished = false;

	const volume = function() {
		bus.gain.setTargetAtTime(document.hidden ? 0 : level, ctx.currentTime, .035);
	};
	document.addEventListener('visibilitychange', volume);

	// Keep the two last played tracks for quick handoffs. In-flight requests
	// are shared even if the player visits several other screens while loading.
	const cache = new Map<Cue, AudioBuffer>();
	const loading = new Map<Cue, Promise<AudioBuffer>>();
	const load = function(cue: Cue) {
		const pending = loading.get(cue);
		if (pending) return pending;
		const task = fetch('./music/' + cue + '.mp3')
			.then(function(response) {
				if (!response.ok) throw new Error('Cannot load ' + cue);
				return response.arrayBuffer();
			})
			.then(bytes => ctx.decodeAudioData(bytes))
			.finally(() => loading.delete(cue));
		loading.set(cue, task);
		return task;
	};

	const fadeOut = function() {
		if (!playing) return;
		const now = ctx.currentTime;
		playing.gain.gain.setTargetAtTime(0, now, .16);
		playing.source.stop(now + 1);
		playing = undefined;
	};

	const change = async function(cue: Cue) {
		if (playing?.cue === cue) return;
		const period = loopSeconds[cue];
		// Crossfade within the battle. Leave the previous scene immediately
		// at deployment or debrief, even on a slow connection.
		if (!period || !playing?.source.loop) fadeOut();
		let buffer: AudioBuffer;
		try {
			buffer = cache.get(cue) ?? await load(cue);
		} catch {
			if (requested === cue) fadeOut();
			return;
		}
		if (requested !== cue || playing?.cue === cue) return;
		cache.delete(cue);
		const oldest = cache.keys().next().value;
		if (oldest && cache.size >= 2) cache.delete(oldest);
		cache.set(cue, buffer);
		const source = ctx.createBufferSource(), gain = ctx.createGain();
		source.buffer = buffer;
		source.connect(gain).connect(bus);
		const now = ctx.currentTime;
		let offset = 0;
		if (period) {
			beatOrigin ??= now;
			source.loop = true;
			source.loopStart = .5;
			source.loopEnd = .5 + period;
			offset = .5 + (now - beatOrigin) % period;
		} else {
			source.onended = function() {
				if (playing?.source !== source) return;
				playing = undefined;
				themeFinished = cue === 'kestrel-pass';
			};
		}
		gain.gain.value = 0;
		gain.gain.setTargetAtTime(1, now, period ? .16 : .012);
		fadeOut();
		playing = { cue, source, gain };
		source.start(now, offset);
	};

	return function(cue: Cue, amount: number) {
		if (level !== amount) {
			level = amount;
			volume();
		}
		if (cue !== 'kestrel-pass') themeFinished = false;
		const next = amount ? themeFinished ? 'watchtower' : cue : undefined;
		if (requested === next) return;
		requested = next;
		if (next && !loopSeconds[next]) beatOrigin = undefined;
		if (next) void change(next);
		else fadeOut();
	};
};

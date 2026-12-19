import { createInstruments, type Channel } from './instruments';
import { arrange, type Track } from './score';

export type { Track };
export type Cue = 'menu' | 'launch' | 'gun' | 'hit' | 'kill' | 'burst' | 'catch' | 'salvo' | 'hurt'
	| 'alarm' | 'laser' | 'pickup' | 'bossDown' | 'clear' | 'fail' | 'upgrade' | 'select';

const cooldowns: Partial<Record<Cue, number>> = {
	gun: 0.048, hit: 0.063, catch: 0.042, kill: 0.064, alarm: 0.48, laser: 0.1, hurt: 0.21, pickup: 0.17,
};
const ladder = [0, 2, 4, 7, 9, 12, 14, 16, 19];

const effects = function ({ clip, note }: Channel) {
	const next = new Map<Cue, number>();
	let rung = 0;
	return function (cue: Cue, now: number, key: number) {
		const due = next.get(cue) ?? 0;
		if (due > now) return;
		next.set(cue, now + (cooldowns[cue] ?? 0.035));
		const vary = 0.91 + Math.random() * 0.18;
		const chime = function (steps: readonly number[], gap: number, level: number) {
			steps.forEach(function (offset, i) {
				note('bell', key + offset, now + i * gap, i === steps.length - 1 ? 0.57 : 0.23, level);
			});
		};
		switch (cue) {
			case 'select':
				clip('spark', now, 0.11, 1.7);
				note('keys', key + 12, now, 0.06, 0.12);
				break;
			case 'menu': chime([7, 16], 0.052, 0.18); break;
			case 'upgrade': chime([0, 7, 14, 16, 19, 24], 0.07, 0.19); break;
			case 'pickup': chime([12, 16, 19, 24], 0.063, 0.22); break;
			case 'launch':
				clip('jet', now, 0.71, 1.23, -0.63);
				clip('jet', now + 0.22, 0.64, 0.88, 0.61);
				note('brass', key - 12, now, 0.42, 0.13);
				note('brass', key - 5, now + 0.17, 0.39, 0.12);
				break;
			case 'gun': clip('gun', now, 0.125, vary, -0.24); break;
			case 'hit': clip('spark', now, 0.145, vary, 0.28); break;
			case 'kill': clip('boom', now, 0.32, vary * 1.32, 0.21); break;
			case 'burst':
				clip('charge', now, 0.3);
				clip('jet', now, 0.34, 2.5);
				break;
			case 'catch':
				rung = now - due > 0.36 ? 0 : Math.min(rung + 1, ladder.length - 1);
				note('bell', key + 7 + (ladder[rung] ?? 0), now, 0.16, 0.17, rung % 2 ? 0.31 : -0.31);
				break;
			case 'salvo':
				clip('boom', now, 0.4, 1.9);
				for (let i = 0; i < 4; i++) {
					clip('jet', now + i * 0.062, 0.36, 2.4 - i * 0.23, -0.45 + i * 0.3);
				}
				chime([19, 16, 12, 7], 0.04, 0.15);
				break;
			case 'hurt':
				clip('boom', now, 0.56, 0.96, -0.23);
				clip('beam', now, 0.26, 0.55);
				note('pulse', 43, now, 0.31, 0.23);
				note('pulse', 44, now, 0.29, 0.2);
				break;
			case 'alarm':
				for (const delay of [0, 0.24]) note('pulse', 71, now + delay, 0.125, 0.22);
				break;
			case 'laser': clip('beam', now, 0.33, vary, 0.35); break;
			case 'bossDown':
				clip('boom', now, 0.72, 1.03, 0.56);
				clip('boom', now + 0.22, 0.69, 0.8, -0.45);
				clip('crash', now + 0.46, 0.25, 0.61);
				clip('boom', now + 0.48, 0.89, 0.58);
				break;
			case 'clear':
				clip('crash', now, 0.23);
				chime([0, 7, 9, 12, 16, 19], 0.12, 0.22);
				for (const pitch of [-12, 0, 4, 7, 14]) note('brass', key + pitch, now + 0.6, 1.12, 0.115);
				break;
			case 'fail':
				clip('boom', now, 0.48, 0.74);
				chime([12, 11, 7, 4, -3], 0.23, 0.21);
				for (const pitch of [-15, -8, 0]) note('strings', key + pitch, now + 0.48, 1.6, 0.18);
				break;
		}
	};
};

const mixer = function (ctx: AudioContext, initialMusic: number, initialEffects: number) {
	const makeChannel = createInstruments(ctx);
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -10;
	limiter.knee.value = 6;
	limiter.ratio.value = 9;
	limiter.attack.value = 0.002;
	limiter.release.value = 0.16;
	limiter.connect(ctx.destination);
	const music = ctx.createGain();
	const sounds = ctx.createGain();
	music.gain.value = initialMusic;
	sounds.gain.value = initialEffects;
	music.connect(limiter);
	sounds.connect(limiter);
	const play = effects(makeChannel(sounds, 0.098));
	let base = 60;
	let timer: number | undefined;
	let band: Channel | undefined;

	const stop = function () {
		window.clearInterval(timer);
		timer = undefined;
		band?.fade();
		band = undefined;
	};

	const score = function (track: Track, mission: number) {
		stop();
		if (track === 'silent') return;
		const song = arrange(track, mission);
		base = song.base;
		const voices = makeChannel(music, song.step * 3);
		band = voices;
		let tick = 0;
		let nextTime = ctx.currentTime + 0.025;
		// Schedule on the device clock. A long frame skips expired notes
		// instead of playing the whole backlog in one burst.
		const pump = function () {
			const now = ctx.currentTime;
			if (nextTime < now) {
				const missed = Math.ceil((now - nextTime) / song.step);
				tick += missed;
				nextTime += missed * song.step;
			}
			while (nextTime < now + 0.18) {
				song.play(voices, tick++, nextTime);
				nextTime += song.step;
			}
		};
		pump();
		timer = window.setInterval(pump, 48);
	};

	return {
		play(cue: Cue) { play(cue, ctx.currentTime, base); },
		levels(song: number, sfx: number) {
			music.gain.setTargetAtTime(song, ctx.currentTime, 0.015);
			sounds.gain.setTargetAtTime(sfx, ctx.currentTime, 0.015);
		},
		score,
		stop,
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let output: ReturnType<typeof mixer> | undefined;
	let song = 0.68;
	let sfx = 0.8;
	let track: Track = 'silent';
	let region = 0;
	let paused = false;
	let disposed = false;
	return {
		unlock() {
			if (disposed || typeof AudioContext !== 'function') return;
			try {
				ctx ??= new AudioContext();
				if (!paused && ctx.state !== 'running') void ctx.resume().catch(() => {});
				if (output) return;
				output = mixer(ctx, song, sfx);
				output.score(track, region);
				if (paused) void ctx.suspend().catch(() => {});
			} catch {
				// Playback may be denied. The game remains usable in silence.
			}
		},
		play(cue: Cue) {
			// Gamepads don't grant autoplay permission in every browser.
			// Avoid queuing an entire battle while the context is blocked.
			if (paused || sfx === 0 || !ctx) return;
			if (ctx.state === 'running' || navigator.userActivation?.isActive) output?.play(cue);
		},
		music(next: Track, mission: number) {
			const regional = next === 'flight' || next === 'boss';
			if (track === next && (!regional || region === mission)) return;
			track = next;
			region = mission;
			output?.score(track, region);
		},
		levels(music: number, effects: number) {
			if (music === song && effects === sfx) return;
			song = Math.min(1, Math.max(0, music));
			sfx = Math.min(1, Math.max(0, effects));
			output?.levels(song, sfx);
		},
		suspend(value: boolean) {
			if (value === paused) return;
			paused = value;
			if (ctx) void (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
		},
		dispose() {
			disposed = true;
			output?.stop();
			output = undefined;
			void ctx?.close().catch(() => {});
			ctx = undefined;
		},
	};
};

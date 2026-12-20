import { renderSound, type Cue } from './audio-bank';
import { createScore, type AudioMode } from './audio-score';

export type { Cue, AudioMode };

// Peak level, minimum seconds between retriggers, random detune in cents.
const cues: Record<Cue, readonly [number, number, number]> = {
	move: [.33, .05, 12], select: [.38, .07, 0], back: [.36, .07, 0],
	deploy: [.51, .48, 0], boost: [.46, .14, 60], step: [.19, .12, 135],
	hit: [.2, .062, 230], kill: [.37, .074, 230], hurt: [.57, .15, 32],
	pickup: [.31, .069, 80], rank: [.5, .28, 0], install: [.48, .21, 0],
	warning: [.51, .85, 0], boom: [.46, .29, 120], heal: [.43, .36, 0],
	pulse: [.5, .18, 60], vulcan: [.32, .055, 133], salvo: [.31, .23, 130],
	rocket: [.39, .15, 110], rail: [.46, .17, 86], arc: [.35, .12, 190],
	scatter: [.41, .17, 145], drone: [.22, .08, 155], nova: [.5, .24, 80],
};

const mixer = function (ctx: AudioContext) {
	const bus = function (destination: AudioNode) {
		const node = ctx.createGain();
		node.connect(destination);
		return node;
	};
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -7;
	limiter.ratio.value = 12;
	limiter.attack.value = .003;
	limiter.release.value = .18;
	limiter.knee.value = 6;
	const ceiling = ctx.createWaveShaper();
	ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => .87 * Math.tanh((i - 512) / 512));
	limiter.connect(ceiling).connect(ctx.destination);
	const music = bus(limiter);
	const effects = bus(limiter);
	const action = bus(effects);
	const duck = bus(music);
	const filter = ctx.createBiquadFilter();
	filter.frequency.value = 18000;
	filter.Q.value = -5;
	filter.connect(duck);
	const arrangement = bus(filter);
	type Clip = Parameters<typeof renderSound>[1];
	const buffers = new Map<Clip, AudioBuffer>();
	const sample = function (key: Clip) {
		const buffer = buffers.get(key) ?? renderSound(ctx, key);
		buffers.set(key, buffer);
		return buffer;
	};
	const score = createScore(ctx, arrangement, sample);
	const last = new Map<Cue, number>();
	let enabled = true;
	let density = 0;
	let prior = 0;
	const positions: Partial<Record<Cue, number>> = {
		step: 0, hit: .14, kill: -.14, boom: 0, vulcan: .22, salvo: -.36, rocket: .31,
		rail: -.18, arc: .4, scatter: -.31, drone: .14, nova: 0,
	};
	return {
		mode(next: AudioMode) {
			score.change(next);
			const quiet = next === 'pause' || next === 'draft';
			const now = ctx.currentTime;
			filter.frequency.setTargetAtTime(quiet ? 840 : 18000, now, .058);
			arrangement.gain.setTargetAtTime(quiet ? .46 : 1, now, .056);
			action.gain.setTargetAtTime(quiet ? .02 : 1, now, .035);
		},
		volume(musicLevel: number, fxLevel: number) {
			enabled = fxLevel > 0;
			music.gain.setTargetAtTime(musicLevel, ctx.currentTime, .015);
			effects.gain.setTargetAtTime(fxLevel, ctx.currentTime, .015);
		},
		play(cue: Cue) {
			if (!enabled || document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
			const [level, cooldown, spread] = cues[cue];
			const now = ctx.currentTime;
			if (now - (last.get(cue) ?? -1) < cooldown) return;
			last.set(cue, now);
			const source = ctx.createBufferSource();
			source.buffer = sample(cue);
			source.detune.value = spread * (Math.random() * 2 - 1);
			// Keep the alert, damage and pickup sounds above simultaneous volleys.
			const pan = positions[cue];
			if (pan === undefined) {
				const gain = bus(effects);
				gain.gain.value = level;
				source.connect(gain);
			} else {
				density = density * Math.exp((prior - now) / .36) + level;
				prior = now;
				const gain = bus(action);
				gain.gain.value = level / Math.max(1, density ** .7);
				const panner = ctx.createStereoPanner();
				panner.pan.value = pan;
				source.connect(panner).connect(gain);
			}
			source.start();
			if (cue === 'warning' || cue === 'hurt' || cue === 'rank' || cue === 'deploy') {
				duck.gain.cancelScheduledValues(now);
				duck.gain.setTargetAtTime(.54, now, .014);
				duck.gain.setTargetAtTime(1, now + .25, .12);
			}
		},
		dispose() {
			score.dispose();
			ceiling.disconnect();
		},
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let mix: ReturnType<typeof mixer> | undefined;
	let current: AudioMode = 'title';
	let music = .7;
	let effects = .8;
	let disposed = false;
	let pending = false;
	const unlock = function () {
		if (disposed || document.hidden || typeof AudioContext !== 'function') return;
		try {
			ctx ??= new AudioContext({ latencyHint: 'interactive' });
			if (ctx.state !== 'running' && (!pending || navigator.userActivation?.isActive)) {
				pending = true;
				void ctx.resume().catch(function () {}).finally(function () { pending = false; });
			}
			if (mix) return;
			mix = mixer(ctx);
			mix.volume(music, effects);
			mix.mode(current);
		} catch {
			// An embedding browser may deny Web Audio.
		}
	};
	const visibility = function () {
		if (!ctx) return;
		if (!document.hidden) return unlock();
		void ctx.suspend().then(function () {
			if (!document.hidden) unlock();
		}).catch(function () {});
	};
	document.addEventListener('visibilitychange', visibility);
	window.addEventListener('pointerup', unlock);
	return {
		unlock,
		running() { return ctx?.state === 'running'; },
		mode(next: AudioMode) {
			if (current === next) return;
			current = next;
			mix?.mode(next);
		},
		volume(musicLevel: number, fxLevel: number) {
			music = Math.max(0, Math.min(1, musicLevel));
			effects = Math.max(0, Math.min(1, fxLevel));
			mix?.volume(music, effects);
		},
		play(cue: Cue) { mix?.play(cue); },
		dispose() {
			disposed = true;
			window.removeEventListener('pointerup', unlock);
			document.removeEventListener('visibilitychange', visibility);
			mix?.dispose();
			mix = undefined;
			void ctx?.close().catch(function () {});
			ctx = undefined;
		},
	};
};

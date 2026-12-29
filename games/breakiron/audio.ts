import { weapons } from './arsenal';
import type { Battle, Event } from './battle';
import { distance } from './spatial';

export const createAudio = function () {
	let context: AudioContext | undefined, mix: GainNode, score: GainNode, noise: AudioBuffer;
	let playing = false;
	const track = new Audio('./strike.mp3');
	track.loop = true;
	let effects = .8, music = .45, scene = '';
	const unlock = function () {
		if (!window.AudioContext) return;
		if (!context) {
			context = new AudioContext();
			const limiter = context.createDynamicsCompressor();
			limiter.connect(context.destination);
			mix = context.createGain();
			score = context.createGain();
			mix.gain.value = effects;
			score.gain.value = 0;
			mix.connect(limiter);
			score.connect(limiter);
			context.createMediaElementSource(track).connect(score);
			noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
			const data = noise.getChannelData(0);
			for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
			scene = '';
		}
		if (context.state === 'suspended') void context.resume().catch(() => {});
		if (!playing) {
			playing = true;
			void track.play().catch(function () { playing = false; });
		}
	};
	const update = function (page: string, fx: number, song: number) {
		effects = fx / 10;
		music = song / 10;
		const key = page + '/' + fx + '/' + song + '/' + document.hidden;
		if (key === scene || !context) return;
		scene = key;
		const t = context.currentTime;
		mix.gain.setTargetAtTime(document.hidden ? 0 : effects, t, .03);
		const level = page === 'battle' ? .55 : page === 'pause' ? .15 : .37;
		score.gain.setTargetAtTime(document.hidden ? 0 : music * level, t, .12);
	};
	const sound = function (from: number, to: number, volume: number, duration: number, wave: OscillatorType | 'noise' = 'sine', delay = 0, sustain = 0) {
		if (!context || context.state !== 'running' || effects === 0) return;
		const t = context.currentTime + delay;
		const g = context.createGain();
		g.gain.setValueAtTime(.0001, t);
		g.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), t + .006);
		if (sustain) g.gain.setValueAtTime(Math.max(.0001, volume * .72), t + sustain);
		g.gain.exponentialRampToValueAtTime(.0001, t + duration);
		g.connect(mix);
		if (wave === 'noise') {
			const node = context.createBufferSource(), filter = context.createBiquadFilter();
			filter.type = 'lowpass';
			filter.frequency.setValueAtTime(from, t);
			filter.frequency.exponentialRampToValueAtTime(to, t + duration);
			node.buffer = noise;
			node.connect(filter).connect(g);
			node.start(t, Math.random() * (1 - duration)); node.stop(t + duration);
		} else {
			const tone = context.createOscillator();
			tone.type = wave;
			tone.frequency.setValueAtTime(from, t);
			tone.frequency.exponentialRampToValueAtTime(to, t + duration);
			tone.connect(g);
			tone.start(t); tone.stop(t + duration);
		}
	};
	const ui = function (kind: 'nav' | 'select' | 'won' | 'lost') {
		if (kind === 'nav') sound(670, 340, .13, .09, 'triangle');
		else if (kind === 'select') { sound(340, 610, .18, .14); sound(880, 1120, .1, .21, 'sine', .065); }
		else {
			sound(190, 46, .45, .85);
			sound(2000, 180, .24, .91, 'noise');
			sound(kind === 'won' ? 250 : 420, kind === 'won' ? 1000 : 75, .21, .9, 'triangle', .12);
		}
	};
	let lastImpact = -1;
	const event = function (e: Event, b: Battle) {
		const near = distance(e.at, b.player);
		const gain = 1 / (1 + near / 26);
		switch (e.kind) {
			case 'launch': {
				const w = e.gun && weapons[e.gun];
				if (e.gun === 'flux' || e.gun === 'torch') {
					sound(e.gun === 'flux' ? 790 : 1120, 210, .36 * gain, .43, 'noise', 0, .13);
					sound(3400, 620, .085 * gain, .29, 'noise', .02, .11);
				} else if (w && w.family === 'Energy') {
					sound(345 + w.damage * 5, 125, .085 * gain, .15, 'triangle');
					sound(145, 42, .26 * gain, .24);
					sound(3300, 270, .29 * gain, .27, 'noise');
				} else {
					sound(165, 32, .39 * gain, .26);
					sound(4200, 105, .42 * gain, w?.family === 'Ordnance' ? .54 : .24, 'noise');
				}
				break;
			}
			case 'hit': case 'spark':
				if (b.time - lastImpact < .075 && b.time > lastImpact) break;
				lastImpact = b.time;
				sound(2700, 330, gain * .3, .16, 'noise');
				sound(near < 4 ? 125 : 270, 80, .14 * gain, .12, 'triangle');
				break;
			case 'step':
				sound(99 + Math.random() * 10, 37, .24 * gain * e.size, .25);
				sound(1350, 90, .22 * gain * e.size, .32, 'noise');
				break;
			case 'boom':
				sound(115, 21, .48 * gain, .68);
				sound(2200, 67, .85 * gain, .85, 'noise');
				break;
			case 'swap': ui('nav'); break;
			case 'heat': sound(680, 220, .16, .74, 'triangle'); break;
			case 'jump': case 'eject':
				sound(2800, 860, .37 * gain, .58, 'noise');
				sound(65, 210, .14 * gain, .45);
				break;
			case 'board':
				sound(128, 30, .59, .45);
				sound(2200, 72, .49, .22, 'noise');
				sound(150, 72, .4, .27, 'triangle', .16);
				sound(170, 630, .22, .58, 'triangle', .22);
				break;
			case 'system': case 'repair': case 'ready':
				sound(170, 850, .26 * gain, .35, 'triangle');
				sound(720, 1430, .095 * gain, .47, 'sine', .12);
		}
	};
	return { unlock, event, ui, update, get suspended() { return context?.state === 'suspended'; }, dispose() {
		track.pause();
		track.removeAttribute('src');
		track.load();
		void context?.close();
	} };
};

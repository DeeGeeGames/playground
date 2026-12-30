import type { Save } from './looks';

export type Cue = 'pick' | 'brush' | 'snip' | 'shine' | 'heart' | 'pour' | 'sip' | 'zap' | 'burst' | 'rush' | 'splat';
export const createSound = function(save: Save) {
	const theme = new Audio('./sugarplum.mp3');
	theme.loop = true;
	theme.volume = .28;
	let context: AudioContext | undefined;
	let noise: AudioBuffer | undefined;
	let lastBrush = -1;
	const enable = function() {
		if (!context && window.AudioContext) context = new AudioContext();
		if (context?.state === 'suspended') void context.resume().catch(function() {});
		if (save.music && theme.paused && !document.hidden) void theme.play().catch(function() {});
		if (!save.music || document.hidden) theme.pause();
	};
	const play = function(cue: Cue) {
		const ac = context;
		if (!save.sound || !ac || ac.state !== 'running') return;
		const t = ac.currentTime;
		const note = function(hz: number, end: number, duration: number, volume: number, delay = 0, airy = false) {
			const from = t + delay;
			const envelope = ac.createGain();
			envelope.gain.setValueAtTime(0, from);
			envelope.gain.linearRampToValueAtTime(volume, from + .012);
			envelope.gain.exponentialRampToValueAtTime(.0001, from + duration);
			envelope.connect(ac.destination);
			if (airy) {
				if (!noise) {
					noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
					const samples = noise.getChannelData(0);
					for (let j = 0; j < samples.length; j++) samples[j] = Math.random() * 2 - 1;
				}
				const source = ac.createBufferSource();
				source.buffer = noise;
				const filter = ac.createBiquadFilter();
				filter.type = 'bandpass';
				filter.frequency.setValueAtTime(hz, from);
				filter.frequency.exponentialRampToValueAtTime(end, from + duration);
				source.connect(filter).connect(envelope);
				source.start(from);
				source.stop(from + duration);
				return;
			}
			const osc = ac.createOscillator();
			osc.frequency.setValueAtTime(hz, from);
			osc.frequency.exponentialRampToValueAtTime(end, from + duration);
			osc.connect(envelope);
			osc.start(from);
			osc.stop(from + duration);
		};
		switch (cue) {
			case 'brush':
				if (t - lastBrush < .11) return;
				lastBrush = t;
				note(1600 + Math.random() * 550, 550, .3, .12, 0, true);
				break;
			case 'snip': note(6500, 1400, .11, .16, 0, true); note(5400, 4000, .08, .21, .08, true); break;
			case 'pick': note(640, 890, .12, .06); break;
			case 'heart': note(440, 960, .24, .095); note(730, 1400, .26, .08, .14); break;
			case 'shine': note(1318, 1321, .5, .07); note(1977, 1980, .7, .048, .1); break;
			case 'sip': note(880, 1580, .43, .06, 0, true); note(450, 710, .13, .08, .4); break;
			case 'pour':
				note(1000, 2000, 1.3, .16, .26, true);
				for (let j = 0; j < 12; j++) note(330 + j * 16, 640 + Math.random() * 290, .14, .036, .27 + j * .066);
				break;
			case 'zap': note(1100, 270, .27, .085); note(1230, 3160, .3, .1, 0, true); break;
			case 'splat': note(580, 96, .28, .11); note(860, 240, .24, .24, 0, true); break;
			case 'burst': note(190, 35, .43, .23); note(1840, 210, .51, .24, 0, true); break;
			case 'rush': note(250, 2100, .9, .27, 0, true); note(295, 1040, .55, .08); break;
		}
	};
	const visibility = function() {
		if (document.hidden) { theme.pause(); void context?.suspend(); }
		else if (context) enable();
	};
	document.addEventListener('visibilitychange', visibility);
	const dispose = function() {
		document.removeEventListener('visibilitychange', visibility);
		theme.pause();
		void context?.close();
	};
	return { enable, play, dispose };
};

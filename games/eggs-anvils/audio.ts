export type Theme = 'title' | 'bench' | 'transit' | 'win' | 'loss' | 'ending';
export type Cue = 'move' | 'pick' | 'place' | 'cut' | 'fold' | 'pad' | 'erase' | 'deny'
	| 'send' | 'bump' | 'crack' | 'cash' | 'stamp' | 'truck' | 'drop';

type Bar = readonly [walk: readonly number[], keys: readonly number[], melody: readonly number[]];
// "Return Postage" in F. Two swung eighths per beat, zero leaves a rest.
const tune: readonly Bar[] = [
	[[41, 45, 48, 49], [57, 60, 62], [72, 69, 72, 0, 74, 0, 0, 77]],
	[[50, 48, 45, 44], [54, 60, 64], [0, 76, 74, 0, 69, 0, 0, 66]],
	[[43, 46, 50, 49], [58, 62, 65], [67, 70, 74, 0, 76, 0, 0, 77]],
	[[48, 46, 43, 40], [58, 60, 64], [0, 76, 72, 0, 0, 0, 0, 67]],
	[[41, 43, 45, 46], [57, 60, 64], [72, 69, 72, 0, 74, 0, 0, 77]],
	[[47, 50, 53, 52], [57, 62, 65], [0, 79, 81, 0, 77, 0, 74, 0]],
	[[43, 46, 50, 49], [58, 62, 65], [70, 0, 0, 74, 0, 72, 70, 0]],
	[[48, 43, 48, 49], [58, 62, 64], [67, 0, 0, 0, 0, 64, 67, 70]],
	[[50, 48, 45, 44], [57, 60, 65], [69, 0, 0, 77, 0, 76, 74, 0]],
	[[43, 47, 50, 49], [59, 62, 65], [71, 0, 0, 79, 0, 77, 74, 0]],
	[[48, 46, 43, 40], [58, 60, 64], [72, 0, 0, 67, 0, 70, 72, 0]],
	[[41, 45, 48, 47], [57, 60, 63], [75, 0, 0, 0, 0, 72, 69, 0]],
	[[46, 50, 53, 52], [57, 62, 65], [74, 70, 74, 0, 77, 0, 0, 81]],
	[[45, 48, 50, 44], [57, 60, 64], [0, 79, 76, 0, 72, 0, 69, 0]],
	[[43, 46, 48, 40], [58, 62, 65], [70, 67, 70, 0, 72, 0, 64, 0]],
	[[41, 45, 48, 40], [57, 60, 62], [65, 0, 0, 0, 0, 67, 69, 70]],
];
const chase: readonly Bar[] = [
	[[38, 41, 45, 44], [57, 60, 65], [72, 69, 72, 0, 74, 0, 0, 69]],
	[[43, 47, 50, 49], [59, 62, 65], [74, 71, 74, 0, 77, 0, 0, 74]],
	[[48, 46, 43, 40], [58, 60, 64], [76, 72, 76, 0, 79, 0, 0, 76]],
	[[41, 43, 45, 47], [57, 60, 63], [77, 0, 0, 75, 0, 72, 69, 0]],
	[[46, 45, 43, 44], [58, 62, 65], [70, 74, 77, 0, 82, 0, 0, 77]],
	[[45, 43, 41, 40], [55, 61, 64], [76, 73, 69, 0, 0, 73, 76, 0]],
];
const win: readonly Bar[] = [
	[[41, 45, 48, 53], [57, 60, 62], [72, 69, 72, 74, 77, 0, 81, 84]],
];
const loss: readonly Bar[] = [
	[[48, 42, 41], [56, 60, 63], [72, 68, 66, 0, 65, 0, 53]],
];
const scores: Record<Theme, { bpm: number; bars: readonly Bar[] }> = {
	title: { bpm: 128, bars: tune },
	bench: { bpm: 97, bars: tune },
	transit: { bpm: 182, bars: chase },
	ending: { bpm: 143, bars: [...win, ...tune.slice(8), ...tune] },
	win: { bpm: 162, bars: win },
	loss: { bpm: 94, bars: loss },
};

type Voice = 'vibes' | 'bass' | 'keys' | 'reed' | 'brush' | 'kick';
const rate = 24000;
const tau = Math.PI * 2;
const sample = function (ctx: AudioContext, name: Cue | Voice) {
	const buffer = ctx.createBuffer(1, rate, rate);
	const data = buffer.getChannelData(0);
	// Layer resonant modes, sliding pitches and band-limited noise bursts.
	const tone = function (start: number, length: number, level: number, from: number, to = from, attack = .003, noise = false) {
		const offset = Math.floor(start * rate);
		const count = Math.min(data.length - offset, Math.floor(length * rate));
		let phase = 0;
		let low = 0;
		let high = 0;
		for (let i = 0; i < count; ++i) {
			const x = i / count;
			const envelope = Math.min(i / (rate * attack), 1) * Math.exp(-5.6 * x) * Math.min(1, (count - i) / 120);
			let wave: number;
			if (noise) {
				const white = Math.random() * 2 - 1;
				low += (white - low) * Math.min(1, tau * from / rate);
				high += (low - high) * Math.min(1, tau * to / rate);
				wave = low - high;
			} else {
				phase += tau * (from + (to - from) * (1 - (1 - x) ** 4)) / rate;
				wave = Math.sin(phase);
			}
			const index = offset + i;
			data[index] = (data[index] ?? 0) + level * envelope * wave;
		}
	};
	const rustle = function (time: number, length: number, level: number, upper: number, lower: number, attack = .003) {
		tone(time, length, level, upper, lower, attack, true);
	};
	switch (name) {
		case 'bass':
			tone(0, .77, .76, 116, 110, .012);
			tone(0, .5, .45, 224, 220);
			tone(0, .31, .24, 331);
			tone(0, .17, .12, 558);
			rustle(0, .08, .28, 2200, 270);
			break;
		case 'keys':
			tone(0, .62, .72, 440, 440, .009);
			tone(0, .48, .24, 881);
			tone(0, .32, .17, 1323);
			tone(0, .19, .07, 2649);
			break;
		case 'vibes':
			tone(0, 1, .76, 440);
			tone(0, .88, .16, 445);
			tone(0, .25, .24, 1767);
			tone(0, .09, .1, 4100);
			break;
		case 'reed':
			tone(0, .75, .75, 431, 440, .045);
			tone(0, .53, .42, 1293, 1320, .032);
			tone(0, .45, .18, 2155, 2200, .036);
			tone(0, .38, .06, 3017, 3080, .032);
			break;
		case 'brush':
			rustle(0, .42, .8, 5000, 850, .051);
			rustle(0, .14, .38, 1900, 330);
			break;
		case 'kick': tone(0, .32, 1, 139, 55); break;
		case 'move': tone(0, .073, .09, 618, 910); break;
		case 'pick':
			tone(0, .135, .23, 320, 655);
			tone(.046, .1, .09, 965);
			break;
		case 'place':
			tone(0, .145, .38, 280, 122);
			tone(.022, .105, .14, 580, 420);
			rustle(0, .13, .39, 3400, 130);
			break;
		case 'cut':
			for (const t of [0, .12]) {
				rustle(t, .19, .52, 4800, 1300, .025);
				tone(t + .045, .041, .13, 2450, 1480);
				tone(t + .048, .08, .2, 320);
			}
			break;
		case 'fold':
			rustle(0, .32, .83, 2100, 190, .052);
			rustle(.105, .24, .49, 3300, 560);
			tone(.11, .16, .33, 157, 84);
			break;
		case 'pad':
			rustle(0, .25, .34, 3500, 240, .025);
			tone(.04, .118, .31, 185, 595);
			tone(.118, .127, .17, 360, 990);
			break;
		case 'erase':
			rustle(0, .31, .58, 2800, 510, .021);
			tone(0, .18, .23, 465, 163);
			break;
		case 'deny':
			for (const t of [0, .115]) {
				tone(t, .245, .22, 207, 170);
				tone(t, .245, .13, 621, 510);
			}
			break;
		case 'send':
			for (const [i, hz] of [349, 440, 523, 698].entries()) {
				tone(.065 * i, .33, .18, hz);
				tone(.065 * i, .15, .08, hz * 3);
			}
			rustle(0, .62, .4, 2100, 370, .095);
			break;
		case 'bump':
			tone(0, .25, .31, 153, 59);
			rustle(0, .122, .46, 1460, 160);
			break;
		case 'crack':
			rustle(0, .135, .8, 4800, 490);
			tone(0, .158, .43, 325, 93);
			for (const [i, hz] of [1210, 1750, 2430, 1430, 2950, 2320].entries()) {
				const t = i ** 1.3 * .032;
				rustle(t, .08, .38, 5600, 690);
				tone(t, .1, .147, hz, hz * .78);
			}
			break;
		case 'cash':
			for (const [i, hz] of [1046, 1397].entries()) {
				tone(i * .091, .8, .19, hz);
				tone(i * .091, .48, .08, hz * 2.71);
			}
			break;
		case 'stamp':
			tone(0, .29, .43, 177, 70);
			rustle(0, .25, .9, 2300, 90);
			tone(.084, .18, .23, 349, 218);
			break;
		case 'truck':
			for (const t of [0, .149]) {
				tone(t, .36, .18, 335, 349, .024);
				tone(t, .36, .14, 423, 440, .024);
				tone(t, .37, .073, 670, 698, .019);
			}
			rustle(0, 1, .68, 950, 90, .13);
			tone(.07, .92, .28, 83, 187, .16);
			break;
		case 'drop':
			tone(0, .95, .25, 1100, 120, .084);
			rustle(.03, .87, .42, 3500, 480, .144);
			break;
	}
	return buffer;
};

const mixer = function (ctx: AudioContext, musicLevel: number, fxLevel: number, paused: boolean) {
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -9;
	limiter.ratio.value = 12;
	limiter.knee.value = 6;
	limiter.attack.value = .002;
	limiter.release.value = .128;
	limiter.connect(ctx.destination);
	const bus = function (out: AudioNode, pan = 0) {
		const node = ctx.createGain();
		const stereo = ctx.createStereoPanner();
		stereo.pan.value = pan;
		node.connect(stereo).connect(out);
		return node;
	};
	const master = bus(limiter);
	const music = bus(master);
	const effects = bus(master);
	master.gain.value = paused ? 0 : 1;
	music.gain.value = musicLevel;
	effects.gain.value = fxLevel;
	const samples = new Map<Cue | Voice, AudioBuffer>();
	const sound = function (dest: AudioNode, clip: Cue | Voice, time: number, level: number, speed = 1) {
		const source = ctx.createBufferSource();
		source.buffer = samples.get(clip) ?? sample(ctx, clip);
		samples.set(clip, source.buffer);
		source.playbackRate.value = speed;
		const gain = ctx.createGain();
		gain.gain.value = level;
		source.connect(gain).connect(dest);
		source.start(time);
	};

	let mode: Theme | undefined;
	let beat = 0;
	let next = 0;
	let band = bus(music);
	let left = bus(band, -.32);
	let right = bus(band, .26);
	let benchBeat = 0;
	const schedule = function () {
		if (!mode || paused || ctx.state !== 'running') return;
		const { bpm, bars } = scores[mode];
		const step = 60 / bpm;
		const chase = mode === 'transit';
		const quiet = mode === 'bench';
		const short = mode === 'win' || mode === 'loss';
		next = Math.max(next, ctx.currentTime);
		while (next < ctx.currentTime + .16) {
			const index = Math.floor(beat / 4);
			if (short && index > 0) return;
			const bar = bars[index % bars.length];
			if (!bar) return;
			const [walk, chord, melody] = bar;
			const b = beat % 4;
			const off = next + step * (chase ? .58 : .642);
			const bass = walk[b];
			if (bass && (!quiet || b % 2 === 0 || index % 4 === 3)) {
				sound(band, 'bass', next, .195, 2 ** ((bass - 45) / 12));
			}
			if (!short) {
				sound(b % 2 ? left : band, b % 2 ? 'brush' : 'kick', next, quiet ? .066 : .106);
				if (chase || (b === 3 && index % 2)) sound(left, 'brush', off, .074, 1.42);
			}
			if (short || b === 1 || (b === 3 && !quiet) || (b === 2 && index % 2 === 0)) {
				const at = b === 2 && !short ? off : next;
				chord.forEach(function (note, i) {
					sound(left, 'keys', at + i * .009, quiet ? .054 : .081, 2 ** ((note - 69) / 12));
				});
			}
			// Leave space to think while packing. Swap the answer phrases on the second chorus.
			const rest = quiet && (index % 4 === 3 || (index % 4 === 1 && index < 16) || (index % 4 === 0 && index >= 16));
			if (!rest) {
				const reed = !short && !quiet && (index % 8 >= 4 || chase);
				for (const [eighth, when] of [next, off].entries()) {
					const note = melody[b * 2 + eighth];
					if (!note) continue;
					const speed = 2 ** ((note - 69) / 12);
					const level = quiet ? .11 : .17;
					sound(right, reed ? 'reed' : 'vibes', when, level, reed ? speed / 2 : speed);
					if (mode === 'ending' || (short && b >= 2)) {
						sound(left, 'vibes', when + .014, .13, speed / 2);
					}
				}
			}
			next += step;
			beat = (beat + 1) % (short ? 8 : bars.length * 8);
		}
	};
	const timer = window.setInterval(schedule, 50);
	const recent = new Map<Cue, number>();
	return {
		theme(nextMode: Theme) {
			if (mode === nextMode) return;
			if (mode === 'bench') benchBeat = beat - beat % 4;
			if (mode) {
				band.gain.setTargetAtTime(0, ctx.currentTime, .047);
				band = bus(music);
				left = bus(band, -.32);
				right = bus(band, .26);
			}
			mode = nextMode;
			beat = mode === 'bench' ? benchBeat : 0;
			next = ctx.currentTime + .025;
			schedule();
		},
		mix(m: number, fx: number) {
			music.gain.setTargetAtTime(m, ctx.currentTime, .015);
			effects.gain.setTargetAtTime(fx, ctx.currentTime, .015);
		},
		pause(value: boolean) {
			paused = value;
			master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, .019);
			if (!paused) schedule();
		},
		play(cue: Cue) {
			const now = ctx.currentTime;
			if (paused || document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
			const cooldown = cue === 'crack' ? .15 : cue === 'bump' || cue === 'deny' ? .114 : .048;
			if (now - (recent.get(cue) ?? -1) < cooldown) return;
			recent.set(cue, now);
			const vary = cue === 'bump' || cue === 'place' || cue === 'cut' || cue === 'crack';
			sound(effects, cue, now, 1, vary ? .9 + Math.random() * .2 : 1);
		},
		dispose() { window.clearInterval(timer); },
	};
};

export class Sound {
	private context?: AudioContext;
	private engine?: ReturnType<typeof mixer>;
	private current: Theme = 'title';
	private music = .68;
	private effects = .85;
	private paused = false;
	private pending = false;

	get ready() { return this.context?.state === 'running'; }

	unlock() {
		if (this.ready || document.hidden || typeof AudioContext !== 'function') return;
		try {
			const ctx = this.context ??= new AudioContext({ latencyHint: 'interactive' });
			if (!this.pending || navigator.userActivation?.isActive) {
				this.pending = true;
				void ctx.resume().catch(function () {}).finally(() => { this.pending = false; });
			}
			if (this.engine) return;
			this.engine = mixer(ctx, this.music, this.effects, this.paused);
			this.engine.theme(this.current);
		} catch {
			// Some embedded browsers disable Web Audio entirely.
		}
	}

	mix(music: number, effects: number) {
		this.music = Math.max(0, Math.min(1, music));
		this.effects = Math.max(0, Math.min(1, effects));
		this.engine?.mix(this.music, this.effects);
	}

	theme(mode: Theme) {
		this.current = mode;
		this.engine?.theme(mode);
	}

	pause(paused: boolean) {
		this.paused = paused;
		this.engine?.pause(paused);
	}

	play(cue: Cue) {
		if (this.effects > 0) this.engine?.play(cue);
	}

	dispose() {
		this.engine?.dispose();
		void this.context?.close().catch(function () {});
	}
}

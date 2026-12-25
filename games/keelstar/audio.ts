import { salvo, type Session } from './state';

type Cue =
	| 'tap'
	| 'deny'
	| 'broadside'
	| 'build'
	| 'move'
	| 'step'
	| 'stomp'
	| 'jets'
	| 'land'
	| 'guard'
	| 'fire'
	| 'hit'
	| 'kill'
	| 'win'
	| 'loss'
	| 'capture'
	| 'victory'
	| 'defeat'
	| 'turn'
	| 'launch';
const pitches: Record<Cue, [number, ...number[]]> = {
	tap: [690, 1030],
	deny: [280, 168],
	broadside: [133, 106, 125, 95, 106],
	build: [330, 495, 660],
	move: [165, 220, 330],
	step: [116],
	stomp: [75],
	jets: [148],
	land: [89],
	guard: [440, 294],
	fire: [190, 108],
	hit: [90, 48],
	kill: [111, 61, 42, 33],
	win: [330, 494, 659, 784, 988],
	loss: [370, 330, 247, 165],
	capture: [294, 220, 440],
	victory: [220, 330, 440, 554, 659, 880],
	defeat: [523, 494, 440, 330, 220],
	turn: [294, 440, 588],
	launch: [165, 220, 294, 440],
};

// The chart's rising fifth returns in the title's slow bells and in both cadences.
const chart = {
	roots: [0, -3, -7, -5, 0, 4, -3, -5],
	chord: [0, 7, 14],
	melody: [12, 19, 24, 26, 31, 26, 24, 19],
};
const scores = {
	chart: { ...chart, pulse: 0.205 },
	space: { ...chart, pulse: 0.153 },
	ground: { ...chart, pulse: 0.135 },
	title: {
		pulse: 0.245, roots: [0, -5, 0, 5, 0, -5, 2, 0],
		chord: [0, 7, 14], melody: [19, 26, 31, 24],
	},
	victory: {
		pulse: 0.176, roots: [0, -5, 5, 0, 5, 0, -5, 0],
		chord: [0, 7, 16], melody: [12, 19, 24, 28, 31, 28, 26, 24],
	},
	defeat: {
		pulse: 0.285, roots: [0, -7, -5, 0, 5, 0, -5, 0],
		chord: [0, 7, 15], melody: [19, 15, 14, 12],
	},
};

export class Sound {
	private context?: AudioContext;
	private fx?: GainNode;
	private bg?: GainNode;
	private noise?: AudioBuffer;
	private next = 0;
	private beat = 0;
	private theme = '';
	unlock(s: Session) {
		if (!window.AudioContext) return;
		if (!this.context) {
			const c = new AudioContext();
			this.context = c;
			this.fx = c.createGain();
			this.bg = c.createGain();
			// A command can sound on this same gesture, before the first update.
			this.fx.gain.value = s.sound / 3;
			this.bg.gain.value = 0;
			const limit = c.createDynamicsCompressor();
			limit.threshold.value = -9;
			limit.connect(c.destination);
			this.fx.connect(limit);
			this.bg.connect(limit);
			this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
			const buffer = this.noise.getChannelData(0);
			for (let i = 0; i < buffer.length; i++) buffer[i] = Math.random() * 2 - 1;
		}
		if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
	}
	private tone(
		bus: GainNode,
		t: number,
		hz: number,
		duration: number,
		volume: number,
		wave: OscillatorType | 'noise',
		slide = 1,
		attack = 0.01,
	) {
		const c = this.context;
		if (!c) return;
		const gain = c.createGain();
		gain.gain.setValueAtTime(0.0001, t);
		gain.gain.exponentialRampToValueAtTime(volume, t + attack);
		gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
		gain.connect(bus);
		if (wave === 'noise' && this.noise) {
			const src = c.createBufferSource();
			src.buffer = this.noise;
			const low = c.createBiquadFilter();
			low.frequency.setValueAtTime(hz, t);
			low.frequency.exponentialRampToValueAtTime(hz * slide, t + duration);
			src.connect(low).connect(gain);
			src.start(t);
			src.stop(t + duration);
		} else if (wave !== 'noise') {
			const osc = c.createOscillator();
			osc.type = wave;
			osc.frequency.setValueAtTime(hz, t);
			osc.frequency.exponentialRampToValueAtTime(hz * slide, t + duration);
			osc.connect(gain);
			osc.start(t);
			osc.stop(t + duration);
		}
	}
	play(cue: Cue, speed = 1, weaponTime = 0) {
		const bus = this.fx;
		if (!this.context || !bus || !bus.gain.value) return;
		const t = this.context.currentTime;
		if (cue === 'jets') {
			this.tone(bus, t, 3700, 0.67 / speed, 0.31, 'noise', 0.07, 0.11 / speed);
			this.tone(bus, t, pitches.jets[0], 0.58 / speed, 0.14, 'sine', 0.32, 0.085 / speed);
			return;
		}
		if (cue === 'step' || cue === 'stomp' || cue === 'land') {
			const duration = (cue === 'land' ? 0.5 : cue === 'stomp' ? 0.3 : 0.16) / speed;
			this.tone(bus, t, cue === 'step' ? 2360 : 1360, duration, 0.35, 'noise', 0.06, 0.004);
			this.tone(bus, t, pitches[cue][0], duration, cue === 'step' ? 0.18 : 0.34, 'sine', 0.42, 0.004);
			return;
		}
		if (cue === 'broadside' || cue === 'fire') {
			const side = cue === 'broadside';
			const launch = (i: number) => t + Math.max(0, salvo.first + i * salvo.interval - weaponTime) * salvo.duration / speed;
			pitches[cue].forEach((hz, i) => {
				const at = launch(i);
				this.tone(bus, at, side ? 3350 - i * 270 : 3800, 0.28 / speed, side ? 0.31 : 0.46, 'noise', 0.045, 0.004);
				this.tone(bus, at, hz, 0.48 / speed, side ? 0.22 : 0.32, side ? 'sine' : 'triangle', 0.32, 0.006);
			});
			if (side) this.tone(bus, launch(3), 420, 0.65 / speed, 0.24, 'noise', 0.3, 0.06 / speed);
			return;
		}
		if (cue === 'victory' || cue === 'defeat') {
			const won = cue === 'victory';
			pitches[cue].forEach((hz, i) => {
				const at = t + i * (won ? 0.125 : 0.238);
				this.tone(bus, at, hz, 1.3, 0.13, 'triangle', 1, won ? 0.014 : 0.09);
				this.tone(bus, at, hz / 2, 1.8, 0.15, 'sine', 1, 0.05);
			});
			this.tone(bus, t, 110, 2.2, 0.28, 'sine', won ? 1 : 0.5, 0.1);
			this.tone(bus, t, won ? 8300 : 1100, 0.95, 0.13, 'noise', 0.1, 0.04);
			return;
		}
		const heavy = cue === 'hit' || cue === 'kill';
		const interval = (cue === 'tap' ? 0.035 : heavy ? 0.055 : 0.094) / speed;
		pitches[cue].forEach((f, i) => {
			if (heavy)
				this.tone(
					bus,
					t + i * interval,
					1350,
					(cue === 'kill' ? 0.65 : 0.22) / speed,
					0.46,
					'noise',
					0.08,
				);
			this.tone(
				bus,
				t + i * interval,
				f,
				(heavy ? 0.35 : cue === 'tap' ? 0.09 : 0.39) / speed,
				heavy ? 0.32 : 0.105,
				'triangle',
				heavy ? 0.32 : 1,
			);
		});
		if (cue === 'move' || cue === 'launch') this.tone(bus, t, 320, 0.49 / speed, 0.23, 'noise', 6, 0.17 / speed);
	}
	update(s: Session) {
		const c = this.context,
			bus = this.bg;
		if (!c || !bus || !this.fx) return;
		const t = c.currentTime;
		const paused = document.hidden || (!s.onTitle && (s.modal === 'menu' || s.modal === 'settings'));
		this.fx.gain.setTargetAtTime(s.sound / 3, t, 0.015);
		bus.gain.setTargetAtTime(s.music * (paused ? 0.06 : 0.29), t, 0.08);
		if (s.music === 0 || c.state !== 'running') return;
		const theme = s.onTitle ? 'title' : s.c.winner === 0 ? 'victory'
			: s.c.winner !== null ? 'defeat' : (s.battle?.theater ?? 'chart');
		if (theme !== this.theme) {
			this.theme = theme;
			this.beat = 0;
			this.next = t + 0.05;
		}
		if (this.next > t + 0.12) return;
		const i = this.beat++,
			k = i % 16,
			bar = Math.floor(i / 16) % 8;
		const { pulse, roots, chord, melody } = scores[theme];
		const root = roots[bar] ?? 0;
		const note = (n: number) => 110 * 2 ** ((root + n) / 12);
		const at = Math.max(t, this.next);
		this.next = at + pulse;
		if (!k) {
			for (const a of chord) this.tone(bus, at, note(a), pulse * 21, 0.075, 'sine', 1, 0.38);
		}
		const degree = melody[(k * melody.length / 16 + (bar % 2) * 3) % melody.length];
		if (degree !== undefined && (bar % 4 !== 3 || k < 9)) {
			const slow = melody.length === 4;
			this.tone(bus, at, note(degree), slow ? 2.2 : 1.12, 0.052, 'triangle', 1, theme === 'defeat' ? 0.18 : 0.036);
			this.tone(bus, at + pulse * 3, note(degree) * 0.998, 0.7, 0.017, 'sine');
		}
		if (theme === 'victory' && k % 8 === 0) this.tone(bus, at, note(-12), 0.91, 0.17, 'triangle');
		if (theme === 'space' || theme === 'ground') {
			if (k % 4 === 0) this.tone(bus, at, 109, 0.29, 0.21, 'sine', 0.29);
			if (k % 4 === 2 || k === 15) this.tone(bus, at, 6200, 0.08, 0.027, 'noise', 0.25);
			if (k % 3 === 0) this.tone(bus, at, note(-12), 0.34, 0.14, 'triangle');
		}
	}
}

import type { Session } from './state';

type Cue =
	| 'tap'
	| 'broadside'
	| 'build'
	| 'move'
	| 'step'
	| 'guard'
	| 'fire'
	| 'hit'
	| 'kill'
	| 'win'
	| 'loss'
	| 'turn'
	| 'launch';
const pitches: Record<Cue, number[]> = {
	tap: [690, 1030],
	broadside: [133, 106, 125, 95, 106],
	build: [330, 495, 660],
	move: [165, 220, 330],
	step: [82, 69, 82],
	guard: [440, 294],
	fire: [190, 108],
	hit: [90, 48],
	kill: [111, 61, 42, 33],
	win: [330, 494, 659, 784, 988],
	loss: [370, 330, 247, 165],
	turn: [294, 440, 588],
	launch: [165, 220, 294, 440],
};

export class Sound {
	private context?: AudioContext;
	private fx?: GainNode;
	private bg?: GainNode;
	private noise?: AudioBuffer;
	private next = 0;
	private beat = 0;
	private theme = '';
	unlock() {
		if (!window.AudioContext) return;
		if (!this.context) {
			const c = new AudioContext();
			this.context = c;
			this.fx = c.createGain();
			this.bg = c.createGain();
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
	play(cue: Cue) {
		const bus = this.fx;
		if (!this.context || !bus) return;
		const t = this.context.currentTime;
		if (cue === 'broadside') {
			pitches.broadside.forEach((hz, i) => {
				const at = t + 0.035 + i * 0.041;
				this.tone(bus, at, 3350 - i * 270, 0.28, 0.31, 'noise', 0.045, 0.004);
				this.tone(bus, at, hz, 0.48, 0.22, 'sine', 0.32, 0.006);
			});
			this.tone(bus, t + 0.14, 420, 0.65, 0.24, 'noise', 0.3, 0.065);
			return;
		}
		const heavy = ['fire', 'hit', 'kill', 'step'].includes(cue);
		const speed = cue === 'tap' ? 0.035 : cue === 'step' ? 0.13 : heavy ? 0.055 : 0.094;
		pitches[cue].forEach((f, i) => {
			if (heavy)
				this.tone(
					bus,
					t + i * speed,
					cue === 'fire' ? 3800 : 1350,
					cue === 'kill' ? 0.65 : 0.22,
					0.46,
					'noise',
					0.08,
				);
			this.tone(
				bus,
				t + i * speed,
				f,
				heavy ? 0.35 : cue === 'tap' ? 0.09 : 0.39,
				heavy ? 0.32 : 0.105,
				'triangle',
				heavy ? 0.32 : 1,
			);
		});
		if (cue === 'move' || cue === 'launch') this.tone(bus, t, 320, 0.49, 0.23, 'noise', 6, 0.17);
	}
	update(s: Session) {
		const c = this.context,
			bus = this.bg;
		if (!c || !bus || !this.fx) return;
		const t = c.currentTime;
		const paused = document.hidden || s.modal === 'menu';
		this.fx.gain.setTargetAtTime(s.sound / 3, t, 0.015);
		bus.gain.setTargetAtTime(s.music * (paused ? 0.06 : 0.29), t, 0.08);
		if (s.music === 0 || c.state !== 'running') return;
		const theme = s.c.winner !== null ? 'ending' : (s.battle?.theater ?? 'chart');
		if (theme !== this.theme) {
			this.theme = theme;
			this.beat = 0;
			this.next = t + 0.05;
		}
		if (this.next > t + 0.12) return;
		const i = this.beat++,
			k = i % 16,
			bar = Math.floor(i / 16) % 8;
		const root = [0, -3, -7, -5, 0, 4, -3, -5][bar] ?? 0;
		const note = (n: number) => 110 * 2 ** ((root + n) / 12);
		const at = Math.max(t, this.next);
		const pulse = theme === 'ground' ? 0.135 : theme === 'space' ? 0.153 : 0.205;
		this.next = at + pulse;
		if (!k) {
			for (const a of [0, 7, 14]) this.tone(bus, at, note(a), pulse * 21, 0.075, 'sine', 1, 0.38);
		}
		const melody = [12, 19, 24, 26, 31, 26, 24, 19];
		const degree = melody[(k / 2 + (bar % 2) * 3) % 8];
		if (degree !== undefined && (bar % 4 !== 3 || k < 9)) {
			this.tone(bus, at, note(degree), 1.12, 0.052, 'triangle', 1, 0.036);
			this.tone(bus, at + pulse * 3, note(degree) * 0.998, 0.7, 0.017, 'sine');
		}
		if (s.battle) {
			if (k % 4 === 0) this.tone(bus, at, 109, 0.29, 0.21, 'sine', 0.29);
			if (k % 4 === 2 || k === 15) this.tone(bus, at, 6200, 0.08, 0.027, 'noise', 0.25);
			if (k % 3 === 0) this.tone(bus, at, note(-12), 0.34, 0.14, 'triangle');
		}
	}
}

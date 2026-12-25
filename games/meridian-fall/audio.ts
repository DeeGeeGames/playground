import type { Game } from './state';
import type { Battle } from './types';

type Cue = 'move' | 'select' | 'back' | 'launch' | 'victory' | 'defeat' | 'order';
type Voice = 'sine' | 'triangle' | PeriodicWave;

// Eight beats per phrase. The long signal rising from D to A is answered by
// its inversion after the change to the relative major.
interface Phrase {
	chord: readonly [number, number, number, number];
	melody: readonly [beat: number, note: number, beats: number][];
}
const theme: readonly Phrase[] = [
	{ chord: [38, 53, 57, 64], melody: [[0, 62, 3], [3, 69, 4], [7, 67, 1]] },
	{ chord: [34, 53, 57, 62], melody: [[0, 65, 5], [5.5, 64, 1], [6.5, 62, 1.5]] },
	{ chord: [41, 53, 57, 60], melody: [[0, 60, 4], [4, 57, 3]] },
	{ chord: [36, 52, 55, 62], melody: [[1, 60, 2], [3, 62, 2], [5, 64, 3]] },
	{ chord: [31, 50, 58, 65], melody: [[0, 67, 5], [5, 65, 2], [7, 69, 1]] },
	{ chord: [34, 53, 60, 62], melody: [[0, 70, 3], [3, 67, 1], [4, 65, 4]] },
	{ chord: [38, 53, 57, 62], melody: [[0, 64, 1], [1, 62, 4]] },
	{ chord: [33, 52, 55, 61], melody: [[2, 61, 2], [4, 64, 4]] },
	{ chord: [41, 53, 57, 64], melody: [[0, 69, 3], [3, 62, 4], [7, 64, 1]] },
	{ chord: [36, 52, 55, 60], melody: [[0, 67, 5], [5, 60, 3]] },
	{ chord: [34, 50, 53, 60], melody: [[0, 62, 2], [2, 65, 2], [4, 72, 3.5]] },
	{ chord: [33, 52, 57, 62], melody: [[0, 69, 4], [5, 64, 1], [6, 61, 2]] },
];

const hz = function (midi: number) { return 440 * 2 ** ((midi - 69) / 12); };
const volume = function (setting: number) { return (setting / 10) ** 1.4; };

const createMixer = function (ctx: AudioContext) {
	const limit = ctx.createDynamicsCompressor();
	limit.threshold.value = -8;
	limit.knee.value = 8;
	limit.ratio.value = 14;
	limit.attack.value = .002;
	limit.release.value = .19;
	limit.connect(ctx.destination);
	const bus = function (destination: AudioNode, gain = 1) {
		const out = ctx.createGain();
		out.gain.value = gain;
		out.connect(destination);
		return out;
	};
	const score = bus(limit, 0);
	const effects = bus(limit, 0);
	const action = bus(effects, 0);
	const drive = bus(action, 0);
	const signal = bus(score);
	// Stagger the reflections on each side. No feedback, so muting the
	// score also silences all scheduled tails immediately.
	for (const side of [-1, 1]) {
		const delay = ctx.createDelay();
		delay.delayTime.value = side < 0 ? .34 : .59;
		const stereo = ctx.createStereoPanner();
		stereo.pan.value = side * .78;
		signal.connect(delay).connect(stereo).connect(bus(score, side < 0 ? .29 : .16));
	}
	const orchestra = function () {
		const backing = bus(score);
		const lead = bus(signal);
		return { backing, lead };
	};
	let band = orchestra();
	const wave = function (...harmonics: number[]) {
		return ctx.createPeriodicWave(new Float32Array(harmonics.length + 1), new Float32Array([0, ...harmonics]));
	};
	const brass = wave(1, .44, .27, .12, .055, .03);
	const glass = wave(1, .06, .26, .015, .09);
	const strings = wave(1, .36, .19, .065, .025);
	const engines = [48, 48.7, 96].map(function (hz) {
		const motor = ctx.createOscillator();
		motor.type = 'triangle';
		motor.frequency.value = hz;
		motor.connect(drive);
		motor.start();
		return { motor, hz };
	});
	const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
	const samples = noise.getChannelData(0);
	for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
	const air = ctx.createBufferSource();
	const vent = ctx.createBiquadFilter();
	air.buffer = noise;
	air.loop = true;
	vent.type = 'bandpass';
	vent.frequency.value = 260;
	vent.Q.value = .55;
	air.connect(vent).connect(bus(action, .066));
	air.start();

	const envelope = function (out: AudioNode, at: number, level: number, duration: number, attack: number, sustain = 0) {
		const node = bus(out, 0);
		node.gain.setValueAtTime(0, at);
		node.gain.linearRampToValueAtTime(level, at + attack);
		if (sustain > attack) node.gain.linearRampToValueAtTime(level * .72, at + sustain);
		node.gain.exponentialRampToValueAtTime(.0001, at + duration);
		return node;
	};
	const tone = function (out: AudioNode, at: number, voice: Voice, start: number, end: number, level: number, duration: number, attack = .007, sustain = 0) {
		const osc = ctx.createOscillator();
		if (voice instanceof PeriodicWave) osc.setPeriodicWave(voice);
		else osc.type = voice;
		osc.frequency.setValueAtTime(start, at);
		if (start !== end) osc.frequency.exponentialRampToValueAtTime(end, at + duration);
		osc.connect(envelope(out, at, level, duration, attack, sustain));
		osc.start(at);
		osc.stop(at + duration);
	};
	const rush = function (out: AudioNode, at: number, center: number, end: number, level: number, duration: number, attack = .006) {
		const source = ctx.createBufferSource();
		const filter = ctx.createBiquadFilter();
		filter.type = 'bandpass';
		filter.frequency.setValueAtTime(center, at);
		filter.frequency.exponentialRampToValueAtTime(end, at + duration);
		filter.Q.value = .8;
		source.buffer = noise;
		source.connect(filter).connect(envelope(out, at, level, duration, attack));
		source.start(at, Math.random() * .16, duration);
	};

	let tick = 0;
	let next = 0;
	let battleScore = false;
	const scoreBeat = function (at: number, beat: number, game: Game) {
		const phrase = theme[Math.floor(tick / 16) % theme.length];
		if (!phrase) return;
		const { chord, melody } = phrase;
		const { backing, lead } = band;
		const [bass, low, mid, high] = chord;
		const slot = tick % 16;
		if (slot === 0) {
			for (const [i, note] of chord.entries()) {
				const freq = hz(note);
				const duration = beat * 10;
				tone(backing, at, strings, freq, freq, i === 0 ? .19 : .082, duration, beat * 1.4, beat * 7);
				tone(backing, at + .09, 'sine', freq * .994, freq * 1.005, .06, duration, beat * 2, beat * 6);
			}
		}
		for (const [start, note, length] of melody) {
			if (start * 2 !== slot) continue;
			const freq = hz(note);
			const voice = battleScore && game.player?.faction !== 'choir' ? brass : glass;
			tone(lead, at, voice, freq * .995, freq, .127, beat * (length + 1.8), beat * .32, beat * length * .8);
			tone(lead, at, 'sine', freq * 2, freq * 2, .045, 1.35);
		}
		if (!battleScore) return;
		const accent = slot === 0 || slot === 6 || slot === 10;
		if (accent || slot === 3 || slot === 14) {
			const freq = hz(slot === 3 ? low : slot === 14 ? mid : bass + 12);
			tone(backing, at, brass, freq, freq, accent ? .12 : .078, beat * 1.6, .032);
		}
		if (accent) {
			tone(backing, at, 'sine', 99, 33, slot === 0 ? .3 : .18, .53);
			rush(backing, at, 820, 61, .26, .37);
		}
		if (game.sortie?.wave && slot % 2 === 1) {
			const note = hz(slot % 4 === 1 ? high : mid);
			tone(lead, at, 'triangle', note, note, .043, .32);
		}
	};

	let music = -1, sound = -1, flying = false, lastSpeed = -1;
	let damagedShip: number | undefined;
	let muted = false;
	const update = function (game: Game) {
		const now = ctx.currentTime;
		const inCombat = game.page === 'battle';
		const paused = !!game.sortie && !inCombat && game.page !== 'result';
		const scoreLevel = volume(game.prefs.music) * (paused ? .34 : 1);
		const effectLevel = volume(game.prefs.sound);
		if (scoreLevel !== music) {
			music = scoreLevel;
			score.gain.setTargetAtTime(music, now, .045);
		}
		if (effectLevel !== sound) {
			sound = effectLevel;
			effects.gain.setTargetAtTime(sound, now, .018);
		}
		if (inCombat !== flying) {
			action.gain.setTargetAtTime(inCombat ? 1 : 0, now, .025);
			flying = inCombat;
		}
		const speed = inCombat ? Math.round(Math.abs(game.player?.speed ?? 0)) : 0;
		if (speed !== lastSpeed) {
			for (const { motor, hz } of engines) motor.frequency.setTargetAtTime(hz + speed * .74, now, .12);
			drive.gain.setTargetAtTime(.021 + speed * .0013, now, .18);
			vent.frequency.setTargetAtTime(260 + 27 * speed, now, .24);
			lastSpeed = speed;
		}
		if (muted || ctx.state !== 'running') return;
		const ship = game.player;
		if (!game.sortie || !ship || ship.hp > ship.maxHp * .25) damagedShip = undefined;
		else if (inCombat && ship.id !== damagedShip && ship.hp > 0) {
			damagedShip = ship.id;
			tone(action, now, glass, 493, 466, .12, .31);
			tone(action, now + .22, glass, 493, 370, .12, .48);
		}
		if (!paused && battleScore !== inCombat) {
			for (const node of [band.lead, band.backing]) node.gain.setTargetAtTime(0, now, .24);
			band = orchestra();
			battleScore = inCombat;
			tick = inCombat ? (game.sector % 3) * 64 : 0;
			next = game.page === 'result' ? now + 2.3 : now;
		}
		const beat = battleScore ? .54 : .78;
		next = Math.max(now, next);
		while (next < now + .16) {
			if (music > 0) scoreBeat(next, beat, game);
			next += beat / 2;
			tick++;
		}
	};

	const cue = function (name: Cue) {
		if (muted || ctx.state !== 'running') return;
		const now = ctx.currentTime;
		if (name === 'victory' || name === 'defeat') {
			const win = name === 'victory';
			const notes = win ? [50, 57, 62, 66, 69, 74] : [50, 57, 53, 52, 49, 45];
			for (const [i, note] of notes.entries()) {
				const freq = hz(note);
				tone(signal, now + i * .17, brass, freq, freq, .19, 2.75, .071, .63);
			}
			rush(effects, now, 180, win ? 910 : 34, .47, 1.7, .17);
		} else if (name === 'launch') {
			tone(effects, now, strings, 42, 240, .22, 1.12, .29);
			rush(effects, now, 120, 3540, .45, 1.38, .47);
		} else {
			const notes = { select: [62, 69], move: [74], back: [65, 57], order: [69, 74] };
			for (const [i, note] of notes[name].entries()) {
				const freq = hz(note);
				tone(effects, now + i * .061, glass, freq, freq, name === 'move' ? .061 : .12, i ? .31 : .15);
			}
		}
	};

	const ready = new Map<string, number>();
	const events = function (battle: Battle) {
		const player = battle.ships.find(s => s.id === battle.player);
		if (!player || muted || sound <= 0 || ctx.state !== 'running') return;
		const now = ctx.currentTime;
		for (const event of battle.events) {
			if (event.kind === 'disabled') {
				if (event.target === player.target) {
					tone(action, now, glass, 520, 650, .14, .18);
					tone(action, now + .11, glass, 910, 910, .1, .35);
				}
				continue;
			}
			if (event.kind === 'launch' && event.target === player.id && now >= (ready.get('incoming') ?? 0)) {
				ready.set('incoming', now + 1.2);
				for (const delay of [0, .13]) tone(action, now + delay, 'sine', 960, 720, .09, .16, .006, .06);
			}
			if (event.kind === 'hit' && event.breach && (event.target === player.target || event.target === player.id)) {
				tone(action, now, glass, 1120, 130, .14, .36);
				rush(action, now, 4200, 430, .32, .54);
			}
			const id = 'source' in event ? event.source : event.target;
			const ship = battle.ships.find(s => s.id === id);
			if (!ship) continue;
			const near = ship === player;
			const key = near ? 'local-' + event.kind : event.kind;
			if (now < (ready.get(key) ?? 0)) continue;
			ready.set(key, now + (near ? .052 : .14));
			const delta = ship.position.clone().sub(player.position);
			const level = near ? 1 : .54 / (1 + delta.length() * .018);
			const pan = ctx.createStereoPanner();
			pan.pan.value = Math.tanh((delta.x * Math.cos(player.yaw) - delta.z * Math.sin(player.yaw)) / 36) * .79;
			pan.connect(action);
			const out = bus(pan, level);
			const freq = (ship.faction === 'union' ? 477 : ship.faction === 'crown' ? 302 : 642) * (.96 + Math.random() * .08);
			switch (event.kind) {
				case 'beam':
					tone(out, now, strings, freq, freq * .38, .091, .36, .011, .089);
					tone(out, now, 'sine', freq * 1.52, freq * .64, .042, .33);
					rush(out, now, 2540, 530, .15, .29);
					break;
				case 'launch':
					tone(out, now, brass, 135, 35, .26, .54);
					tone(out, now + .04, glass, freq * .4, freq * 2.5, .077, .62);
					rush(out, now, 890, 68, .5, .83);
					break;
				case 'hit': {
					const force = event.heavy ? 1 : .53;
					if (event.shield) {
						tone(out, now, glass, freq * 1.3, freq * 1.05, force * .11, .62);
						tone(out, now, 'sine', 195, 81, force * .17, .45);
					} else {
						tone(out, now, brass, 99, 41, force * .28, .49);
						rush(out, now, 1760, 91, force * .53, .6);
					}
					break;
				}
				case 'destroy':
					tone(out, now, brass, 91, 28, .66, 1.6, .023, .14);
					rush(out, now, 1800, 60, 1.3, 1.7);
					rush(out, now + .14, 360, 34, 1.4, 1.7, .071);
					break;
				case 'ability':
					tone(out, now, glass, freq * .27, freq, .15, 1.1, .15);
					rush(out, now, 190, 2200, .34, 1.17, .18);
					break;
			}
		}
	};
	const focus = function (active: boolean) {
		muted = !active;
		if (muted) void ctx.suspend().catch(() => {});
		else if (ctx.state !== 'running') void ctx.resume().catch(() => {});
	};
	return { update, events, cue, focus, get blocked() { return !muted && ctx.state === 'suspended'; }, dispose() { void ctx.close().catch(() => {}); } };
};

export const createAudio = function () {
	let mixer: ReturnType<typeof createMixer> | undefined;
	let game: Game | undefined;
	const life = new AbortController();
	const blur = function () { mixer?.focus(false); };
	const resume = function () { mixer?.focus(!document.hidden); };
	window.addEventListener('blur', blur, { signal: life.signal });
	window.addEventListener('focus', resume, { signal: life.signal });
	document.addEventListener('visibilitychange', resume, { signal: life.signal });
	return {
		get blocked() { return mixer?.blocked && game && (game.prefs.sound || game.prefs.music); },
		unlock() {
			if (!mixer && typeof AudioContext !== 'undefined') {
				// Denying playback or exhausting the browser's context limit
				// should leave a fully playable silent game.
				let ctx: AudioContext | undefined;
				try {
					ctx = new AudioContext();
					mixer = createMixer(ctx);
				} catch {
					void ctx?.close().catch(() => {});
					return;
				}
				if (game) mixer.update(game);
			}
			resume();
		},
		update(current: Game) { game = current; mixer?.update(current); },
		events(battle: Battle) { mixer?.events(battle); },
		cue(name: Cue) { mixer?.cue(name); },
		dispose() {
			life.abort();
			mixer?.dispose();
			mixer = undefined;
		},
	};
};

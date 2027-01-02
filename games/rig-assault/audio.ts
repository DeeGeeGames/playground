import { isRig, specs } from './armory';
import { rigGait } from './model-rigs';
import { soldierGait } from './model-soldier';
import { createScore, type Cue } from './score';
import type { Battle, Effect, Unit } from './types';

const tau = Math.PI * 2;
const clamp = function (n: number) { return Math.max(-1, Math.min(1, n)); };

// Pre-render the mechanical transients on first interaction, so a missile
// barrage needs only one short sample voice per launch.
type Layer = [source: 'air' | 'tone', at: number, duration: number, fromHz: number, toHz: number, amplitude: number];
const samples = function (ctx: AudioContext) {
	const rate = 24000;
	const clip = function (...layers: Layer[]) {
		const duration = Math.max(...layers.map(l => l[1] + l[2]));
		const sound = ctx.createBuffer(1, Math.ceil(duration * rate), rate);
		const data = sound.getChannelData(0);
		for (const [kind, at, length, start, end, amplitude] of layers) {
			const count = Math.floor(length * rate), first = Math.floor(at * rate);
			let phase = 0, noise = 0;
			for (let i = 0; i < count; i++) {
				const k = 1 - i / count, decay = k * k * k;
				const omega = tau / rate * (end + (start - end) * decay * k * k);
				const volume = amplitude * Math.min(1, i / 44) * decay;
				let v: number;
				if (kind === 'tone') {
					phase += omega;
					v = Math.sin(phase);
				} else {
					const cutoff = Math.min(.97, omega);
					noise += (Math.random() * 2 - 1 - noise) * cutoff;
					v = noise / Math.sqrt(cutoff);
				}
				const p = i + first;
				data[p] = (data[p] ?? 0) + volume * v;
			}
		}
		return sound;
	};
	const launch = clip(['air', 0, .44, 4700, 270, .43], ['tone', .002, .21, 139, 40, .32],
		['air', .049, .62, 1100, 180, .35], ['tone', .051, .33, 722, 204, .054]);
	return {
		click: clip(['air', 0, .056, 4200, 800, .22], ['tone', .003, .083, 953, 620, .12]),
		lock: clip(['tone', 0, .21, 1170, 1100, .17], ['tone', .1, .19, 1170, 1100, .13]),
		alarm: clip(['tone', 0, .35, 485, 224, .21], ['tone', .18, .43, 485, 224, .18]),
		capture: clip(['air', 0, .24, 1900, 770, .16], ['tone', .05, .4, 463, 979, .22]),
		step: clip(['air', 0, .25, 1700, 83, .36], ['tone', .006, .39, 121, 37, .42],
			['air', .061, .3, 638, 170, .21], ['tone', .066, .21, 260, 195, .105], ['air', .13, .27, 3700, 800, .087]),
		boot: clip(['air', 0, .17, 1200, 170, .25], ['air', .026, .13, 4300, 550, .13]),
		auto: clip(['air', 0, .27, 7200, 190, .58], ['tone', .003, .3, 192, 53, .49],
			['air', .062, .36, 650, 142, .31], ['tone', .065, .09, 478, 421, .082]),
		rifle: clip(['air', 0, .144, 6810, 313, .54], ['tone', .001, .13, 312, 76, .33], ['air', .044, .36, 1240, 100, .21]),
		cannon: clip(['air', 0, .33, 8300, 80, .73], ['tone', .002, .59, 167, 33, .68],
			['air', .036, 1.52, 439, 79, .68], ['air', .19, .65, 930, 170, .23], ['tone', .228, .15, 258, 160, .11]),
		lrm: launch, missile: launch, rockets: launch,
		laser: clip(['air', 0, .35, 5000, 340, .29], ['tone', 0, .41, 2300, 261, .21],
			['tone', .012, .46, 2355, 174, .15], ['air', .05, .69, 721, 167, .33]),
		impact: clip(['air', 0, .31, 6300, 250, .5], ['tone', .001, .33, 652, 474, .093],
			['tone', .004, .27, 135, 51, .4], ['air', .073, .53, 1230, 87, .23]),
		collapse: clip(['air', 0, .36, 2650, 232, .48], ['tone', .01, .38, 689, 214, .14],
			['air', .075, .66, 5820, 410, .38], ['tone', .09, .52, 210, 88, .23],
			['air', .19, 1.03, 919, 67, .43], ['tone', .24, .55, 458, 341, .078]),
		kill: clip(['air', 0, .48, 2790, 139, .74], ['tone', 0, .67, 106, 29, .6], ['air', .034, 2.22, 360, 59, .65],
			['air', .144, .64, 3230, 170, .32], ['air', .305, .67, 2240, 150, .22], ['air', .58, .61, 3360, 62, .16]),
	};
};

const bed = function (ctx: AudioContext, kind: 'wind' | 'reactor' | 'rotor' | 'servo', output: AudioNode) {
	const rate = 24000, buffer = ctx.createBuffer(1, rate * 2, rate);
	const data = buffer.getChannelData(0);
	let noise = 0;
	for (let i = 0; i < data.length; i++) {
		const t = tau * i / rate;
		noise += (Math.random() * 2 - 1 - noise) * (kind === 'wind' ? .052 : .132);
		if (kind === 'wind') data[i] = noise * (.86 + .14 * Math.sin(t * .5));
		if (kind === 'reactor') data[i] = noise * .32 + .29 * Math.sin(t * 42) + .15 * Math.sin(t * 84.5) + .08 * Math.sin(t * 125);
		if (kind === 'servo') data[i] = noise * .74 + .17 * Math.sin(t * 314 + .7 * Math.sin(t * 38));
		if (kind === 'rotor') {
			const blade = (.5 + .5 * Math.cos(t * 14)) ** 4;
			data[i] = (noise * 1.35 + .32 * Math.sin(t * 71.5)) * (.23 + blade) + .057 * Math.sin(t * 187);
		}
	}
	const player = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
	player.buffer = buffer;
	player.loop = true;
	gain.gain.value = 0;
	player.connect(gain).connect(pan).connect(output);
	player.start();
	return function (level: number, speed = 1, side = 0) {
		gain.gain.setTargetAtTime(level, ctx.currentTime, .075);
		player.playbackRate.setTargetAtTime(speed, ctx.currentTime, .14);
		pan.pan.setTargetAtTime(side, ctx.currentTime, .12);
	};
};

const distance = function (a: Effect | Unit, b: Unit) {
	return Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y);
};
const side = function (a: Effect | Unit, b: Unit) {
	return clamp(((a.x - b.x) * Math.cos(b.yaw) + (a.z - b.z) * Math.sin(b.yaw)) / Math.max(16, distance(a, b)));
};

const mixer = function (ctx: AudioContext, initial: number) {
	const sounds = samples(ctx), mix = ctx.createGain(), compressor = ctx.createDynamicsCompressor();
	compressor.threshold.value = -11;
	compressor.knee.value = 10;
	compressor.ratio.value = 9;
	compressor.attack.value = .003;
	compressor.release.value = .22;
	// Leave headroom after the compressor's automatic makeup gain.
	const trim = ctx.createGain();
	trim.gain.value = .73;
	mix.gain.value = initial;
	mix.connect(compressor).connect(trim).connect(ctx.destination);
	const wind = bed(ctx, 'wind', mix), motor = bed(ctx, 'reactor', mix);
	const servo = bed(ctx, 'servo', mix), rotor = bed(ctx, 'rotor', mix);

	const play = function (key: keyof typeof sounds, level: number, side = 0, rate = 1, far = 0) {
		const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
		source.buffer = sounds[key];
		source.playbackRate.value = rate * (.965 + Math.random() * .07);
		gain.gain.value = level;
		pan.pan.value = side;
		if (far > 27) {
			const low = ctx.createBiquadFilter();
			low.frequency.value = 7600 / (1 + far / 55);
			source.connect(low).connect(gain);
		} else source.connect(gain);
		gain.connect(pan).connect(mix);
		source.start(ctx.currentTime + Math.min(far / 610, .23));
	};
	let allowance = 5;
	const activity = function (b: Battle, pilot: Unit | undefined) {
		// Distant salvos compete for a shared budget. Always hear local fire,
		// direct hits, nearby kills and changes to the objective.
		const rank = function (e: Effect) {
			const far = pilot ? distance(e, pilot) : Math.hypot(e.x, e.z) * .27 + 100;
			const priority = e.type === 'capture' || (pilot && (e.unit === pilot.id || e.target === pilot.id || e.type === 'kill' && far < 90));
			const key = e.type === 'fire' ? e.kind : e.type;
			const scale = key === 'kill' ? 2 : key === 'cannon' ? 1.63 : key === 'rifle' || key === 'impact' ? .55 : 1;
			return { e, far, priority, key, weight: scale / (1 + far / 58) };
		};
		for (const { e, far, priority, key, weight } of b.effects.map(rank).sort((a, b) => b.weight - a.weight)) {
			if (key === 'capture') {
				play(e.team ? 'alarm' : 'capture', .79);
				continue;
			}
			if (!priority) {
				if (allowance < 1 || weight < .065) continue;
				allowance--;
			}
			const own = e.type === 'fire' && e.unit === pilot?.id;
			const loudness = own ? .91 : Math.min(1, weight * (pilot ? .89 : .48));
			const pan = own ? 0 : pilot ? side(e, pilot) * .79 : clamp(e.x / (b.terrain.map.boundary * .9));
			const rate = key === 'impact' && e.kind === 'rifle' ? 1.35 : key === 'impact' && e.kind === 'cannon' ? .63 : 1;
			play(key, loudness, pan, rate, own ? 0 : far);
			if (key === 'collapse' && e.unit !== e.target) play('step', loudness, pan, .73, far);
		}
	};
	const phases = new WeakMap<Unit, number>();
	const feet = function (u: Unit, pilot: Unit, delta: number) {
		const own = u === pilot, rig = isRig(u.kind);
		if (!rig && (!own || u.kind !== 'soldier')) return;
		const gait = rig ? rigGait(u) : soldierGait(u);
		if (gait.effort <= .003) return;
		const phase = (phases.get(u) ?? 0) + delta * gait.cadence;
		phases.set(u, phase % 1);
		if (phase < 1) return;
		const far = own ? 0 : distance(u, pilot);
		if (far > 86) return;
		const level = own ? .68 : .39 / (1 + far / 29);
		const rate = rig ? Math.sqrt(12 / specs[u.kind].height) : 1;
		play(rig ? 'step' : 'boot', level * gait.effort, own ? 0 : side(u, pilot), rate, far);
	};
	let lastUnit: Unit | undefined, time = 0, locked = false, hot = false, volume = initial;
	const update = function (b: Battle | undefined, level: number, dt: number) {
		if (level !== volume) {
			volume = level;
			mix.gain.setTargetAtTime(volume, ctx.currentTime, .017);
		}
		const pilot = b?.units.find(u => u.id === b.pilot);
		const delta = b && pilot === lastUnit ? Math.min(.25, Math.max(0, b.time - time)) : 0;
		time = b?.time ?? 0;
		if (lastUnit !== pilot) {
			lastUnit = pilot;
			locked = hot = false;
		}
		wind(!b ? 0 : pilot ? .21 : .094);
		if (!b || !pilot) {
			motor(0); servo(0); rotor(0);
		} else {
			const kind = pilot.kind, rig = isRig(kind), speed = Math.hypot(pilot.vx, pilot.vz);
			const rpm = Math.min(1, speed / Math.max(1, specs[kind].speed));
			const twist = Math.min(1, Math.abs(pilot.slewRate) + Math.abs(pilot.turnRate) * .67);
			motor(rig || kind === 'tank' ? .13 + .13 * rpm : 0, kind === 'tank' ? 1.14 + .66 * rpm : .95 + .32 * rpm);
			servo(kind === 'soldier' ? 0 : .19 * twist, .72 + twist * .59);
			let closest: Unit | undefined, near = 211;
			for (const u of b.units) {
				if (u.hp <= 0) continue;
				feet(u, pilot, delta);
				if (u.kind !== 'heli') continue;
				const d = distance(u, pilot);
				if (d < near) { closest = u; near = d; }
			}
			if (closest) rotor(.49 * (1 - near / 211) ** 2, .94 + Math.abs(closest.speed) * .004, side(closest, pilot));
			else rotor(0);
			if (pilot.lock === 1 && !locked) play('lock', .79);
			if (pilot.overheated && !hot) play('alarm', .95);
			locked = pilot.lock === 1; hot = pilot.overheated;
		}
		allowance = Math.min(5, allowance + dt * 23);
		if (b && level > 0 && b.effects.length) activity(b, pilot);
	};
	return { update, click: () => play('click', .67) };
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let level = .6;
	let output: ReturnType<typeof mixer> | undefined;
	let score: ReturnType<typeof createScore> | undefined;
	const unlock = function () {
		if (!window.AudioContext) return;
		if (!ctx) {
			try { ctx = new AudioContext(); } catch { return; }
			output = mixer(ctx, level);
			score = createScore(ctx);
		}
		if (ctx.state !== 'running') void ctx.resume().catch(() => {});
	};
	const update = function (b: Battle | undefined, volume: number, dt: number) {
		level = volume;
		if (ctx?.state === 'running') output?.update(b, level, dt);
	};
	return {
		unlock, update,
		music(cue: Cue, amount: number) {
			if (ctx?.state === 'running') score?.(cue, amount);
		},
		click() { if (ctx?.state === 'running') output?.click(); },
		get locked() { return ctx?.state !== 'running'; },
	};
};

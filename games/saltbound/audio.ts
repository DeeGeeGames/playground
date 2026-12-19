import type { Sim } from './types';

export type Scene = 'menu' | 'sortie' | 'win' | 'loss' | 'ending' | 'orbit';

const themes = {
	menu: 'long-tide', win: 'clear', loss: 'stranded', ending: 'homecoming', orbit: 'lantern-line',
} as const;
const patrol = ['breach', 'undertow', 'bell-diver', 'lock-nine'] as const;
type Suite = typeof patrol[number];
type Track = typeof themes[keyof typeof themes] | Suite;
// The bell motif returns for the choice at the spillway. Save the full
// reprise of the title melody for the confrontation with Venn.
const campaign: readonly Suite[] = [
	'breach', 'undertow', 'bell-diver', 'undertow', 'breach',
	'bell-diver', 'undertow', 'breach', 'bell-diver', 'lock-nine',
];

// Original mono effects in pressure.mp3. Start, length, level, pitch spread,
// and minimum repeat interval. Times in seconds.
const cues = {
	navigate:  [0.08, 0.15, 0.31, 0.026, 0.044],
	confirm:   [0.30, 0.50, 0.34, 0,     0.082],
	back:      [0.88, 0.34, 0.32, 0,     0.078],
	deploy:    [1.30, 2.40, 0.66, 0,     0.56],
	step:      [3.80, 0.75, 0.38, 0.045, 0.12],
	rotary:    [5.40, 0.39, 0.34, 0.071, 0.053],
	railgun:   [6.30, 1.85, 0.89, 0.025, 0.12],
	laser:     [8.20, 0.68, 0.61, 0.044, 0.09],
	missile:   [8.96, 1.66, 0.74, 0.047, 0.39],
	rocket:    [8.96, 1.66, 0.55, 0.022, 0.44],
	shotgun:   [10.7, 1.22, 0.68, 0.052, 0.12],
	plasma:    [12.0, 1.16, 0.76, 0.038, 0.12],
	hit:       [13.25, 0.27, 0.32, 0.104, 0.068],
	impact:    [13.6, 0.68, 0.45, 0.145, 0.066],
	explosion: [14.4, 2.30, 0.79, 0.132, 0.134],
	damage:    [16.8, 1.02, 0.68, 0.084, 0.13],
	alarm:     [17.9, 0.85, 0.32, 0,     0.87],
	lock:      [18.85, 0.49, 0.25, 0,     0.49],
	radio:     [19.45, 0.62, 0.41, 0.031, 0.36],
	cooling:   [20.2, 1.71, 0.59, 0.028, 0.57],
	objective: [22.0, 1.45, 0.45, 0,     0.57],
} as const;
export type Cue = keyof typeof cues;
const unit = function (n: number) { return Math.min(1, Math.max(0, n)); };

const decode = async function (ctx: AudioContext, file: Track | 'pressure', signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${file}.mp3`, { signal });
		if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// Aborted on scene change. A failed download silences only this layer.
	}
	return undefined;
};

const mixer = function (ctx: AudioContext) {
	// Preserve transient detail until overlapping cannon fire reaches the ceiling.
	const ceiling = ctx.createWaveShaper();
	ceiling.curve = Float32Array.from({ length: 1025 }, function (_, i) {
		const x = i / 512 - 1;
		const excess = Math.abs(x) - .72;
		return excess <= 0 ? x : Math.sign(x) * (.72 + .21 * Math.tanh(excess / .21));
	});
	ceiling.connect(ctx.destination);
	const bus = function (parent: AudioNode, gain = 0) {
		const node = ctx.createGain();
		node.gain.value = gain;
		node.connect(parent);
		return node;
	};
	const music = bus(ceiling);
	const effects = bus(ceiling);
	// Compress overlapping salvos independently so neither the score nor
	// the menu confirmations pump when a weapon fires.
	const compressor = ctx.createDynamicsCompressor();
	compressor.threshold.value = -12;
	compressor.knee.value = 8;
	compressor.ratio.value = 4;
	compressor.attack.value = .004;
	compressor.release.value = .19;
	compressor.connect(bus(effects, .49));
	const world = bus(compressor);
	const drive = bus(world);
	const wind = bus(world);
	const spindle = bus(world);
	const motor = ctx.createOscillator();
	motor.type = 'triangle';
	motor.connect(spindle);
	motor.start();
	const jump = function () {
		const start = ctx.currentTime;
		const sweep = bus(world);
		sweep.gain.setValueAtTime(0, start);
		sweep.gain.linearRampToValueAtTime(.18, start + .58);
		sweep.gain.exponentialRampToValueAtTime(.001, start + 1.85);
		for (const ratio of [1, 1.5, 2.006]) {
			const engine = ctx.createOscillator();
			engine.type = 'triangle';
			engine.frequency.setValueAtTime(43 * ratio, start);
			engine.frequency.exponentialRampToValueAtTime(245 * ratio, start + .6);
			engine.frequency.exponentialRampToValueAtTime(49 * ratio, start + 1.6);
			engine.connect(sweep);
			engine.start(start);
			engine.stop(start + 1.9);
		}
	};
	const lifetime = new AbortController();
	const ready = new Map<string, number>();
	let bank: AudioBuffer | undefined;
	let queued: { cue: Cue; pan: number; volume: number; expires: number } | undefined;
	let engine: AudioBufferSourceNode | undefined;
	let nextUpdate = 0;
	let energy = 0;
	let speed = 0;
	let spin = 0;
	let stalled = false;
	let alternateStep = false;
	let alternateGun = false;
	let active = false;
	let track: Track | undefined;
	let request: AbortController | undefined;
	let song: { fade: GainNode; sources: AudioBufferSourceNode[]; drums: GainNode } | undefined;

	const play = function (cue: Cue, pan: number, volume: number) {
		if (volume <= 0 || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
		if (!bank) {
			queued = { cue, pan, volume, expires: performance.now() + 260 };
			return;
		}
		const now = ctx.currentTime;
		// A distant weapon should never consume the player's next shot.
		const key = volume < .65 ? 'distant-' + cue : cue;
		if ((ready.get(key) ?? 0) > now) return;
		const [start, length, level, spread, cooldown] = cues[cue];
		ready.set(key, now + cooldown);
		const source = ctx.createBufferSource();
		source.buffer = bank;
		const pitch = 1 + spread * (2 * Math.random() - 1);
		// The original rack cue contains three launches 124 ms apart. Two
		// pitched takes at 60 ms spacing match the six-round pod ripple.
		source.playbackRate.value = cue === 'rocket' ? pitch * 124 / 60 : pitch;
		const position = ctx.createStereoPanner();
		position.pan.value = Math.max(-.92, Math.min(.92, pan));
		const ui = cue === 'navigate' || cue === 'confirm' || cue === 'back';
		source.connect(position).connect(bus(ui ? effects : world, level * unit(volume)));
		let offset = start;
		if (cue === 'step' && alternateStep) offset += .8;
		if (cue === 'rotary' && alternateGun) offset += .46;
		if (cue === 'step') alternateStep = !alternateStep;
		if (cue === 'rotary') alternateGun = !alternateGun;
		source.start(now, offset, length);
		if (cue === 'rocket') {
			const second = ctx.createBufferSource();
			second.buffer = bank;
			second.playbackRate.value = source.playbackRate.value;
			second.connect(position);
			second.start(now + .18, offset, length);
		}
	};

	const automate = function () {
		const now = ctx.currentTime;
		engine?.playbackRate.setTargetAtTime(.86 + speed * .69, now, .16);
		drive.gain.setTargetAtTime(active && !stalled ? .104 + speed * .104 : 0, now, .14);
		// Audible wind-up and run-down, tucked below the cannon at full speed.
		motor.frequency.setTargetAtTime(58 + spin * 164, now, .041);
		spindle.gain.setTargetAtTime(active ? spin * (.014 + .096 * (1 - spin)) : 0, now, .032);
		wind.gain.setTargetAtTime(active ? .043 + speed * .061 : .026, now, .28);
		song?.drums.gain.setTargetAtTime(energy, now, .48);
	};
	void decode(ctx, 'pressure', lifetime.signal).then(function (buffer) {
		if (lifetime.signal.aborted || !buffer) return;
		bank = buffer;
		const loop = function (output: AudioNode, offset: number, length: number) {
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.loop = true;
			source.loopStart = offset;
			source.loopEnd = offset + length;
			source.connect(output);
			source.start(ctx.currentTime, offset);
			return source;
		};
		engine = loop(drive, 23.6, 3);
		loop(wind, 26.7, 8);
		automate();
		if (queued && queued.expires > performance.now()) play(queued.cue, queued.pan, queued.volume);
		queued = undefined;
	});

	const change = async function (next: Track) {
		if (track === next) return;
		track = next;
		active = patrol.some(suite => suite === next);
		energy = speed = spin = 0;
		stalled = false;
		request?.abort();
		if (song) {
			song.fade.gain.setTargetAtTime(0, ctx.currentTime, .079);
			for (const source of song.sources) source.stop(ctx.currentTime + .51);
			song = undefined;
		}
		automate();
		const loading = new AbortController();
		request = loading;
		const buffer = await decode(ctx, next, loading.signal);
		if (loading.signal.aborted || !buffer) return;
		// Each combat track stores its bed followed by its matching
		// percussion and overdrive stem. Both use a single sample clock.
		const fade = bus(music);
		const drums = bus(fade, energy);
		const start = ctx.currentTime + .016;
		const duration = buffer.duration / (active ? 2 : 1);
		const sources = (active ? [fade, drums] : [fade]).map(function (output, i) {
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.loop = next !== 'clear' && next !== 'stranded';
			source.loopStart = i * duration;
			source.loopEnd = (i + 1) * duration;
			source.connect(output);
			source.start(start, source.loopStart);
			return source;
		});
		fade.gain.setTargetAtTime(active ? .94 : 1, start, active ? .19 : .035);
		song = { fade, sources, drums };
	};

	return {
		play,
		jump,
		change,
		update(intensity: number, motion: number, sim?: Sim) {
			if (!active || ctx.currentTime < nextUpdate) return;
			nextUpdate = ctx.currentTime + .047;
			const spool = sim ? Math.max(sim.mounts[0].spin, sim.mounts[1].spin) : 0;
			if (Math.abs(intensity - energy) < .01 && Math.abs(motion - speed) < .01 &&
				spool === spin && !!sim?.shutdown === stalled) return;
			energy = unit(intensity);
			speed = unit(motion);
			spin = spool;
			stalled = !!sim?.shutdown;
			automate();
		},
		mix(score: number, fx: number, paused: boolean) {
			music.gain.setTargetAtTime(score * (paused ? .22 : 1), ctx.currentTime, .042);
			effects.gain.setTargetAtTime(fx, ctx.currentTime, .018);
			world.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, .022);
		},
		dispose() {
			lifetime.abort();
			request?.abort();
			motor.stop();
			ceiling.disconnect();
		},
	};
};

export const createAudio = function () {
	let ctx: AudioContext | undefined;
	let output: ReturnType<typeof mixer> | undefined;
	let scene: Scene = 'menu';
	let track: Track = 'long-tide';
	let score = .65;
	let fx = .80;
	let paused = false;
	let disposed = false;
	let pending = false;
	let deployments = 0;

	const mix = function () { output?.mix(score, fx, paused); };
	const unlock = function () {
		if (disposed || document.hidden || typeof AudioContext !== 'function') return;
		try {
			ctx ??= new AudioContext();
			if (ctx.state !== 'running' && (!pending || navigator.userActivation?.isActive)) {
				pending = true;
				void ctx.resume().catch(() => {}).finally(function () { pending = false; });
			}
			if (output) return;
			output = mixer(ctx);
			mix();
			void output.change(track);
		} catch {
			// Audio may be unavailable in an embedded browser.
		}
	};
	const visibility = function () {
		if (!ctx) return;
		if (document.hidden) void ctx.suspend().then(function () {
			if (!document.hidden) unlock();
		}).catch(() => {});
		else unlock();
	};
	document.addEventListener('visibilitychange', visibility);

	return {
		unlock,
		jump() { output?.jump(); },
		locked() { return !!ctx && ctx.state !== 'running'; },
		play(cue: Cue, pan = 0, volume = 1) {
			if (fx && !document.hidden) output?.play(cue, pan, volume);
		},
		setVolume(music: number, effects: number) {
			if (score === music && fx === effects) return;
			score = unit(music);
			fx = unit(effects);
			mix();
		},
		setScene(next: Scene, missionIndex?: number) {
			if (scene === next) return;
			scene = next;
			if (next !== 'sortie') track = themes[next];
			else if (missionIndex !== undefined) track = campaign[missionIndex] ?? 'breach';
			else track = patrol[deployments++ % patrol.length] ?? 'breach';
			void output?.change(track);
		},
		pause(value: boolean) {
			if (paused === value) return;
			paused = value;
			mix();
		},
		update(intensity: number, speed: number, sim?: Sim) { output?.update(intensity, speed, sim); },
		dispose() {
			disposed = true;
			document.removeEventListener('visibilitychange', visibility);
			output?.dispose();
			output = undefined;
			void ctx?.close().catch(() => {});
			ctx = undefined;
		},
	};
};

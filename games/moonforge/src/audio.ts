// The Moonforge theme continues across the machine and fitting room.
export type Scene = 'title' | 'forge' | 'dress' | 'training' | 'woods' | 'bridge' | 'castle' | 'win' | 'loss';
type Track = Exclude<Scene, 'dress'>;

// steel.mp3: offset and duration in seconds, level, retrigger delay, pitch spread,
// number of variations. Each consecutive variation has 70 ms of padding.
const clips = {
	move: [0.08, 0.21, 0.25, 0.046, 0.01, 1],
	confirm: [0.36, 0.61, 0.41, 0.083, 0.00, 1],
	back: [1.04, 0.41, 0.34, 0.084, 0.00, 1],
	machine: [1.52, 1.93, 0.46, 0.450, 0.00, 1],
	born: [3.52, 1.64, 0.51, 0.450, 0.00, 1],
	cloth: [5.23, 0.57, 0.36, 0.090, 0.05, 1],
	armor: [5.87, 0.85, 0.45, 0.110, 0.04, 1],
	swing: [6.79, 0.37, 0.35, 0.068, 0.06, 3],
	hit: [8.11, 0.36, 0.56, 0.073, 0.08, 3],
	guard: [9.40, 0.63, 0.49, 0.072, 0.06, 1],
	parry: [10.10, 1.16, 0.58, 0.120, 0.02, 1],
	hurt: [11.33, 0.70, 0.59, 0.148, 0.06, 1],
	kill: [12.10, 0.61, 0.40, 0.095, 0.09, 2],
	warn: [13.46, 0.38, 0.43, 0.181, 0.00, 1],
	shot: [13.91, 0.42, 0.31, 0.087, 0.06, 1],
	clear: [14.40, 1.61, 0.43, 0.370, 0.00, 1],
	step: [16.08, 0.19, 0.16, 0.095, 0.09, 3],
	boss: [16.86, 1.85, 0.47, 0.520, 0.00, 1],
	heal: [18.78, 0.89, 0.42, 0.165, 0.00, 1],
} as const;
export type Cue = keyof typeof clips;

const decode = async function(ctx: AudioContext, name: Track | 'steel', signal: AbortSignal) {
	try {
		const response = await fetch(`./audio/${name}.mp3`, { signal });
		if (response.ok && !signal.aborted) return await ctx.decodeAudioData(await response.arrayBuffer());
	} catch {
		// A scene can change mid-download. Failed tracks shouldn't disable other audio.
	}
	return undefined;
};

const mixer = function(ctx: AudioContext, musicLevel: number, effectsLevel: number) {
	const master = ctx.createDynamicsCompressor();
	master.threshold.value = -6;
	master.knee.value = 4;
	master.ratio.value = 15;
	master.attack.value = 0.001;
	master.release.value = 0.16;
	// Leave headroom for simultaneous steel impacts and monster cries.
	const trim = ctx.createGain();
	trim.gain.value = 0.78;
	master.connect(trim).connect(ctx.destination);
	const bus = function(parent: AudioNode, level = 1) {
		const node = ctx.createGain();
		node.gain.value = level;
		node.connect(parent);
		return node;
	};
	const effects = bus(master, effectsLevel);
	const action = bus(effects);
	const music = bus(master, musicLevel);
	const duck = bus(music);
	const curtain = bus(duck);
	const filter = ctx.createBiquadFilter();
	filter.frequency.value = 20000;
	filter.Q.value = -3;
	filter.connect(curtain);

	let request: AbortController | undefined;
	let song: AudioBufferSourceNode | undefined;
	let envelope: GainNode | undefined;
	const change = async function(track: Track) {
		request?.abort();
		envelope?.gain.setTargetAtTime(0, ctx.currentTime, 0.094);
		song?.stop(ctx.currentTime + 0.61);
		song = undefined;
		envelope = undefined;
		request = new AbortController();
		const { signal } = request;
		const buffer = await decode(ctx, track, signal);
		if (!buffer || signal.aborted) return;
		song = ctx.createBufferSource();
		song.buffer = buffer;
		song.loop = true;
		envelope = bus(filter, 0);
		song.connect(envelope);
		envelope.gain.setTargetAtTime(0.48, ctx.currentTime, 0.034);
		song.start();
	};

	const bankRequest = new AbortController();
	const history = new Map<Cue, { time: number; take: number }>();
	let bank: AudioBuffer | undefined;
	let pending: { cue: Cue; expires: number } | undefined;
	const play = function(cue: Cue) {
		if (document.hidden || (ctx.state !== 'running' && !navigator.userActivation?.isActive)) return;
		if (!bank) {
			pending = { cue, expires: performance.now() + 320 };
			return;
		}
		const now = ctx.currentTime;
		const [start, duration, level, interval, spread, count] = clips[cue];
		const last = history.get(cue);
		if (last && now - last.time < interval) return;
		const take = ((last?.take ?? -1) + 1) % count;
		history.set(cue, { time: now, take });
		const source = ctx.createBufferSource();
		source.buffer = bank;
		source.playbackRate.value = 1 + spread * (2 * Math.random() - 1);
		const menu = cue === 'move' || cue === 'confirm' || cue === 'back';
		source.connect(bus(menu ? effects : action, level));
		source.start(now, start + take * (duration + 0.07), duration);
		if (cue === 'warn' || cue === 'hurt' || cue === 'parry' || cue === 'born' || cue === 'boss' || cue === 'clear') {
			duck.gain.cancelScheduledValues(now);
			duck.gain.setTargetAtTime(0.52, now, 0.013);
			duck.gain.setTargetAtTime(1, now + duration * 0.29, 0.13);
		}
	};
	void decode(ctx, 'steel', bankRequest.signal).then(function(buffer) {
		if (!buffer || bankRequest.signal.aborted) return;
		bank = buffer;
		if (pending && pending.expires > performance.now()) play(pending.cue);
		pending = undefined;
	});

	return {
		change, play,
		pause(paused: boolean) {
			filter.frequency.setTargetAtTime(paused ? 920 : 20000, ctx.currentTime, 0.04);
			curtain.gain.setTargetAtTime(paused ? 0.35 : 1, ctx.currentTime, 0.038);
			action.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, 0.015);
		},
		volume(score: number, sfx: number) {
			music.gain.setTargetAtTime(score, ctx.currentTime, 0.02);
			effects.gain.setTargetAtTime(sfx, ctx.currentTime, 0.02);
		},
		dispose() {
			request?.abort();
			bankRequest.abort();
			master.disconnect();
		},
	};
};

export const createAudio = function() {
	let ctx: AudioContext | undefined;
	let audio: ReturnType<typeof mixer> | undefined;
	let track: Track = 'title';
	let music = 0.75;
	let effects = 0.85;
	let paused = false;
	let disposed = false;
	let resuming = false;
	const unlock = function() {
		if (disposed || document.hidden || typeof AudioContext !== 'function') return;
		try {
			ctx ??= new AudioContext({ latencyHint: 'interactive' });
			// A pad may wake the game before the browser allows audio.
			if (ctx.state !== 'running' && (!resuming || navigator.userActivation?.isActive !== false)) {
				resuming = true;
				void ctx.resume().catch(function() {}).finally(function() { resuming = false; });
			}
			if (audio) return;
			audio = mixer(ctx, music, effects);
			audio.pause(paused);
			void audio.change(track);
		} catch {
			// Leave play available if the host blocks Web Audio.
		}
	};
	const visibility = function() {
		if (!ctx) return;
		if (!document.hidden) return unlock();
		void ctx.suspend().then(function() {
			if (!document.hidden) unlock();
		}).catch(function() {});
	};
	document.addEventListener('visibilitychange', visibility);
	// Touch browsers may grant activation only when the finger lifts.
	window.addEventListener('pointerup', unlock);
	return {
		unlock,
		get ready() { return ctx?.state === 'running'; },
		scene(name: Scene) {
			const next = name === 'dress' ? 'forge' : name;
			if (next === track) return;
			track = next;
			void audio?.change(track);
		},
		sound(cue: Cue) {
			if (effects > 0) audio?.play(cue);
		},
		pause(next: boolean) {
			if (next === paused) return;
			paused = next;
			audio?.pause(paused);
		},
		volume(score: number, sfx: number) {
			if (music === score && effects === sfx) return;
			music = Math.min(1, Math.max(0, score));
			effects = Math.min(1, Math.max(0, sfx));
			audio?.volume(music, effects);
		},
		dispose() {
			disposed = true;
			document.removeEventListener('visibilitychange', visibility);
			window.removeEventListener('pointerup', unlock);
			audio?.dispose();
			audio = undefined;
			void ctx?.close().catch(function() {});
			ctx = undefined;
		},
	};
};

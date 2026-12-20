type Track = 'title' | 'combat' | 'boss' | 'won' | 'lost';
export type AudioMode = Track | 'draft' | 'pause';

// Eight bars per line. The opening call climbs D–F–A, the answer descends
// against a change of bass. A major third replaces the minor on extraction.
const march = [38, 38, 34, 36, 38, 41, 31, 33];
const lift = [34, 36, 38, 38, 34, 36, 41, 33];
const siege = [38, 38, 39, 36, 38, 38, 34, 33];
const home = [38, 34, 41, 36, 31, 33, 38, 38];
const call = [
	[62, 65, 69], [74, 72, 69], [70, 69, 65], [67, 64, 60],
	[62, 65, 69], [72, 69, 65], [67, 70, 74], [76, 73, 69],
];
const reply = [
	[74, 72, 70], [72, 67, 64], [65, 69, 74], [77, 76, 72],
	[74, 69, 70], [67, 72, 76], [77, 72, 69], [73, 76, 81],
];

type Voice = 'pad' | 'lead' | 'pluck' | 'bass' | 'fifth';
type Drum = 'kick' | 'snare' | 'hat' | 'crash';

// The string pair and lead run in stereo, with slightly different tuning
// in each ear. One source pitch per instrument keeps the bank small.
const voices = {
	pad: [50, 6.2], lead: [65, 3], pluck: [69, 1], bass: [36, 1.7], fifth: [48, 1],
} as const;
const instrument = function (ctx: AudioContext, voice: Voice) {
	const [key, seconds] = voices[voice];
	const hz = 440 * 2 ** ((key - 69) / 12);
	const rate = 24000;
	const buffer = ctx.createBuffer(voice === 'bass' ? 1 : 2, seconds * rate, rate);
	for (let side = 0; side < buffer.numberOfChannels; side++) {
		const wave = buffer.getChannelData(side);
		const spread = side ? 1 : -1;
		const sin = Math.sin;
		let low = 0;
		for (let i = 0; i < wave.length; i++) {
			const t = i / rate;
			const p = 2 * Math.PI * t * hz;
			const q = p * (1 + spread * .004);
			if (voice === 'pad') {
				wave[i] = .43 * sin(p) + .27 * sin(q) + .15 * sin(q * 2) + .09 * sin(p * 3.003);
			} else if (voice === 'lead') {
				const bend = .22 * sin(t * 32) * Math.min(1, t * 3);
				const angle = q + bend;
				const reed = .66 * sin(angle) + .31 * sin(p * 2) + .14 * sin(angle * 3) + .09 * sin(q * 5);
				wave[i] = Math.tanh(1.4 * reed);
			} else if (voice === 'pluck') {
				wave[i] = sin(q + 1.6 * sin(p * 2) * Math.exp(-13 * t)) * Math.exp(-6 * t);
			} else if (voice === 'bass') {
				wave[i] = Math.tanh(1.5 * sin(p) + .6 * sin(p * 2) + .4 * sin(p * 3) * Math.exp(-8 * t));
			} else {
				const drive = 1.7 + 4 * Math.exp(-14 * t);
				low += .38 * (Math.tanh(drive * (sin(q) + .73 * sin(q * 1.5) + .38 * sin(p * 3))) - low);
				wave[i] = low;
			}
		}
	}
	return buffer;
};

export const createScore = function (ctx: AudioContext, out: AudioNode, drum: (name: Drum) => AudioBuffer) {
	const bank = new Map<Voice, AudioBuffer>();
	let track: Track = 'title';
	let next = 0;
	let tick = 0;
	let reprise = 0;
	let step = 0;
	let bus: GainNode | undefined;
	const echo = ctx.createDelay();
	echo.delayTime.value = .35;
	const feedback = ctx.createGain();
	feedback.gain.value = .27;
	echo.connect(feedback).connect(echo);
	feedback.connect(out);

	const beat = function (target: GainNode) {
		const title = track === 'title';
		const boss = track === 'boss';
		const won = track === 'won';
		const lost = track === 'lost';
		const ending = won || lost;
		const driving = !title && !ending;
		const bar = Math.floor(tick / 16) % 8;
		const count = tick % 16;
		const phrase = Math.floor(tick / 128) % 4;
		const chorus = phrase % 2 === 1;
		const chords = ending ? home : boss && !chorus ? siege : chorus ? lift : march;
		const root = chords[bar] ?? 38;
		const major = root === 38 ? won : root !== 31;
		const notes = [root + 24, root + 24 + (major ? 4 : 3), root + 31, root + 36];

		const play = function (buffer: AudioBuffer, level: number, rate = 1, length = 0, attack = .002, wet = false) {
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.playbackRate.value = rate;
			const gain = ctx.createGain();
			gain.gain.value = level;
			source.connect(gain).connect(target);
			if (wet) gain.connect(echo);
			source.start(next);
			if (length) {
				const end = next + step * length;
				gain.gain.setValueAtTime(0, next);
				gain.gain.linearRampToValueAtTime(level, next + attack);
				gain.gain.setTargetAtTime(0, end, .024);
				source.stop(end + .16);
			}
		};
		const note = function (voice: Voice, key: number, length: number, level: number) {
			const buffer = bank.get(voice) ?? instrument(ctx, voice);
			bank.set(voice, buffer);
			const rate = 2 ** ((key - voices[voice][0]) / 12);
			const attack = voice === 'pad' ? .23 : voice === 'lead' ? .042 : .004;
			play(buffer, level, rate, length, attack, voice === 'lead' || voice === 'pluck');
		};
		if (!count) {
			for (const interval of [12, major ? 16 : 15, 19]) note('pad', root + interval, 16, driving ? .085 : .127);
			if (!bar && !lost) play(drum('crash'), .22);
		}
		const breakdown = phrase === 2 && bar < 4 && !boss;
		const kicks = boss ? [0, 3, 6, 8, 10, 11, 14] : bar % 2 ? [0, 2, 6, 10, 14] : [0, 3, 6, 8, 11];
		if (driving && !breakdown) {
			if (kicks.includes(count)) play(drum('kick'), .41);
			if (count % 8 === 4) play(drum('snare'), .32);
			if (count % 2 === 0) play(drum('hat'), count % 4 ? .18 : .1, count % 4 ? .93 : 1.18);
			if (bar === 7 && count > 12) play(drum('snare'), (count - 11) * .066, .82 + (count - 12) * .06);
			if (kicks.includes(count) || (boss && count % 2 === 0)) {
				note('bass', root + (count === 14 ? 7 : 0), 1.7, .16);
				note('fifth', root + 12, count === 0 ? 2.6 : 1.1, .131);
			}
		} else if (count === 0 || (count === 10 && !lost)) {
			note('bass', root, 5, .13);
			if (!lost) play(drum('kick'), .28, .86);
		}
		if ((chorus || title || breakdown) && count % 2 === 0) {
			const index = [0, 2, 3, 1, 2, 0, 1, 2][count / 2] ?? 0;
			note('pluck', notes[index] ?? 62, 3, count % 4 ? .048 : .071);
		}
		if (lost || breakdown || (boss && !chorus && bar === 2)) return;
		const index = [0, 6, 10].indexOf(count);
		const key = (chorus ? reply : call)[bar]?.[index];
		if (key === undefined) return;
		const melody = won ? notes[index] ?? 62 : key;
		note('lead', melody - (title && !chorus ? 12 : 0), index === 1 ? 3 : 5.5, .135);
	};
	const schedule = function () {
		if (!bus || ctx.state !== 'running') return;
		if (next < ctx.currentTime) next = ctx.currentTime + .01;
		while (next < ctx.currentTime + .32) {
			beat(bus);
			next += step;
			tick++;
		}
	};
	const timer = window.setInterval(schedule, 65);
	return {
		change(name: AudioMode) {
			if (name === 'pause' || name === 'draft' || (track === name && bus)) return;
			bus?.gain.setTargetAtTime(0, ctx.currentTime, .054);
			bus = ctx.createGain();
			bus.connect(out);
			// A warden can interrupt a phrase. On return, take the second
			// ending instead of restarting the opening riff each encounter.
			if (name === 'boss') reprise = (Math.floor(tick / 128) + 1) * 128;
			tick = name === 'combat' && track === 'boss' ? reprise : 0;
			next = ctx.currentTime + .015;
			track = name;
			step = 15 / { title: 96, combat: 128, boss: 148, won: 105, lost: 75 }[track];
			schedule();
		},
		dispose() {
			window.clearInterval(timer);
			feedback.disconnect();
		},
	};
};

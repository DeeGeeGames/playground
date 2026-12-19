import type { Band } from './voices';

export type Song = 'menu' | 'ending' | 'silent' | number;

const minor = [0, 2, 3, 5, 7, 8, 10];
const major = [0, 2, 4, 5, 7, 9, 11];
const dorian = [0, 2, 3, 5, 7, 9, 10];
const phrygian = [0, 1, 3, 5, 7, 8, 10];

interface Tune {
	key: number;
	bpm: number;
	scale: readonly number[];
	lead: 'reed' | 'brass' | 'keys';
	kick: readonly number[];
	bass: string;
	chart: string;
}

// Each bar has a chord root, then the top line in eighths. Scale degrees
// continue into the next octave as 8, 9, A, B, C. Dashes tie and dots rest.
// The front eight bars are the hook, the back eight the answering phrase.
const menu: Tune = {
	key: 57, bpm: 116, scale: dorian, lead: 'reed',
	kick: [0, 6, 8, 11], bass: '1--.1.5.8--.5.8.',
	chart: `
		1:5-3-2.13 4:6--5.4-3 7:2-2.4.57 1:8---..35
		1:5-3-2.13 4:6--5.678 7:9-7-5.42 1:3---1---
		3:3..57-8- 4:6--4.321 1:3-1.5--- 7:..2.4-52
		3:3..57-8- 4:B--A.986 5:7.5-2.5- 7:4-2-.123`,
};
const stages: readonly Tune[] = [
	{ // Open water
		key: 55, bpm: 144, scale: major, lead: 'brass',
		kick: [0, 3, 6, 8, 10, 14], bass: '1.1.5.8.1.1.5.8.',
		chart: `
			1:8--5.356 5:7-5-2--3 6:6.6-5.38 4:6---4-56
			1:8--5.358 5:9-7-5--7 4:B-A-8.65 5:5---..57
			6:3.3-1.36 3:5-3-2.35 4:4.4-6.48 5:7--5-...
			6:3.3-1.36 3:7-5-3.57 4:8--6.456 5:5.7-9---`,
	},
	{ // The docks
		key: 53, bpm: 132, scale: dorian, lead: 'reed',
		kick: [0, 3, 7, 8, 11, 14], bass: '1--8..15.1-.8.5.',
		chart: `
			1:1.3.5--3 1:.1.35-78 7:7-4.2.47 4:6-4-.321
			1:1.3.5--3 1:.1.35-78 7:9--8.7-5 4:6---.454
			4:8.8--654 3:5-3-..35 2:6..4.246 7:7--42--.
			4:8.8--654 3:7-5-..57 2:9-.6.4-6 5:5--3.2-3`,
	},
	{ // Molten metal
		key: 52, bpm: 156, scale: phrygian, lead: 'brass',
		kick: [0, 2, 5, 6, 8, 10, 13, 14], bass: '111.1.5.111.8.5.',
		chart: `
			1:5.5.6-54 2:2-4-6-42 1:5.5.8-75 6:6---..43
			1:5.5.6-54 2:2-4-6-89 4:8-6-4.34 2:2---..21
			6:3..31-33 4:4--3.143 1:5.55..35 1:8---7-54
			6:3..31-33 4:4--3.146 2:9.9.6-42 2:2--1.234`,
	},
	{ // Neon waterfront
		key: 58, bpm: 126, scale: minor, lead: 'keys',
		kick: [0, 4, 8, 12], bass: '1.8..15.1.8..15.',
		chart: `
			6:.35-8-53 7:.47-9-74 1:8.5-3.58 3:7--5.352
			6:.35-8-53 7:.47-9-78 5:7.5-2.57 1:8---..53
			4:1.4-6.48 7:7-4.2-47 3:5.3.7.35 1:3-12.35-
			4:4.6-8.6A 7:9-7.4-79 5:5-7-9--7 1:8.5--3.1`,
	},
	{ // Storm line
		key: 54, bpm: 168, scale: minor, lead: 'reed',
		kick: [0, 6, 9, 10, 15], bass: '1..15.8..15.8..5',
		chart: `
			1:3--2.135 7:4.2-4-57 6:6--5.368 5:7.5-2---
			1:3--2.135 7:4.2-4-79 6:A-8-6.38 7:7---.754
			4:4.1.4.68 1:5--3..15 7:7.4.2.47 3:5---3-57
			4:8.4.6.8A 1:8--5..38 6:6.3.6-58 7:9---7-54`,
	},
	{ // Crown
		key: 53, bpm: 150, scale: minor, lead: 'brass',
		kick: [0, 2, 3, 6, 8, 10, 11, 14], bass: '1.111.5.1.118.5.',
		chart: `
			1:8---5.38 6:6-8-A-86 4:4---6.48 5:7-5-2-57
			1:8---5.38 6:A-8-6-8A 7:9--7.459 5:7.5-2---
			6:3-13..68 7:4-24..79 1:5-35..8A 1:C---A-85
			4:6-46..8A 3:7-57..9A 6:8--6.356 7:7-9-B-97`,
	},
];
const ending: Tune = {
	key: 58, bpm: 96, scale: major, lead: 'keys',
	kick: [0, 6, 8], bass: '1---..5.8---5...',
	chart: `
		1:5-3-2.13 4:6--5.4-3 5:2-2.3.57 6:8---..35
		1:5-3-2.13 4:6--5.678 5:9-7-5.32 1:1---....
		6:3--5.6-8 3:7--5.3-2 4:4-1.6--5 1:3---..35
		6:8--6.5-3 3:7--5.3-2 4:4-6-8-6- 5:5---..23`,
};

export const arrange = function (song: Exclude<Song, 'silent'>) {
	const tune = song === 'menu' ? menu : song === 'ending' ? ending : stages[song] ?? menu;
	const step = 15 / tune.bpm;
	const bars = tune.chart.trim().split(/\s+/);
	const pitch = function (degree: number) {
		const index = degree - 1;
		return tune.key + 12 * Math.floor(index / 7) + (tune.scale[index % 7] ?? 0);
	};

	const perform = function (band: Band, tick: number, time: number) {
		const bar = Math.floor(tick / 16) % 32;
		const beat = tick % 16;
		const bridge = bar >= 16 && bar < 24;
		const reprise = bar >= 24;
		const full = !bridge || bar >= 20;
		const fill = bar % 8 === 7 && beat >= 10;
		const chart = bars[reprise ? bar - 24 : bridge ? bar - 8 : bar];
		if (!chart) return;
		const root = Number(chart[0]);
		const triad = [pitch(root), pitch(root + 2), pitch(root + 4)];
		const low = pitch(root) - (root >= 4 ? 24 : 12);

		if (beat === 0 && bar % 8 === 0) band.drum('crash', time, 0.21);
		if (tune.kick.includes(beat) && (full || beat % 8 === 0)) band.drum('kick', time, beat % 8 ? 0.32 : 0.42);
		if (fill) {
			if (beat % 2 === 0 || beat >= 13) band.drum(beat < 13 ? 'snare' : 'tom', time, 0.22, 1.18 - (beat - 10) * 0.08);
		} else if (full ? beat % 8 === 4 : beat === 8) {
			band.drum('snare', time, 0.29);
		}
		if (beat % 2 === 0 || (reprise && beat % 4 === 3)) {
			band.drum('hat', time, beat % 4 === 2 ? 0.1 : 0.05, beat === 14 ? 0.56 : 1);
		}

		const line = full ? tune.bass : '1-------5-------';
		const bass = Number(line[beat]);
		if (bass) {
			const len = 1 + (line.slice(beat + 1).match(/^-*/)?.[0].length ?? 0);
			band.note('bass', low + (bass === 8 ? 12 : bass === 5 ? 7 : 0), time, step * len * 0.87, 0.23);
		}
		if (beat === 0) {
			triad.forEach(function (tone, i) {
				band.note('pad', tone > tune.key + 11 ? tone - 12 : tone, time, step * 15, bridge ? 0.092 : 0.053, i * 0.55 - 0.55);
			});
		}
		if (!bridge && (beat === 0 || beat === 6 || beat === 10)) {
			const guitar = low < 43 ? low + 12 : low;
			const length = (beat === 0 ? 4 : 2) * step;
			band.note('drive', guitar, time, length, 0.081, -0.55);
			band.note('drive', guitar + 7.03, time, length, 0.067, 0.52);
		}
		if ((bridge || reprise || bar % 4 === 3) && beat % 2 === 0) {
			const tone = triad[beat % 8 === 6 ? 1 : beat % 8 / 2] ?? tune.key;
			band.note('keys', tone + 12, time, step * 2, bridge ? 0.09 : 0.058, beat % 4 ? -0.48 : 0.48);
		}
		if (beat % 2 !== 0 || !full) return;
		const pos = 2 + beat / 2;
		const degree = parseInt(chart[pos] ?? '.', 16);
		if (!degree) return;
		const tied = chart.slice(pos + 1).match(/^-*/)?.[0].length ?? 0;
		const len = step * (tied * 2 + 1.7);
		const voice = bridge ? 'keys' : tune.lead;
		band.note(voice, pitch(degree) + 12, time, len, voice === 'keys' ? 0.2 : 0.148);
		if (reprise) band.note('reed', pitch(degree + 5), time, len, 0.079, 0.28);
	};
	return { step, perform, key: tune.key };
};

import type { Channel, Voice } from './instruments';

export type Track = 'title' | 'briefing' | 'flight' | 'boss' | 'ending' | 'silent';

// Written in C, transposed as a band. Each line is one chord and a bar of
// sixteenths. Lower case is the upper octave, dash holds, dot rests.
type Root = 'C' | 'D' | 'E' | 'F' | 'G' | 'A';
type Phrase = readonly (readonly [Root, string])[];
const home: Phrase = [
	['F', 'A--- c-d- e--- --d-'],
	['G', 'd--- --G- G-A- B---'],
	['A', 'c--- e--- a--- g-e-'],
	['E', 'B--- ---- ..G- A-B-'],
	['F', 'c--- --G- A--- c-d-'],
	['G', 'd--- g--- ---- f-e-'],
	['D', 'f--- e-d- A--- --c-'],
	['G', 'B--- d--- G--- E-G-'],
];
const harbor: Phrase = [
	['C', 'G--A c--- .G-- E-G-'],
	['G', 'B--- .A-G ---- D-E-'],
	['A', 'E--G A--c ---e --d-'],
	['F', 'c--- ---- ..E- F-E-'],
	['C', 'G--A c--- .G-- e---'],
	['E', 'd--- B-c- B--- G---'],
	['F', 'A--G F--E --F- A-c-'],
	['G', 'd--- ---- ---c B-A-'],
];
const pass: Phrase = [
	['D', 'A-A. .A-c d--- A---'],
	['F', 'c.A- --G- F--- --G-'],
	['C', 'E-G. .G-A G-E- D---'],
	['G', 'B--- --A- G--- D-G-'],
	['D', 'A-A. .A-c d--- e---'],
	['F', 'f.e- --d- c-A- G---'],
	['A', 'E--G A--B c-d- e---'],
	['G', 'd--- ---- .c-B A-G-'],
];
const glass: Phrase = [
	['A', 'e--- --e- ..c- .A--'],
	['E', '.... GAB- ---d B---'],
	['F', 'A--c --e- ..f- .e--'],
	['C', '.... d-c- G--- --E-'],
	['D', 'F--A --c- ..A- .d--'],
	['A', '.... cde- ---d c---'],
	['F', 'e--- f--- a--- g---'],
	['E', 'e--- ---- .B-c B-G-'],
];
const north: Phrase = [
	['F', '..c- ---- ..e- ----'],
	['C', '..G- G--- E--- ....'],
	['D', '..A- ---- ..d- ----'],
	['A', 'c--- ---- .... e-g-'],
	['F', 'a--- ---- g-e- ----'],
	['G', '..d- ---- G--- B---'],
	['E', 'e--- ---- --B- d---'],
	['A', 'c--- ---- ---- ....'],
];
const storm: Phrase = [
	['E', 'E--B -E-B E--B -E-B'],
	['F', 'c--- ---- B-A- G-F-'],
	['E', 'E--B -E-B E--B -E-B'],
	['D', 'A--- --d- ---- c-A-'],
	['A', 'e--A -e-A e--A -e-A'],
	['F', 'f--- e-f- a--- g-e-'],
	['D', 'd--e -f-e d--A -G-F'],
	['E', 'E--- ---- .... E-F-'],
];
const dawn: Phrase = [
	['C', 'e--- ---- d-c- G---'],
	['G', 'd--- ---- --B- c-d-'],
	['A', 'e--- g-e- a--- ----'],
	['F', 'g-f- ---- --e- c---'],
	['D', 'A--- d--- f--- e-d-'],
	['E', 'e--- ---- B--- c-B-'],
	['F', 'A-c- ---- ---- e---'],
	['G', 'd--- ---- ---- ....'],
];
const pursuit: Phrase = [
	['A', 'A.A- ..A- e--- .d-c'],
	['F', 'A.A- ..A- f--- .e-d'],
	['D', 'D.D- ..D- A--- .G-F'],
	['E', 'B--- G--- E--- .G-B'],
	['A', 'A.A- ..A- e--- .g-a'],
	['G', 'g--- d--- B--- G---'],
	['F', 'f-e- c-A- f-e- c-A-'],
	['E', 'B--- ---- --dc B-G-'],
];
// The last guardian answers the title melody in the relative minor.
const lastGuard: Phrase = [
	['A', 'A--A c-d- e--- e-d-'],
	['E', 'B--- G-B- e--d -B-G'],
	['F', 'c--c e-f- a--- g-e-'],
	['D', 'd--- .A-d f--- edcA'],
	['A', 'e--- .e-g a--g -e-c'],
	['G', 'd--- .d-g B--c -d-B'],
	['F', 'c-A- e-c- f-e- c-A-'],
	['E', 'B--- ---- E-G- B-d-'],
];
const horizon: Phrase = [
	// Pip's knock through the bedroom wall. Two short, three long.
	['F', 'c.c. G--- A--- G---'],
	['E', 'B--- ---- ---- ....'],
	['D', 'd--- ---- ..A- B-c-'],
	['A', 'e--- ---- ---- ....'],
	['F', 'a--- ---- --g- e---'],
	['G', 'd--- ---- B--- d---'],
	['C', 'c--- ---- ---- ----'],
	['C', '.... .... .... ....'],
];

// Bass notes are scale offsets above the chord root, with the same rhythm
// notation as the melody.
interface Region {
	phrase: Phrase;
	bridge: Phrase;
	lead: Voice;
	bpm: number;
	key: number;
	kicks: readonly number[];
	bass: string;
}
const coast: Region = {
	phrase: harbor, bridge: dawn, lead: 'brass', bpm: 134, key: 62,
	kicks: [0, 6, 8, 11], bass: '0--0..7-0--4--7-',
};
const regions: readonly Region[] = [
	coast,
	{
		phrase: pass, bridge: glass, lead: 'pulse', bpm: 146, key: 60,
		kicks: [0, 3, 6, 8, 10, 14], bass: '0--0..4-0-0-4-7-',
	},
	{
		phrase: glass, bridge: north, lead: 'brass', bpm: 124, key: 59,
		kicks: [0, 4, 8, 12], bass: '0-7-0-7-0-7-0-74',
	},
	{
		phrase: north, bridge: horizon, lead: 'keys', bpm: 118, key: 63,
		kicks: [0, 7, 10], bass: '0---..40--7---4-',
	},
	{
		phrase: storm, bridge: pursuit, lead: 'pulse', bpm: 154, key: 58,
		kicks: [0, 3, 7, 10, 14], bass: '0--0-40-0--0-47-',
	},
	{
		phrase: dawn, bridge: home, lead: 'brass', bpm: 144, key: 64,
		kicks: [0, 2, 6, 8, 11, 14], bass: '0-0-4-7-0--4--7-',
	},
];

const scale = [0, 2, 4, 5, 7, 9, 11];
const pitch = function (degree: number) {
	return (scale[degree % 7] ?? 0) + 12 * Math.floor(degree / 7);
};
const roll = [0, 4, 7, 9, 4, 7, 9, 11];
const march = [0, 0, 4, 0, 7, 0, 4, 7];
const battleKicks = [0, 2, 3, 6, 8, 10, 11, 14];
const duration = function (line: string, beat: number) {
	let count = 1;
	while (line.charAt(beat + count) === '-') count++;
	return count;
};

export const arrange = function (track: Track, mission: number) {
	const boss = track === 'boss';
	const flight = track === 'flight';
	const finale = boss && mission === regions.length - 1;
	const region = flight || boss ? regions[mission] ?? coast : coast;
	const base = flight || boss ? region.key : 60;
	const bassLine = boss ? '0.000.7.0.000.7.' : region.bass;
	const tempo = { title: 112, briefing: 96, flight: region.bpm, boss: 166, ending: 90, silent: 120 };
	const step = 15 / tempo[track];
	const parts = {
		title: [home, dawn, home, horizon],
		briefing: [horizon, north],
		flight: [region.phrase, region.bridge, region.phrase, home],
		boss: finale ? [lastGuard, pursuit, lastGuard, home] : [pursuit, storm, pursuit, region.phrase],
		ending: [horizon, home, dawn, horizon],
		silent: [],
	};
	const bars = parts[track].flat().map(function ([chord, line]) {
		return { root: 'CDEFGAB'.indexOf(chord), notes: line.replaceAll(' ', '') };
	});

	const play = function ({ note, clip }: Channel, tick: number, t: number) {
		const bar = Math.floor(tick / 16) % bars.length;
		const current = bars[bar];
		if (!current) return;
		const { root, notes } = current;
		const beat = tick % 16;
		const section = Math.floor(bar / 8);
		const lift = section >= 2 || boss;
		const quiet = track === 'briefing' || (track === 'ending' && (section === 0 || section === 3));
		const signal = quiet && bar === 0;
		const breakDown = section === 1 && flight && bar % 8 < 4;
		const fill = bar % 8 === 7 && beat >= 12;
		const first = bar % 8 === 0 && beat === 0;
		const halfTime = !lift && (region.phrase === north || track === 'title');

		if (!quiet && !breakDown) {
			if (first) clip('crash', t, 0.12, 0.9, -0.3);
			if ((boss ? battleKicks : region.kicks).includes(beat)) clip('kick', t, 0.29);
			if (fill || (halfTime ? beat === 8 : beat % 8 === 4)) {
				clip('snare', t, beat % 4 === 0 ? 0.23 : 0.13, fill ? 0.82 + (beat - 12) * 0.09 : 1);
			}
			if (beat % 2 === 0 || boss) {
				clip('hat', t, beat % 4 === 2 ? 0.092 : 0.058, beat % 4 === 2 ? 0.81 : 1.17, 0.35);
			}
		}

		const bass = '01234567'.indexOf(bassLine.charAt(beat));
		if (quiet || breakDown) {
			if (beat === 0) note('bass', base - 24 + pitch(root), t, 12 * step, 0.1);
		} else if (bass >= 0) {
			const length = (duration(bassLine, beat) - 0.22) * step;
			note('bass', base - 24 + pitch(root + bass), t, length, bass === 0 ? 0.19 : 0.13);
		}
		if (beat === 0) {
			for (const offset of [0, 2, 4]) {
				const key = base - 12 + pitch(root + offset);
				const side = offset === 2 ? -0.52 : 0.52;
				note('strings', key + side * 0.11, t, step * 15, 0.068, side);
			}
		}
		if (!signal && beat % 2 === 0) {
			const offset = (boss ? march : roll)[beat / 2] ?? 0;
			const key = base - (boss ? 12 : 0) + pitch(root + offset);
			note('keys', key, t, step * (quiet ? 4 : 1.8), quiet ? 0.081 : 0.055, beat % 4 ? -0.6 : 0.5);
		}
		const degree = 'CDEFGABcdefgab'.indexOf(notes.charAt(beat));
		if (degree < 0) return;
		const count = duration(notes, beat);
		const length = (count - 0.13) * step;
		const lead = flight ? region.lead : 'brass';
		const voice = quiet || breakDown ? 'bell' : boss ? 'pulse' : lead;
		note(voice, base + pitch(degree), t, length, quiet && !signal ? 0.105 : 0.182, -0.08);
		if (lift && !quiet && count >= 3) {
			note('brass', base - 12.06 + pitch(degree), t + 0.017, length, 0.098, 0.21);
		}
	};
	return { step, base, play };
};

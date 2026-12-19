import { missionAt, type Formation } from './campaign';

export const craft = {
	dart: { frame: 3, width: 56, hp: 3 },
	fort: { frame: 4, width: 106, hp: 23 },
	blade: { frame: 5, width: 62, hp: 4 },
	mine: { frame: 6, width: 47, hp: 2 },
	rail: { frame: 7, width: 110, hp: 12 },
	bomber: { frame: 8, width: 93, hp: 16 },
};
export type Drone = keyof typeof craft;
export type Spawn = { at: number; y: number; kind: Drone | 'pod' | 'storm'; drift: number };

export const makeWaves = function (level: number) {
	const timeline: Spawn[] = [];
	const waves = missionAt(level).waves;
	const arrange = function (formation: Formation, i: number) {
		const t = 1.4 + i * 5;
		const mirror = (i + level) % 2 ? -1 : 1;
		const add = function (kind: Spawn['kind'], delay: number, y: number, drift = 0) {
			timeline.push({ at: t + delay, kind, y: 270 + mirror * y, drift: drift * mirror });
		};
		const train = function (delay: number, y: number, count: number, drift: number) {
			for (let n = 0; n < count; n++) add('dart', delay + n * 0.32, y, drift);
		};
		switch (formation) {
			case 'train':
				train(0, 0, 6, 32);
				train(2.4, 100, 4, -65);
				break;
			case 'twins':
				train(0, -100, 6, 74);
				train(1, 100, 6, -74);
				break;
			case 'dive':
				for (let n = 0; n < 8; n++) add('blade', n * 0.46, n % 2 ? 158 : -158, n % 2 ? -84 : 84);
				break;
			case 'flock':
				for (let n = -3; n <= 3; n++) {
					add('dart', Math.abs(n) * 0.35, n * 56, 10);
					add('dart', 2.5 + Math.abs(n) * 0.22, n * 51, -22);
				}
				break;
			case 'gate':
				for (let n = -3; n <= 3; n++) {
					if (n !== 1) add('mine', 0, n * 59);
					if (n !== -1) add('mine', 2.2, n * 59);
				}
				break;
			case 'pincer':
				add('fort', 0, -116, 36);
				add('fort', 0.7, 116, -36);
				train(2.3, 0, 4, -80);
				break;
			case 'rain':
				add('bomber', 0, 0, 125);
				for (let n = 0; n < 6; n++) add('mine', 0.7 + n * 0.63, (n % 3 - 1) * 146);
				break;
			case 'rescue':
				add('pod', 0, -108);
				train(1.5, 95, 5, 50);
				break;
			case 'fort':
				add('fort', 0, 0, 54);
				train(2, -106, 5, 42);
				break;
			case 'weave':
				train(0, -40, 8, 125);
				train(1, 40, 8, -125);
				break;
			case 'ace':
				add('bomber', 0, -94, 72);
				add('bomber', 1.3, 94, -72);
				add('blade', 3, 0);
				break;
			case 'curtain':
				for (let n = -2; n <= 2; n++) if (n !== -1) add('rail', 0, n * 91);
				train(2, -80, 6, 55);
				break;
			case 'sweep':
				for (let n = -2; n <= 2; n++) add('rail', (n + 2) * 0.75, n * 74);
				break;
			case 'battery':
				add('rail', 0, 0);
				add('rail', 1.8, -134);
				add('rail', 1.8, 134);
				break;
			case 'cross':
				add('rail', 0, -82);
				add('rail', 0, 82);
				add('fort', 0.6, 0, 44);
				train(2, -155, 5, 64);
				break;
			case 'swarm':
				for (let n = 0; n < 5; n++) train(n * 0.85, (n - 2) * 65, 4, n % 2 ? 49 : -49);
		}
		if (level === 4 && formation !== 'rescue') add('storm', 1.1, 0);
	};
	waves.forEach(arrange);
	return timeline.sort((a, b) => a.at - b.at);
};

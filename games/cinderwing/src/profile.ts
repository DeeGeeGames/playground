import { missions, type Loadout, type Mode } from './campaign';
import { challenges, countCrew, grade, type Flight } from './flight';

const key = 'deegee.cinderwing.v1';
interface RecordBook {
	score: number;
	rescued: number;
	grade: string;
	medal: boolean;
}
export interface Profile {
	book: RecordBook[];
	bestRush: number;
	mode: Mode;
	gun: Loadout['gun'];
	kit: Loadout['kit'];
	music: number;
	sound: number;
	muted: boolean;
}

const readField = function (value: unknown, key: string): unknown {
	if (typeof value === 'object' && value !== null && Object.hasOwn(value, key)) return Reflect.get(value, key);
	return undefined;
};
const number = function (value: unknown, max: number, initial = 0) {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : initial;
};
const choice = function (value: unknown, fallback: Mode = 0) {
	return value === 0 || value === 1 || value === 2 ? value : fallback;
};

export const parse = function (data: unknown): Profile {
	const records = readField(data, 'book');
	let locked = false;
	const book = missions.map(function (_, i) {
		const record: unknown = !locked && Array.isArray(records) ? records[i] : null;
		const g = readField(record, 'grade');
		const grade = typeof g === 'string' && /^[SABC]$/.test(g) ? g : '';
		locked = !grade;
		return {
			grade,
			medal: !locked && readField(record, 'medal') === true,
			score: locked ? 0 : number(readField(record, 'score'), Number.MAX_SAFE_INTEGER),
			rescued: locked ? 0 : number(readField(record, 'rescued'), 7),
		};
	});
	const clears = book.filter(r => r.grade).length;
	const gun = choice(readField(data, 'gun'));
	const kit = choice(readField(data, 'kit'));
	return {
		book,
		bestRush: number(readField(data, 'bestRush'), Number.MAX_SAFE_INTEGER),
		mode: choice(readField(data, 'mode'), 1),
		gun: gun <= clears ? gun : 0,
		kit: kit * 2 <= clears ? kit : 0,
		music: number(readField(data, 'music'), 10, 6),
		sound: number(readField(data, 'sound'), 10, 8),
		muted: readField(data, 'muted') === true,
	};
};

export const loadProfile = function () {
	try {
		const raw = localStorage.getItem(key);
		if (raw === null) return parse(null);
		const data: unknown = JSON.parse(raw);
		return Array.isArray(readField(data, 'book')) ? parse(data) : undefined;
	} catch { return undefined; }
};
const keepBest = function (r: RecordBook, result: RecordBook) {
	if (!result.grade) return;
	if (!r.grade || 'SABC'.indexOf(result.grade) < 'SABC'.indexOf(r.grade)) r.grade = result.grade;
	r.score = Math.max(r.score, result.score);
	r.rescued |= result.rescued;
	r.medal ||= result.medal;
};

export const storeProfile = function (profile: Profile) {
	try {
		// Another tab may have cleared flights since this session started.
		const latest = loadProfile();
		if (!latest) return false;
		profile.bestRush = Math.max(latest.bestRush, profile.bestRush);
		profile.book.forEach(function (entry, i) {
			const other = latest.book[i];
			if (other) keepBest(entry, other);
		});
		localStorage.setItem(key, JSON.stringify(profile));
		return true;
	}
	catch { return false; }
};

export const cleared = function (p: Profile) { return p.book.filter(r => r.grade).length; };
export const saved = function (p: Profile) { return p.book.reduce((n, r) => n + countCrew(r.rescued), 0); };
export const fit = function (p: Profile): Loadout {
	return { gun: p.gun, kit: p.kit, mode: p.mode, wing: saved(p) >= 6 };
};

export const record = function (p: Profile, f: Flight) {
	const r = p.book[f.level];
	if (!r || f.state !== 'clear' || f.rush) return [];
	const unlocked: string[] = [];
	const first = !r.grade;
	const crew = saved(p);
	const challenge = challenges[f.level];
	const medal = challenge?.earned(f) ?? false;
	if (medal && !r.medal && challenge) unlocked.push(challenge.name + ' medal');
	keepBest(r, { grade: grade(f), rescued: f.rescued, score: f.score, medal });
	if (first) {
		if (f.level === 0) unlocked.push('Fan cannon');
		if (f.level === 1) unlocked.push('Seeker cannon', 'Dynamo field');
		if (f.level === 3) unlocked.push('Wildfire missiles');
		if (f.level === 5) unlocked.push('Boss rush');
	}
	if (crew < 6 && saved(p) >= 6) unlocked.push('Wingmate');
	if (crew < 18 && saved(p) === 18) unlocked.push('Full crew ending');
	return unlocked;
};

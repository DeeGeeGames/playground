const key = 'deegeegames.tidebreak.v1';

const number = function(value: unknown, max: number, fallback = 0) {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : fallback;
};

const records = function(raw: unknown, count: number, max: number) {
	return Array.from({ length: count }, function(_, i) {
		return Array.isArray(raw) ? number(raw[i], max) : 0;
	});
};

const parse = function(raw: unknown) {
	const data: Record<string, unknown> = raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw)) : {};
	return {
		music: number(data['music'], 10, 7),
		effects: number(data['effects'], 10, 9),
		rumble: data['rumble'] !== false,
		level: number(data['level'], 2, 1),
		medals: records(data['medals'], 18, 4),
		best: records(data['best'], 3, 99999),
	};
};

export const load = function() {
	try {
		const raw = localStorage.getItem(key);
		if (raw === null) return parse(null);
		const data: unknown = JSON.parse(raw);
		if (typeof data !== 'object' || !data || !('medals' in data) || !Array.isArray(data.medals)) return;
		return parse(data);
	} catch {
		return undefined;
	}
};

export const openRecords = function() {
	const loaded = load();
	return { data: loaded ?? parse(null), readable: !!loaded };
};

export const save = function(data: ReturnType<typeof parse>) {
	try {
		// A settings change in a second tab must not roll back newer victories.
		const latest = load();
		if (!latest) return false;
		data.medals = data.medals.map((grade, i) => Math.max(grade, latest.medals[i] ?? 0));
		data.best = data.best.map((streak, i) => Math.max(streak, latest.best[i] ?? 0));
		localStorage.setItem(key, JSON.stringify(data));
		return true;
	} catch {
		return false;
	}
};

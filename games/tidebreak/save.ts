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
		return parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
	} catch {
		return parse(null);
	}
};

export const save = function(data: ReturnType<typeof load>) {
	try {
		localStorage.setItem(key, JSON.stringify(data));
		return true;
	} catch {
		return false;
	}
};

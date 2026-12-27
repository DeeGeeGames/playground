import { parseCareer, storageKey, type Career } from './career';

// A tab may remain open while another tab advances a campaign or voyage.
// Compare the actual stored snapshot, including after a browser Back restore.
export const openLog = function (store: () => Pick<Storage, 'getItem' | 'setItem'>) {
	let snapshot: string | null = null;
	let available = true;
	let data: unknown;
	try {
		snapshot = store().getItem(storageKey);
		data = JSON.parse(snapshot ?? '{}');
		available = !!data && typeof data === 'object' && !Array.isArray(data);
	} catch {
		available = false;
	}
	const career = parseCareer(data);
	// Keep a damaged voyage recoverable even when the campaign still loads.
	if (data && typeof data === 'object' && 'haul' in data && data.haul != null && !career.haul) available = false;
	const changed = function () {
		try { return store().getItem(storageKey) !== snapshot; }
		catch { return false; }
	};
	const save = function (career: Career) {
		if (!available) return 'unavailable';
		try {
			// A failed read here must abort the write, even if the store accepts it.
			if (store().getItem(storageKey) !== snapshot) return 'conflict';
			const next = JSON.stringify(career);
			store().setItem(storageKey, next);
			snapshot = next;
			return 'saved';
		} catch { return 'unavailable'; }
	};
	return { available, career, changed, save };
};

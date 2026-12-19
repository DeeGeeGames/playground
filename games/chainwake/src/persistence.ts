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
	} catch {
		available = false;
	}
	const changed = function () {
		try { return store().getItem(storageKey) !== snapshot; }
		catch { return false; }
	};
	const save = function (career: Career) {
		try {
			if (changed()) return 'conflict';
			const next = JSON.stringify(career);
			store().setItem(storageKey, next);
			snapshot = next;
			return 'saved';
		} catch { return 'unavailable'; }
	};
	return { available, career: parseCareer(data), changed, save };
};

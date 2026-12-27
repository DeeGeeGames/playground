type SaveStore = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

// Keep the exact value a session loaded. A restored tab must not silently
// replace a different campaign, even if both use the same save format.
export const createSaveSlot = function (key: string, storage: () => SaveStore = () => localStorage) {
	let checkpoint: string | null | undefined;
	let changed = false;

	return {
		get changed() { return changed; },
		protect() { checkpoint = undefined; },
		read() {
			checkpoint = undefined;
			changed = false;
			checkpoint = storage().getItem(key);
			return checkpoint;
		},
		write(raw: string | null) {
			if (checkpoint === undefined) return false;
			try {
				const store = storage();
				changed = store.getItem(key) !== checkpoint;
				if (changed) return false;
				if (raw === null) {
					if (!store.removeItem) return false;
					store.removeItem(key);
				} else store.setItem(key, raw);
				checkpoint = raw;
				return true;
			} catch {
				return false;
			}
		},
	};
};

import { createSpatialIndex } from 'ecspresso/plugins/spatial/spatial-index';
import type { Point } from './types';

// Broad phase on the map plane. Keep roster order for equal-time hits, and
// leave height, exact surfaces and live health checks to the caller.
export const indexFootprints = function<T extends Point>(items: readonly T[], radius: (item: T) => number) {
	const grid = createSpatialIndex<number>();
	const slots: number[] = [];
	const rebuild = function () {
		grid.rebuild(items.map(function (item, id) {
			const r = radius(item);
			return { id, x: item.x, y: item.z, halfWidth: r, halfHeight: r };
		}));
	};
	rebuild();

	// Each query replaces the previous result for this index.
	const candidates: T[] = [];
	const collect = function (): readonly T[] {
		candidates.length = 0;
		for (const slot of slots) {
			const item = items[slot];
			if (item) candidates.push(item);
		}
		return candidates;
	};
	return {
		rebuild,
		along(from: Point, to: Point) {
			grid.queryRectInto(Math.min(from.x, to.x), Math.min(from.z, to.z),
				Math.max(from.x, to.x), Math.max(from.z, to.z), slots);
			return collect();
		},
		near(point: Point, radius: number) {
			grid.queryRadiusInto(point.x, point.z, radius, slots);
			return collect();
		},
	};
};

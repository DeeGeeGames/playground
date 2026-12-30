import type { InstancedBufferAttribute } from 'three';

// Each batch packs live instances at the start of its buffer. Three measures
// update ranges in scalar components, including all 16 entries of a matrix.
export const uploadInstances = function (attribute: InstancedBufferAttribute | null, count: number) {
	if (!attribute || !count) return;
	attribute.clearUpdateRanges();
	attribute.addUpdateRange(0, count * attribute.itemSize);
	attribute.needsUpdate = true;
};

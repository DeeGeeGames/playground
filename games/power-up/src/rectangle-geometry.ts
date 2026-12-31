import { beamEntry } from 'ecspresso/plugins/physics/collision';

export interface Point { readonly x: number; readonly y: number }
export interface Box extends Point { readonly width: number; readonly height: number }
export interface Beam { from: Point; to: Point; width: number }

export const validateBeam = function (beam: Readonly<Beam>) {
	if (![beam.from.x, beam.from.y, beam.to.x, beam.to.y, beam.width].every(Number.isFinite)
		|| beam.width <= 0 || !Number.isFinite(Math.hypot(beam.to.x - beam.from.x, beam.to.y - beam.from.y))
		|| (beam.from.x === beam.to.x && beam.from.y === beam.to.y)) {
		throw new RangeError('Beams require finite distinct endpoints and a positive finite width.');
	}
};

// Box centers already include collider offsets. Pass only the dimensions as the shape.
export const centeredBox = function (box: Box) {
	return { position: box, shape: { width: box.width, height: box.height } };
};

export const beamOverlap = function (beam: Readonly<Beam>, box: Box): number | undefined {
	validateBeam(beam);
	return beamEntry(beam.from, beam.to, beam.width, centeredBox(box), true);
};

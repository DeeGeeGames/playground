import { BufferGeometry, Group, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import { beamAngle, beamRange, torpedoAngle, torpedoRange } from './combat-stats';

// Show the weapons' central plane in tactical view. An elevated contact can
// project into the sector while out of range; the firing solution uses 3D distance.
export const bearings = function () {
	const model = new Group();
	const sector = function (color: number, angle: number, range: number) {
		const points: Vector3[] = [];
		const edge = function (a: number, r: number) {
			return new Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r);
		};
		for (const sign of [-1, 1]) {
			points.push(edge(angle * sign, 10), edge(angle * sign, range));
			for (let i = 0; i < 90; i++) {
				const theta = i * angle * sign / 90;
				points.push(edge(theta, range), edge(theta + angle * sign / 90, range));
				if (i % 5 === 0) points.push(edge(theta, range - (i % 15 === 0 ? 4 : 2)), edge(theta, range));
			}
		}
		const lines = new LineSegments(new BufferGeometry().setFromPoints(points),
			new LineBasicMaterial({ color, transparent: true, opacity: .51, depthWrite: false }));
		model.add(lines);
		return lines;
	};
	const beam = sector(0x51deff, beamAngle, beamRange);
	const torpedo = sector(0xffca68, torpedoAngle, torpedoRange);
	return {
		model,
		dispose() {
			for (const lines of [beam, torpedo]) {
				lines.geometry.dispose();
				lines.material.dispose();
			}
		},
	};
};

import { ARSENAL, FIELD, mix } from './field';
import type { Beam } from './weapons';

export const MAX_LASER_BURNS = 2048;
const spacing = 0.8;

export interface LaserBurn extends Beam {
	readonly life: number;
	readonly expiresAt: number;
}

export const expireLaserBurns = function (burns: Map<string, LaserBurn>, elapsed: number) {
	// All hits in a run use the same power, which can only increase.
	for (const [key, burn] of burns) {
		if (burn.expiresAt > elapsed) break;
		burns.delete(key);
	}
};

export const traceLaserBurns = function (
	burns: Map<string, LaserBurn>, previous: Beam | undefined, impact: Beam, elapsed: number, power: number,
) {
	const start = previous ?? impact;
	// Fill in the sweep between fixed steps, but never connect across an interruption in firing.
	const steps = Math.ceil(Math.hypot(impact.x - start.x, impact.z - start.z) / (spacing / 2));
	const life = ARSENAL.laser.burnDuration * power;
	const expiresAt = elapsed + life;
	for (let index = 0; index <= steps; index++) {
		const fraction = steps === 0 ? 1 : index / steps;
		const cellX = Math.round(mix(start.x, impact.x, fraction) / spacing);
		const cellZ = Math.round(mix(start.z, impact.z, fraction) / spacing);
		const x = cellX * spacing;
		const z = cellZ * spacing;
		if (Math.abs(x) > FIELD.halfWidth || z < FIELD.far || z > FIELD.near) continue;
		const key = `${cellX},${cellZ}`;
		if (burns.get(key)?.expiresAt === expiresAt) continue;
		// Reheating refreshes a spot instead of stacking it, and keeps oldest hits first.
		burns.delete(key);
		burns.set(key, { x, z, radius: impact.radius, life, expiresAt });
	}
	while (burns.size > MAX_LASER_BURNS) {
		const oldest = burns.keys().next();
		if (!oldest.done) burns.delete(oldest.value);
	}
};

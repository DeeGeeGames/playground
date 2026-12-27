import type { Body } from './game';
import type { Strike } from './lore';
import { angle, clamp, distance, heading, type Point } from './world';

export const landing = 0.78;
export const leapDuration = 0.4;
export const dodgeDuration = 0.42;
export const evadeWindow = dodgeDuration * 0.87;
export const dodgeCost = 20;
export const biteCost = 8;
export const pounceCost = 24;
export const biteArc = 1.28;
export const moveName = { snap: 'Bite', flurry: 'Double bite', rush: 'Rush', quake: 'Slam', frost: 'Frost howl' };
export const radius = function(strike: Strike) {
	return strike === 'frost' ? 5.8 : strike === 'quake' ? 4.3 : strike === 'rush' ? 1.75 : 2.9;
};

export const reaches = function(a: Body, point: Point) {
	if (distance(a, point) > radius(a.strike)) return false;
	return a.strike !== 'snap' && a.strike !== 'flurry' || Math.abs(angle(heading(a, point) - a.yaw)) < biteArc;
};

// A rush threatens each point at a different time. Find when the leading
// edge of the charge reaches the wolf, including on the flanks.
const rushContact = function(a: Body, point: Point) {
	const start = a.windup > 0 ? a : a.start;
	const length = distance(start, a.aim);
	if (!length) return;
	const dx = (a.aim.x - start.x) / length, dz = (a.aim.z - start.z) / length;
	const x = point.x - start.x, z = point.z - start.z;
	const along = x * dx + z * dz;
	const r = radius('rush');
	const chord = r * r - (x * dz - z * dx) ** 2;
	if (chord < 0) return;
	const half = Math.sqrt(chord);
	if (along + half < 0 || along - half > length) return;
	return leapDuration * Math.max(0, along - half) / length;
};

export const warning = function(a: Body, hero: Point) {
	const flying = a.move === 'leap' && !a.follow && !a.stun;
	if (a.windup <= 0 && !flying) return;
	const rush = a.strike === 'rush', slam = a.strike === 'quake';
	const contact = rush ? rushContact(a, hero) : undefined;
	const exposed = rush ? contact !== undefined : slam ? distance(a.aim, hero) <= radius('quake') : reaches(a, hero);
	const flight = slam ? leapDuration * landing : rush ? contact ?? leapDuration : 0;
	const remaining = a.windup + flight - (flying ? a.elapsed : 0);
	// Takeoff and landing can each round up to a separate simulation tick.
	const window = evadeWindow - (flight && !flying ? 1 / 60 : 0);
	return { fill: clamp(1 - remaining / (a.tell + flight), 0, 1), urgent: exposed && remaining > 0 && remaining <= window };
};

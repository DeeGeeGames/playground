import { ARSENAL, BREACH_TARGET, clamp } from './field';
import type { Point } from './field';

export type MountKind = 'cannon' | 'rocket' | 'laser' | 'bomb';

export interface Aim {
	readonly yaw: number;
	readonly range: number;
}

export interface Beam extends Point {
	readonly radius: number;
}

interface MountBase {
	readonly x: number;
	readonly height: number;
	readonly barrel: number;
	yaw: number;
	range: number;
	readyAt: number;
	beam: Beam | undefined;
}

interface RocketVolley {
	readonly target: Point;
	readonly focused: boolean;
	readonly radius: number;
	readonly count: number;
	nextRound: number;
	nextAt: number;
}

export interface RocketMount extends MountBase {
	readonly kind: 'rocket';
	volley: RocketVolley | undefined;
}

export interface BombMount extends MountBase {
	readonly kind: 'bomb';
	volley: { readonly radius: number; remaining: number; nextAt: number } | undefined;
}

export type Mount = RocketMount | BombMount | (MountBase & { readonly kind: 'cannon' | 'laser' });

export const aimFrom = function (from: Point, to: Point): Aim {
	const dx = to.x - from.x;
	const dz = to.z - from.z;
	return { yaw: Math.atan2(dx, dz), range: Math.hypot(dx, dz) };
};

export const angleDelta = function (from: number, to: number): number {
	const delta = to - from;
	return Math.atan2(Math.sin(delta), Math.cos(delta));
};

export const outwardYaw = function (rigYaw: number, mountX: number): number {
	return rigYaw + Math.sign(mountX) * Math.PI / 2;
};

export const createMount = function (
	kind: MountKind, index: number, rig: Point & { yaw: number }, readyAt: number,
): Mount {
	// The starter occupies index zero. Every other slot extends the same left/right rack.
	const tier = Math.floor((index - 1) / 2);
	const x = index === 0 ? 0 : (index % 2 === 1 ? 1 : -1) * (4.47 + tier * 1.65);
	if (kind === 'bomb') return { kind, x, height: 0.8, barrel: 0.95, yaw: rig.yaw, range: 0, readyAt, beam: undefined, volley: undefined };
	const height = index === 0 ? 1.5 : 1.16;
	const barrel = kind === 'cannon' ? (index === 0 ? 1.3 : 1.6) : kind === 'rocket' ? 1.55 : 1.3;
	const pivot = { x: rig.x + Math.cos(rig.yaw) * x, z: rig.z - Math.sin(rig.yaw) * x };
	const aim = aimFrom(pivot, BREACH_TARGET);
	const center = outwardYaw(rig.yaw, x);
	const yaw = x === 0 ? aim.yaw : center + clamp(angleDelta(center, aim.yaw), -ARSENAL.sideArcHalfAngle, ARSENAL.sideArcHalfAngle);
	const base = { x, height, barrel, yaw, range: aim.range, readyAt, beam: undefined };
	return kind === 'rocket' ? { ...base, kind, volley: undefined } : { ...base, kind };
};

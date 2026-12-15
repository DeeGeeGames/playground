import { MathUtils, Vector3 } from 'three';
import type { FlightInput } from './input';
import { groundAt, LIMIT } from './terrain';

const BOOST_DRAIN = 25;
export const WINDUP = 0.32;
const CEILING = 300;
const STEERING_LIMIT = MathUtils.degToRad(12);
const GRAVITY_RETURN = 0.85;
export const PITCH_LIMIT = 1.38;

export interface Flight {
	readonly position: Vector3;
	readonly velocity: Vector3;
	heading: number;
	energy: number;
	grounded: boolean;
	powered: boolean;
	charging: boolean;
	windup: number;
	boostPitch: number;
	launchYaw: number;
	launchPitch: number;
	glideTime: number;
	boosting: boolean;
	jumpHeld: boolean;
}

export const createFlight = function (): Flight {
	return {
		position: new Vector3(0, groundAt(0, 0), 0),
		velocity: new Vector3(),
		heading: 0,
		energy: 100,
		grounded: true,
		powered: false,
		charging: false,
		windup: 0,
		boostPitch: 0,
		launchYaw: 0,
		launchPitch: 0,
		glideTime: 0,
		boosting: false,
		jumpHeld: false,
	};
};

const direction = function (input: FlightInput, yaw: number, pitch: number, mode: 'fly' | 'run') {
	const vertical = mode === 'run' ? 0 : Number(input.ascend) - Number(input.descend);
	const forward = input.moveY;
	// Explicit rise/dive takes priority over looking up or down.
	const angle = vertical ? 0 : pitch;
	const flat = forward * Math.cos(angle);
	return new Vector3(
		input.moveX * Math.cos(yaw) + flat * Math.sin(yaw),
		vertical || forward * Math.sin(angle),
		input.moveX * Math.sin(yaw) - flat * Math.cos(yaw),
	).clampLength(0, 1);
};

const integrate = function (state: Flight, dt: number, skim: boolean) {
	const { position, velocity } = state;
	const bound = function (value: number) {
		return Math.max(-LIMIT, Math.min(LIMIT, value));
	};
	const x = bound(position.x + velocity.x * dt);
	const z = bound(position.z + velocity.z * dt);
	const y = position.y + velocity.y * dt;
	// Follow rolling hills, but stop at a spire's face instead of snapping uphill.
	// Resolve the axes separately so glancing impacts slide along the rock.
	const altitude = position.y - groundAt(position.x, position.z);
	const clearance = skim ? Math.min(1, altitude) : 0;
	const reachable = Math.max(position.y, y) - clearance;
	if (groundAt(x, position.z) <= reachable + Math.abs(x - position.x)) {
		position.x = x;
	} else {
		velocity.x = 0;
	}
	if (groundAt(position.x, z) <= reachable + Math.abs(z - position.z)) {
		position.z = z;
	} else {
		velocity.z = 0;
	}
	if (Math.abs(position.x) === LIMIT) velocity.x = 0;
	if (Math.abs(position.z) === LIMIT) velocity.z = 0;

	const floor = groundAt(position.x, position.z);
	const follow = state.grounded && velocity.y <= 0 && position.y - floor <= velocity.length() * dt;
	state.grounded = !skim && (y <= floor || follow);
	const minimum = floor + (skim ? Math.min(1, clearance + 6 * dt) : 0);
	position.y = state.grounded ? floor : Math.min(CEILING, Math.max(y, minimum));
	if (state.grounded || y < minimum || y >= CEILING) velocity.y = 0;
};

const endBoost = function (state: Flight) {
	state.glideTime = state.boosting ? GRAVITY_RETURN : 0;
	state.boosting = false;
	state.windup = 0;
};

const steerBoost = function (state: Flight, input: FlightInput, dt: number) {
	// Share one angular allowance across both axes. Holding a turn cannot accumulate yaw.
	const rise = Number(input.ascend) - Number(input.descend);
	const scale = STEERING_LIMIT / Math.max(1, Math.hypot(input.moveX, rise));
	const yaw = state.launchYaw + input.moveX * scale;
	const pitch = MathUtils.clamp(state.launchPitch + rise * scale, -PITCH_LIMIT, PITCH_LIMIT);
	state.heading = MathUtils.damp(state.heading, yaw, 10, dt);
	state.boostPitch = MathUtils.damp(state.boostPitch, pitch, 10, dt);
};

export const stepFlight = function (state: Flight, input: FlightInput, yaw: number, pitch: number, dt: number) {
	const jump = input.ascend && !state.jumpHeld;
	state.jumpHeld = input.ascend;
	const { velocity, grounded } = state;
	if (input.dash) {
		if (state.boosting || state.windup) {
			endBoost(state);
		} else if (state.energy > 0) {
			state.glideTime = 0;
			state.windup = WINDUP;
			state.boostPitch = 0;
			state.charging = state.powered = false;
			velocity.set(0, 0, 0);
		}
	}

	if (state.windup || state.boosting) {
		state.energy = Math.max(0, state.energy - BOOST_DRAIN * dt);
		if (!state.energy) {
			endBoost(state);
		} else if (state.windup) {
			// Follow the shortest arc to the live camera aim, reaching it at launch.
			const fraction = Math.min(1, dt / state.windup);
			const delta = yaw - state.heading;
			state.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * fraction;
			state.boostPitch += (pitch - state.boostPitch) * fraction;
			state.windup = Math.max(0, state.windup - dt);
			if (state.windup) return;
			state.launchYaw = state.heading;
			state.launchPitch = state.boostPitch;
			state.boosting = true;
		}
	}

	if (state.boosting) {
		steerBoost(state, input, dt);
		const flat = Math.cos(state.boostPitch);
		velocity.set(
			flat * Math.sin(state.heading),
			Math.sin(state.boostPitch),
			-flat * Math.cos(state.heading),
		).multiplyScalar(120);
		integrate(state, dt, true);
		return;
	}

	state.charging = grounded && input.charge;
	state.powered = !state.charging && state.energy > 0 && input.thrust > 0
		&& !(grounded && input.descend);
	if (grounded || state.powered) state.glideTime = 0;
	if (state.charging) {
		velocity.set(0, 0, 0);
		state.energy = Math.min(100, state.energy + 40 * dt);
		return;
	}

	if (state.powered) {
		const target = direction(input, yaw, pitch, 'fly').multiplyScalar(input.thrust);
		state.energy = Math.max(0, state.energy - dt * (4.5 + 6.5 * target.length()));
		if (grounded) velocity.y = 34;
		velocity.lerp(target.multiplyScalar(52), 1 - Math.exp(-11 * dt));
	} else if (grounded) {
		velocity.lerp(direction(input, yaw, 0, 'run').multiplyScalar(10), 1 - Math.exp(-20 * dt));
		if (jump) velocity.y = 13;
	} else {
		// Keep the exit velocity intact and ease only the acceleration back in.
		state.glideTime = Math.max(0, state.glideTime - dt);
		const gravity = 1 - MathUtils.smoothstep(state.glideTime, 0, GRAVITY_RETURN);
		velocity.y -= 30 * gravity * dt;
	}
	integrate(state, dt, state.powered && !input.descend);
	if (state.grounded) state.glideTime = 0;
	if (velocity.x ** 2 + velocity.z ** 2 > 0.25) {
		state.heading = Math.atan2(velocity.x, -velocity.z);
	}
};

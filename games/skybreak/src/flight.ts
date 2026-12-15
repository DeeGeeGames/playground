import { MathUtils, Vector3 } from 'three';
import type { FlightInput } from './input';
import { groundAt, LIMIT } from './terrain';

const BOOST_DRAIN = 25;
export const WINDUP = 0.32;
const CEILING = 300;
const QUICK_COST = 18;
const QUICK_DURATION = 0.18;
const RELOAD = 0.48;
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
	skating: boolean;
	quickTime: number;
	reload: number;
	recovery: number;
	jumpTime: number;
	swerve: number;
	sideHeld: boolean;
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
		skating: false,
		quickTime: 0,
		reload: 0,
		recovery: 0,
		jumpTime: 0,
		swerve: 0,
		sideHeld: false,
		glideTime: 0,
		boosting: false,
		jumpHeld: false,
	};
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

const spend = function (state: Flight, amount: number) {
	state.energy = Math.max(0, state.energy - amount);
	state.recovery = state.energy ? 0.65 : 1.65;
};

const recover = function (state: Flight, dt: number) {
	state.recovery = Math.max(0, state.recovery - dt);
	if (state.recovery || state.energy === 100) return;
	// A depleted generator restarts with a usable reserve after a longer interruption.
	if (!state.energy) state.energy = 30;
	state.energy = Math.min(100, state.energy + (state.grounded ? 72 : 8) * dt);
	state.charging = state.grounded && state.energy < 100;
};

const assault = function (state: Flight, input: FlightInput, yaw: number, pitch: number, dt: number) {
	if (state.windup) {
		const fraction = Math.min(1, dt / state.windup);
		const delta = yaw - state.heading;
		state.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * fraction;
		state.boostPitch += (pitch - state.boostPitch) * fraction;
		state.windup = Math.max(0, state.windup - dt);
		if (state.windup) return;
		state.boosting = true;
	}
	// Lateral input displaces the fighter without turning the locked camera.
	const side = Math.abs(input.moveX) > 0.65;
	if (side && !state.sideHeld && !state.reload && state.energy > 8) {
		state.swerve = Math.sign(input.moveX) * QUICK_DURATION;
		state.reload = RELOAD;
		spend(state, 8);
	}
	state.sideHeld = side;
	const lateral = input.moveX * 19 + 54 * state.swerve / QUICK_DURATION;
	state.swerve = Math.sign(state.swerve) * Math.max(0, Math.abs(state.swerve) - dt);
	const flat = Math.cos(state.boostPitch) * 120;
	const sin = Math.sin(state.heading);
	const cos = Math.cos(state.heading);
	state.velocity.set(flat * sin + lateral * cos, 120 * Math.sin(state.boostPitch), -flat * cos + lateral * sin);
	integrate(state, dt, true);
	spend(state, BOOST_DRAIN * dt);
	if (!state.energy) endBoost(state);
};

export const stepFlight = function (state: Flight, input: FlightInput, yaw: number, pitch: number, dt: number) {
	const jump = input.ascend && !state.jumpHeld;
	state.jumpHeld = input.ascend;
	const { velocity, grounded } = state;
	const moving = Boolean(input.moveX || input.moveY);
	state.charging = state.powered = false;
	state.reload = Math.max(0, state.reload - dt);
	state.jumpTime = Math.max(0, state.jumpTime - dt);

	const canQuick = input.quick && !state.reload && state.energy >= QUICK_COST;
	if (state.windup || state.boosting) {
		const brake = input.moveY < -0.55;
		if (input.dash || brake || jump || canQuick) {
			endBoost(state);
			if (jump) state.jumpTime = 0.16;
			if (brake) {
				velocity.multiplyScalar(0.12);
				state.glideTime = 0;
			}
		}
	} else if (input.dash && state.energy > 6 && !state.quickTime) {
		spend(state, 6);
		state.glideTime = state.swerve = 0;
		state.sideHeld = false;
		state.windup = WINDUP;
		state.boostPitch = 0;
		state.skating = true;
		velocity.set(0, 0, 0);
	}
	if (state.windup || state.boosting) {
		assault(state, input, yaw, pitch, dt);
		return;
	}

	const sin = Math.sin(yaw);
	const cos = Math.cos(yaw);
	const direction = new Vector3(input.moveX * cos + input.moveY * sin, 0, input.moveX * sin - input.moveY * cos);
	if (canQuick) {
		spend(state, QUICK_COST);
		state.reload = RELOAD;
		state.quickTime = QUICK_DURATION;
		state.glideTime = 0;
		state.skating = true;
		if (!moving) direction.set(sin, 0, -cos);
		velocity.copy(direction.normalize()).multiplyScalar(104);
	}
	if (state.quickTime) {
		state.quickTime = Math.max(0, state.quickTime - dt);
		state.heading = Math.atan2(velocity.x, -velocity.z);
		integrate(state, dt, false);
		return;
	}

	if (grounded && !moving) state.skating = false;
	else if (input.skate) state.skating = true;
	if (grounded && jump) {
		velocity.y = 22;
		state.jumpTime = 0.16;
	} else if (input.ascend && !state.jumpTime && state.energy) {
		state.powered = true;
		state.glideTime = 0;
		velocity.y = MathUtils.damp(velocity.y, 36, 9, dt);
		spend(state, 22 * dt);
	} else {
		state.glideTime = Math.max(0, state.glideTime - dt);
		const gravity = 1 - MathUtils.smoothstep(state.glideTime, 0, GRAVITY_RETURN);
		velocity.y = Math.max(-65, velocity.y - 38 * gravity * dt);
	}
	if (!state.powered) recover(state, dt);
	// Horizontal control remains available while falling, even with an empty tank.
	const speed = grounded && !state.skating ? 10 : 40;
	const response = state.glideTime ? (moving ? 2.5 : 1.2) : grounded ? 16 : 5;
	velocity.x = MathUtils.damp(velocity.x, direction.x * speed, response, dt);
	velocity.z = MathUtils.damp(velocity.z, direction.z * speed, response, dt);
	integrate(state, dt, false);
	if (state.grounded) state.glideTime = 0;
	if (velocity.x ** 2 + velocity.z ** 2 > 0.25) state.heading = Math.atan2(velocity.x, -velocity.z);
};

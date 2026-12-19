import type { Actor, Weapon } from './contract';
import { type Ink, black, gold, ivory, mix, ease, clamp, slash } from './ink';
import { arm, leg } from './rig';
import { getStroke } from './sword';
import { technique, type Motion } from './techniques';
import { deflectRadius } from './technique-effects';
import { blades, edge } from './weapon-art';

const blue = '#31446a';
const silk = '#192441';
const ice = '#48f9ff';
const red = '#ff3825';

// Undulating ribbon attached to the collar. Movement draws the slack out of it.
const ribbon = function(p: Ink, time: number, speed: number) {
	const wave = time * 7;
	const lift = 13 * speed + Math.sin(wave) * 6;
	const tip = 8 - 15 * speed + Math.sin(wave - 3) * 10;
	const length = 76 + speed * 54;
	p.part(-2, -1, 0, length / 92, 1);
	const cloth = new Path2D();
	cloth.moveTo(0, -5);
	cloth.bezierCurveTo(-34, -32 - lift, -52, 16 - lift, -100, tip - 10);
	cloth.lineTo(-84, tip + 2);
	cloth.lineTo(-95, tip + 3);
	cloth.bezierCurveTo(-54, tip + 22, -42, -12 - lift, -4, 4);
	cloth.closePath();
	p.paint(cloth, red, '#5b1023', 1.25);
	const fold = new Path2D();
	fold.moveTo(-4, 4);
	fold.bezierCurveTo(-40, -11 - lift, -54, tip + 21, -95, tip + 3);
	fold.bezierCurveTo(-47, tip + 11, -57, -22 - lift, -4, 4);
	p.paint(fold, '#aa1431');
	const rim = new Path2D();
	rim.moveTo(0, -5);
	rim.bezierCurveTo(-34, -32 - lift, -52, 16 - lift, -100, tip - 10);
	p.paint(rim, '', '#ffad60', 1.3);
	p.end();
};

const mask = function(p: Ink, time: number, speed: number) {
	p.part(-7, -7, Math.sin(time * 7 - 1) * 0.12 + 0.27 * speed);
	p.shape(black, 'M5 0 Q-9 -26 -28 -12 L-21 -12 Q-33 -7 -45 -14 L-41 -8 Q-50 -8 -56 -12 Q-47 4 -31 4 L-41 7 Q-22 10 -18 1 L-23 6 Q-14 6 -8 -1 L2 5Z', black);
	p.shape(blue, 'M2 -5 Q-14 -21 -27 -12 L-21 -12 -25 -10 -14 -11 -19 -8 -9 -10Z M-19 -7 Q-34 -1 -53 -10 Q-42 1 -19 -7');
	p.shape(gold, 'M-8 -8 L-4 -10 1 -3 -6 0Z');
	p.end();
	p.shape(black, 'M9 -10 Q-1 -16 -12 -9 L-12 -4 -19 -1 -13 -1 -16 8 -8 5 -9 11 0 7 8 12Z', black);
	p.shape(blue, 'M0 -11 L-7 -5 -6 -8 -15 -2 -11 -9Z');
	// Far ear and the angular snout of the porcelain wolf mask.
	p.shape('#d2bca3', 'M5 -8 L13 -17 12 -3Z', black);
	p.shape(ivory, 'M-5 -5 L-11 -20 Q1 -17 5 -9 L12 -8 12 -2 18 2 13 7 8 11 3 10 -4 6 -8 -1 Z', black, 2);
	p.shape('#b6bbcf', 'M-8 -16 L1 -9 -4 -7 M-6 -3 L3 5 12 8 8 11 2 9 -4 6 Z');
	p.shape(red, 'M-8 -17 L-1 -10 -4 -8Z M7 -9 L10 -6 7 -3 5 -6Z M-3 1 Q1 5 6 4 L2 6 8 10 0 7Z');
	p.shape(black, 'M-4 -6 L5 -3 12 -4 7 2 3 2Z M13 1 L18 2 15 5Z M9 6 L14 6 11 8Z');
	p.shape(ice, 'M1 -3 L10 -3 7 0 4 0Z');
	p.dot(6, -1.5, 1.1, '#fff');
	p.dot(-6, 4, 2.2, gold);
	p.shape(gold, 'M-6 4 L-5 15 -8 12Z');
};

const jacket = function(p: Ink, speed: number, time: number) {
	p.part(0, 0, 0.24 * speed + Math.sin(time * 6) * 0.07);
	p.shape(silk, 'M-9 -3 Q-18 7 -41 10 L-28 15 -31 20 -20 17 -23 23 Q-4 17 5 -3Z', black, 2);
	p.shape(blue, 'M-11 0 L-36 10 -24 13 -14 9 -24 16Z');
	p.shape(gold, 'M-10 0 Q-21 10 -39 10 Q-27 14 -10 0');
	p.end();
	p.shape(silk, 'M-10 2 L-13 -22 -6 -30 9 -29 15 -17 9 -7 10 2Z', black, 2);
	p.shape(blue, 'M-7 -27 L10 -15 14 -17 9 -28Z');
	p.shape(ivory, 'M-5 -28 L14 -19 11 -13 -4 -22 5 -14 -9 -21Z');
	p.shape(gold, 'M-9 -18 L11 -12 10 -10 -8 -16Z M-8 -13 L11 -8 10 -6 -8 -11Z');
	p.shape('#b41127', 'M-13 -6 L10 -4 12 3 -13 1Z', black);
	p.shape(gold, 'M4 -6 L11 -4 10 2 3 1Z M-12 -3 L3 -2 4 0 -12 -1Z');
	p.shape(blue, 'M-12 -1 L2 2 -4 17 -22 11Z', black);
	p.shape(gold, 'M-15 4 L1 8 -1 10 -17 6Z M-20 10 L-4 14 -4 16 -21 12Z');
};

interface Cut {
	start: number;
	end: number;
	compression: number;
}

const high = { start: -2.25, end: .67, compression: .78 };
const rising = { start: 2.52, end: -.91, compression: .9 };
const spin = { start: -Math.PI, end: Math.PI, compression: .43 };
const opening: Record<Weapon, Cut> = {
	katana: high,
	twins: { start: 2.86, end: -.61, compression: .55 },
	glaive: { start: -2.95, end: .78, compression: .46 },
};
const returnCut: Record<Weapon, Cut> = {
	katana: rising,
	twins: { start: -1.4, end: .82, compression: .86 },
	glaive: { start: 2.86, end: -1.12, compression: .75 },
};
const cuts: Record<string, Cut> = {
	light3: spin, air3: spin,
	launch: { start: 2.78, end: -1.78, compression: 1 },
	sweep: { start: -2.7, end: .72, compression: .28 },
	slam: { start: -.88, end: 1.56, compression: 1 },
	riposte: { start: -2.35, end: .55, compression: .44 },
};

const forms: Record<Motion, Cut | undefined> = {
	lift: { start: 2.25, end: -2.23, compression: .96 },
	cleave: { start: -2.72, end: .71, compression: .9 },
	pierce: undefined, // linear thrust
	wheel: spin,
	smash: { start: -1.58, end: .92, compression: .96 },
	cross: { start: -1.16, end: 1.16, compression: .85 },
	reap: { start: 2.98, end: -.82, compression: .32 },
	vault: { start: 1.93, end: -2.78, compression: 1 },
	draw: { start: 3.13, end: -.64, compression: .38 },
};

interface Grip {
	x: number;
	y: number;
	angle: number;
	length: number;
}

const grip = function(x: number, y: number, angle: number, length = 1): Grip {
	return { x, y, angle, length };
};

const aim = function(a: Grip, b: Grip, t: number) {
	if (t === 0) return a;
	if (t === 1) return b;
	const delta = b.angle - a.angle;
	const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
	// Lift a reversing weapon over the shoulder instead of through the floor.
	const over = Math.abs(turn) > 2 && Math.sin(a.angle + turn * .5) > .75;
	const angle = a.angle + t * (over ? turn - Math.sign(turn) * Math.PI * 2 : turn);
	return grip(mix(a.x, b.x, t), mix(a.y, b.y, t), angle, mix(a.length, b.length, t));
};

const glove = function(p: Ink, hand: Grip) {
	p.dot(hand.x, hand.y, 4.8, black);
	p.dot(hand.x, hand.y - 1, 3.2, blue);
};

const wield = function(p: Ink, hand: Grip, weapon: Weapon, color: string, drawn = 1) {
	p.part(hand.x, hand.y, hand.angle, hand.length, Math.sqrt(hand.length));
	if (drawn < 1) {
		p.ctx.beginPath();
		p.ctx.rect(-20, -16, 35 + 80 * drawn, 32);
		p.ctx.clip();
	}
	blades[weapon](p, color);
	p.end();
	glove(p, hand);
};

// A low slash skirts the floor, but its rising half can still pass overhead.
// Clip the two projections separately so the trail left by a rising blade
// doesn't jump in size or disappear below ground when it crosses the waist.
const arcTrail = function(p: Ink, x: number, y: number, angle: number, radius: number, sweep: number,
	color: string, alpha: number, top: number, bottom: number) {
	if (alpha <= 0 || !sweep) return;
	if (top === bottom) return slash(p, x, y, angle, radius, sweep, color, alpha, top);
	for (const upper of [true, false]) {
		p.part(x, y);
		p.ctx.beginPath();
		p.ctx.rect(-340, 0, 680, upper ? -340 : 340);
		p.ctx.clip();
		slash(p, 0, 0, angle, radius, sweep, color, alpha, upper ? top : bottom);
		p.end();
	}
};

// Projectiles above the visible wheel also reflect, until the ward vanishes.
const ward = function(p: Ink, radius: number, t: number, color: string) {
	if (!radius) return;
	p.part(0, -58, -t * 2.8);
	p.ctx.globalAlpha *= .63;
	for (let i = 0; i < 6; i++) {
		p.ctx.rotate(Math.PI / 3);
		p.part(0, 0, 0, radius / 100);
		p.shape(color, 'M100 0 A100 100 0 0 1 60 80 Q96 51 98 0Z');
		p.part(99, 0);
		p.shape(ivory, 'M0 -7L3 0 0 7 -3 0Z');
		p.end();
		p.end();
	}
	p.end();
};

export const drawHero = function(p: Ink, actor: Actor, time: number) {
	const { move, weapon = 'katana', progress: t } = actor;
	const twins = weapon === 'twins';
	const pole = weapon === 'glaive';
	const fallen = actor.hp <= 0 && actor.grounded;
	const speed = fallen ? 0 : clamp(Math.abs(actor.vx) / 355);
	const stride = time * 19;
	const run = actor.grounded ? speed : 0;
	const air = !actor.grounded;
	const dash = move === 'dash';
	const hurt = move === 'hurt' && !fallen;
	const parry = move === 'parry';
	const burst = move === 'burst';
	const slam = move === 'slam';
	const form = technique(weapon, move);
	const style = form?.motion;
	const draw = style === 'draw' && weapon === 'katana';
	const thrust = move === 'thrust' || style === 'pierce';
	const low = move === 'sweep' || style === 'reap' || style === 'draw';
	const launch = move === 'launch' || style === 'lift' || style === 'vault';
	const stroke = getStroke(actor);
	const phase = stroke?.phase ?? t;
	const hit = stroke?.contact ?? 0;
	const index = stroke?.index ?? 0;
	const odd = index % 2 === 1;
	const color = burst ? gold : edge[weapon];
	const cut = burst ? (odd ? rising : high) : style ? forms[style]
		: move === 'light1' || move === 'air1' ? opening[weapon]
		: move === 'light2' || move === 'air2' ? returnCut[weapon] : cuts[move];
	const reverse = (odd && (style === 'cross' || style === 'wheel')) || (form?.effect === 'bounce' && style === 'vault');
	const start = (reverse ? cut?.end : cut?.start) ?? 0;
	const end = (reverse ? cut?.start : cut?.end) ?? 0;
	// Use the same normalized hit frame as combat on each beat. A long
	// commitment adds anticipation, a flurry flows through without resting.
	const atContact = cut ? ((slam ? 1.14 : 0) - start) / (end - start) : .91;
	const offset = Math.acos(1 - 2 * atContact) / Math.PI;
	const period = form ? form.duration / form.hits : burst ? .14 : .3;
	const last = index + 1 === (form?.hits ?? (burst ? 5 : 1));
	const ready = index || draw || !hit ? 1 : ease(phase / Math.min(.8 * hit, .17 / period));
	const release = last ? ease((phase - .71) / .29) : 0;
	const attack = cut || thrust ? ready * (1 - release) : 0;
	const motionTime = clamp(offset + (phase - hit) * Math.max(1.25, period / .13));
	const swing = .5 - Math.cos(motionTime * Math.PI) * .5;
	const wind = attack * (1 - swing);
	const stretch = attack * swing;
	const legRun = dash ? 0 : run * (1 - attack);
	const breath = Math.sin(time * 4);
	const bob = breath * 1.7 + Math.cos(2 * stride) * 3 * legRun;
	const crouch = draw ? 14 * wind : low ? 13 * attack : style === 'wheel' ? 8 * attack : 0;
	const dip = fallen ? 23 : dash ? 15 : parry ? 6 : crouch + (twins ? 5 : 0);
	const overhead = style === 'smash' || style === 'cleave';
	const hipY = -41 + bob + dip + wind * (overhead ? -3 : 6) + (launch ? -6 : overhead ? 10 : 3) * stretch;
	const hipX = dash ? 5 : hurt ? -6 : -4 + (thrust ? 15 : 10) * stretch - 6 * wind;
	const stance = (twins ? .39 : pole ? .12 : .21) + legRun * .49;
	const lean = fallen ? .88 : hurt ? -.52 : dash ? 1.08
		: stance + (launch ? -.36 : thrust ? .61 : .36) * stretch + crouch * .02 - (overhead ? .56 * wind : 0);
	const sx = hipX + 26 * Math.sin(lean);
	const sy = hipY - 26 * Math.cos(lean);
	const motion = Math.sin(stride);
	const raise = Math.cos(stride);
	const spread = (pole ? 26 : 21) + dip * .56 + attack * (thrust ? 14 : 6);
	if (form?.effect === 'deflect') ward(p, deflectRadius(actor), t, color);
	if (dash) {
		p.part(0, hipY, 0, .38 + t * .85, 1);
		p.ctx.globalAlpha *= 1 - ease((t - .58) / .42);
		p.shape(color + '80', 'M22 -19 L-196 -11 -71 -7 -161 5 -71 11 -145 20 23 13Z');
		p.shape(color, 'M-3 -17 L-205 -11 -43 -10Z M0 12 L-176 16 -36 18Z M-77 1 L-236 6 -113 6Z');
		p.end();
	}
	const fall = clamp((actor.vy + 160) / 560);
	const vault = style === 'vault' ? Math.sin(phase * Math.PI) : 0;
	const frontX = air ? mix(20, 6, fall) : mix(spread, 34 * motion, legRun);
	const rearX = air ? mix(-28, -21, fall) : mix(-spread, -34 * motion, legRun);
	const frontY = air ? mix(-25, -7, fall) : -5 - Math.max(0, raise) * 25 * legRun;
	const rearY = air ? mix(-11, -28, fall) : -5 - Math.max(0, -raise) * 25 * legRun;
	leg(p, hipX + 4, hipY, frontX, frontY - vault * 16, silk, blue, '#df9249');
	leg(p, hipX - 4, hipY, rearX, rearY, blue, '#597298', gold);

	const sheath = -.21 + speed * .3;
	if (weapon === 'katana') {
		p.part(hipX, hipY - 2, sheath);
		p.shape(black, 'M-68 -2 Q-34 0 4 -3 L6 3 Q-39 6 -68 2Z', black);
		p.shape(gold, 'M-69 -3 L-64 -2 -64 3 -69 3Z M-22 -2 L-19 -2 -19 4 -22 4Z');
		p.end();
	}
	p.part(sx, sy - 4);
	ribbon(p, time, speed + attack * .22);
	p.end();

	const trail = dash || air ? 1 : ease(speed);
	const rest = mix(.33 + .03 * breath, dash ? -3.05 : -3.23, trail);
	let main = grip(sx + mix(9, -23, trail), sy + mix(29, dash ? 10 : 18, trail), rest);
	let off = grip(sx + (dash ? -28 : mix(19 - run * (12 + 20 * motion), -28, attack)), sy + 15 - 9 * attack, 0);
	if (twins) {
		main = grip(sx - 21, sy + 21 - trail * 10, 3.03 + breath * .06);
		off = grip(sx + 25 - trail * 9, sy + 10 + trail * 13, -.24 - .05 * breath + trail * .54);
	} else if (pole) {
		main = grip(sx + 19, sy + 13, -.21 + breath * .03 + trail * .31);
	}
	if (fallen || hurt) main = grip(sx + 8, sy + 14, fallen ? .15 : .33);
	else if (parry) {
		main = grip(sx + 24, sy + (twins ? 16 : 7), twins ? -.93 : -1.16);
		off = grip(sx + 26, sy - 10, .88);
		slash(p, sx - 8, sy, .87, 61, 2.2, gold, 1 - t);
	}

	const radius = stroke?.reach ?? 0;
	const drawn = draw ? ease((phase / hit - .34) / .57) : 1;
	const visibility = ease((attack - .5) * 2) * clamp(swing * 3) * (1 - ease((phase - hit - .12) / .36));
	if (cut) {
		const arc = mix(start, end, swing);
		const centerX = sx + (slam ? 19 : style === 'smash' ? 15 * wind : 3);
		const centerY = sy + (low ? 14 : launch ? 11 : overhead ? -3 : 5) + (style === 'wheel' ? (odd ? -9 : 8) : 0);
		const origin = cut === spin || form?.around ? 0 : centerX;
		const distance = burst ? 168 : radius - origin;
		const upper = Math.min(cut.compression, (launch || move === 'xyy' ? 170 : 128) / distance);
		const ground = air ? upper : Math.min(upper, -centerY / distance);
		const reach = mix(22, 32, swing);
		const project = function(angle: number, offset = 0) {
			const dx = Math.cos(angle);
			const sin = Math.sin(angle);
			const dy = sin * (sin < 0 ? upper : ground);
			return grip(centerX + dx * reach, centerY + dy * reach + offset, Math.atan2(dy, dx), Math.hypot(dx, dy));
		};
		const sweep = arc - start;
		arcTrail(p, origin, centerY, arc, distance, sweep, color, visibility * drawn, upper, ground);
		if (twins && (cut === spin || style === 'cross')) {
			const paired = cut === spin ? arc + Math.PI : -arc;
			off = aim(off, project(paired, cut === spin ? 0 : -14), attack);
			arcTrail(p, origin, centerY, paired, distance * .95, cut === spin ? sweep : -sweep, color, visibility * .67, upper, ground);
		} else if (twins) {
			off = aim(off, grip(sx - 24, sy + 9, 3.22), attack);
		}
		const reverseHand = twins && (move === 'light2' || move === 'air2' || odd && burst);
		if (reverseHand) off = aim(off, project(arc), attack);
		else main = aim(main, project(arc), attack);
		if (draw) {
			main = aim(grip(hipX + 18 * Math.cos(sheath), hipY - 2 + 18 * Math.sin(sheath), Math.PI + sheath), main, drawn);
		}
		if (style === 'smash' || form?.around && cut !== spin) {
			slash(p, 0, centerY, .5, radius, form?.around ? 5.58 : 1.32, color, visibility * .67, .21);
		}
	} else if (thrust) {
		const hand = grip(sx + mix(pole ? 1 : -14, 33, swing), sy + (odd ? -4 : 11), .02);
		if (twins && odd) off = aim(off, hand, attack);
		else {
			main = aim(main, hand, attack);
			if (twins) off = aim(off, grip(sx - 24, sy + 9, 3.22), attack);
		}
		p.part(hand.x, hand.y, .02, (radius - hand.x) / 112, 1);
		p.ctx.globalAlpha *= visibility;
		p.shape(color, 'M-65 -2 L71 -6 112 0 65 5 -56 9 46 2Z M23 -10L100 -3 51 -5Z M37 11L95 3 56 10Z');
		p.shape(ivory, 'M-28 0 L85 -3 112 0 68 2Z');
		p.end();
	}

	// Keep both palms planted on the same rigid haft as it turns edge on.
	if (pole) {
		const reach = 31 * main.length;
		off = grip(main.x - Math.cos(main.angle) * reach, main.y - Math.sin(main.angle) * reach, 0);
	}
	arm(p, sx + 4, sy + 2, off.x, off.y, silk, blue, gold, off.x < sx ? -1 : 1);
	if (twins) wield(p, off, weapon, color);
	p.part(hipX, hipY, lean);
	jacket(p, speed, time);
	p.end();
	p.part(sx + 3, sy - 17, fallen ? .61 : hurt ? -.45 : -.04 + lean * .17);
	mask(p, time, speed);
	p.end();
	p.part(sx, sy);
	p.shape(red, 'M-15 -13 L-5 -10 14 -7 11 3 -4 -1 -14 1 -21 -6 -10 -4Z', black);
	p.shape('#ffa758', 'M-13 -12 L14 -7 12 -4 -5 -7Z');
	p.shape('#aa1431', 'M-15 -4 L10 1 12 -2 3 -2 -9 -6Z');
	p.end();
	arm(p, sx - 5, sy + 3, main.x, main.y, silk, blue, gold);
	p.part(sx - 7, sy + 4, -.2 - .32 * speed);
	p.shape(ivory, 'M-8 -4 L1 -7 8 -2 6 6 -7 8 -14 4 Z', black, 2);
	p.shape('#a3aec5', 'M-7 -3 L-1 -4 -5 2 6 2 -7 6 -12 3Z');
	p.shape(gold, 'M-12 5 L7 2 6 5 -9 8Z');
	p.dot(1, -1, 2, '#ad2526');
	p.end();
	wield(p, main, weapon, color, drawn);
	if (pole) glove(p, off);
	if (slam) slash(p, main.x, main.y, 1.66, 95, 1.26, color, .54 * attack);
};

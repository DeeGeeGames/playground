import type { Actor } from './contract';
import { type Ink, black, gold, ivory, mix, ease, clamp, slash } from './ink';
import { arm, leg, katana } from './rig';
import { burstBeat, getContact } from './sword';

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

const high = { start: -2.25, end: 0.67, compression: 0.78 };
const rising = { start: 2.52, end: -0.91, compression: 0.9 };
const spin = { start: -3.4, end: 2.69, compression: 0.43 };
const cuts: Record<string, Cut> = {
	light1: high, light2: rising, light3: spin,
	air1: high, air2: rising, air3: spin,
	launch: { start: 2.78, end: -1.78, compression: 1 },
	sweep: { start: -2.7, end: 0.72, compression: 0.28 },
	slam: { start: -0.88, end: 1.56, compression: 1 },
	riposte: spin,
};

export const drawHero = function(p: Ink, actor: Actor, time: number) {
	const { move, progress: t } = actor;
	const fallen = actor.hp <= 0 && actor.grounded;
	const speed = fallen ? 0 : clamp(Math.abs(actor.vx) / 355);
	const stride = time * 19;
	const run = actor.grounded ? speed : 0;
	const air = !actor.grounded;
	const dash = move === 'dash';
	const hurt = move === 'hurt' && !fallen;
	const parry = move === 'parry';
	const thrust = move === 'thrust';
	const burst = move === 'burst';
	const low = move === 'sweep';
	const launch = move === 'launch';
	const slam = move === 'slam';
	const contact = getContact(move) ?? 0;
	const beat = Math.min(4, Math.floor(t / burstBeat));
	const cut = burst ? (beat % 2 ? rising : high) : cuts[move];
	const phase = burst ? clamp(t / burstBeat - beat) : t;
	const hit = burst ? contact / burstBeat : contact;
	const attack = cut || thrust ? 1 - ease((phase - 0.73) / 0.27) : 0;
	// Anchor the blade at the center of the hurtbox at combat's hit frame.
	const atContact = cut ? ((slam ? 1.14 : 0) - cut.start) / (cut.end - cut.start) : 0.72;
	const offset = Math.acos(1 - 2 * atContact) / Math.PI;
	const motionTime = clamp(offset + (phase - hit) / (burst ? 0.88 : 0.29));
	const swing = 0.5 - Math.cos(motionTime * Math.PI) * 0.5;
	const wind = attack * (1 - swing);
	const stretch = attack * swing;
	const legRun = dash ? 0 : run * (1 - attack);
	const bob = Math.sin(time * 4) * 1.7 + Math.cos(2 * stride) * 3 * legRun;
	const dip = fallen ? 23 : dash ? 15 : low ? 16 : parry ? 6 : 0;
	const hipY = -41 + bob + dip + wind * 8 + (launch ? -6 : 3) * stretch;
	const hipX = dash ? 5 : hurt ? -6 : -4 + 10 * stretch - 6 * wind;
	const lean = fallen ? 0.88 : hurt ? -0.52 : dash ? 1.08 : 0.21 + legRun * 0.49 + 0.36 * stretch + (low ? 0.3 : 0) - (launch ? 0.64 * stretch : 0);
	const sx = hipX + 26 * Math.sin(lean);
	const sy = hipY - 26 * Math.cos(lean);
	const motion = Math.sin(stride);
	const raise = Math.cos(stride);
	const spread = 21 + dip * 0.56 + attack * 6;
	if (dash) {
		p.part(0, hipY, 0, 0.38 + t * 0.85, 1);
		p.ctx.globalAlpha *= 1 - ease((t - 0.58) / 0.42);
		p.shape('#68edff80', 'M22 -19 L-196 -11 -71 -7 -161 5 -71 11 -145 20 23 13Z');
		p.shape(ice, 'M-3 -17 L-205 -11 -43 -10Z M0 12 L-176 16 -36 18Z M-77 1 L-236 6 -113 6Z');
		p.end();
	}
	const fall = clamp((actor.vy + 160) / 560);
	const frontX = air ? mix(20, 6, fall) : mix(spread, 34 * motion, legRun);
	const rearX = air ? mix(-28, -21, fall) : mix(-spread, -34 * motion, legRun);
	const frontY = air ? mix(-25, -7, fall) : -5 - Math.max(0, raise) * 25 * legRun;
	const rearY = air ? mix(-11, -28, fall) : -5 - Math.max(0, -raise) * 25 * legRun;
	leg(p, hipX + 4, hipY, frontX, frontY, silk, blue, '#df9249');
	leg(p, hipX - 4, hipY, rearX, rearY, blue, '#597298', gold);

	// The unsheathed blade is counterbalanced by a lacquered scabbard.
	p.part(hipX, hipY - 2, -0.21 + speed * 0.3);
	p.shape(black, 'M-68 -2 Q-34 0 4 -3 L6 3 Q-39 6 -68 2Z', black);
	p.shape(gold, 'M-69 -3 L-64 -2 -64 3 -69 3Z M-22 -2 L-19 -2 -19 4 -22 4Z');
	p.end();
	p.part(sx, sy - 4);
	ribbon(p, time, speed + attack * 0.22);
	p.end();
	const reach = dash ? -28 : mix(19 - run * (12 + 20 * motion), -28, attack);
	arm(p, sx + 4, sy + 2, sx + reach, sy + (parry ? -6 : 15 - 9 * attack), silk, blue, gold, reach < 0 ? -1 : 1);
	p.part(hipX, hipY, lean);
	jacket(p, speed, time);
	p.end();

	p.part(sx + 3, sy - 17, fallen ? 0.61 : hurt ? -0.45 : -0.04 + lean * 0.17);
	mask(p, time, speed);
	p.end();
	p.part(sx, sy);
	p.shape(red, 'M-15 -13 L-5 -10 14 -7 11 3 -4 -1 -14 1 -21 -6 -10 -4Z', black);
	p.shape('#ffa758', 'M-13 -12 L14 -7 12 -4 -5 -7Z');
	p.shape('#aa1431', 'M-15 -4 L10 1 12 -2 3 -2 -9 -6Z');
	p.end();

	const trail = dash || air ? 1 : ease(speed);
	const rest = mix(0.33 + 0.03 * Math.sin(time * 4), dash ? -3.05 : -3.23, trail);
	let angle = fallen ? 0.22 : hurt ? 0.36 : parry ? -1.16 : rest;
	let bladeLength = 1;
	let hx = sx + (parry ? 20 : mix(9, -23, trail));
	let hy = sy + (fallen ? 21 : parry ? 7 : mix(29, dash ? 10 : 18, trail));
	if (cut) {
		const arc = mix(cut.start, cut.end, swing);
		const reach = mix(22, 36, swing);
		const centerY = sy + (low ? 15 : 5);
		const ground = Math.min(cut.compression, -centerY / 128);
		const compression = air ? cut.compression : mix(ground, cut.compression, ease(-arc * 2));
		const sin = Math.sin(arc) * compression;
		const blade = Math.atan2(sin, Math.cos(arc));
		bladeLength = mix(1, Math.hypot(Math.cos(arc), sin), attack);
		angle += Math.atan2(Math.sin(blade - angle), Math.cos(blade - angle)) * attack;
		hx = mix(hx, sx + Math.cos(arc) * reach + 4, attack);
		hy = mix(hy, centerY + sin * reach, attack);
		const visibility = attack * clamp(swing * 3) * (1 - ease((phase - hit - 0.17) / 0.38));
		slash(p, sx + 3, centerY, arc, burst ? 168 : 128, arc - cut.start, burst ? '#ffd168' : ice, visibility, compression);
	} else if (thrust) {
		hx = mix(hx, sx + mix(-14, 40, swing), attack);
		hy = mix(hy, sy + 8, attack);
		angle = mix(angle, 0.05, attack);
		p.part(hx, hy, 0, 1 + 0.24 * stretch, 1);
		p.ctx.globalAlpha *= stretch;
		p.shape(ice, 'M-65 -2 L71 -6 108 0 65 5 -56 9 46 2Z');
		p.shape(ivory, 'M-28 0 L85 -3 112 0 68 2Z');
		p.end();
	} else if (parry) {
		slash(p, sx - 8, sy, 0.87, 61, 2.2, gold, 1 - t);
	}
	arm(p, sx - 5, sy + 3, hx, hy, silk, blue, gold);
	p.part(sx - 7, sy + 4, -0.2 - 0.32 * speed);
	p.shape(ivory, 'M-8 -4 L1 -7 8 -2 6 6 -7 8 -14 4 Z', black, 2);
	p.shape('#a3aec5', 'M-7 -3 L-1 -4 -5 2 6 2 -7 6 -12 3Z');
	p.shape(gold, 'M-12 5 L7 2 6 5 -9 8Z');
	p.dot(1, -1, 2, '#ad2526');
	p.end();
	katana(p, hx, hy, angle, burst ? gold : ice, bladeLength);
	if (slam) slash(p, hx, hy, 1.66, 95, 1.26, ice, 0.54 * attack);
};

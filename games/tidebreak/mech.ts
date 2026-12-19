import { armorFor, type Armor } from './armor';
import { isAttack, strike, type Fighter } from './fight';

export interface MechPose {
	id: number;
	x: number;
	y: number;
	facing: 1 | -1;
	action: Fighter['action'];
	progress: number;
	time: number;
	flash: number;
	alt: boolean;
	extension?: number;
}

export interface Point { x: number; y: number }
const point = function (x: number, y: number) {
	return { x, y };
};
const ease = function (x: number) {
	const t = Math.max(0, Math.min(1, x));
	return t * t * (3 - 2 * t);
};
const blend = function (a: Point, b: Point, t: number) {
	return point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
};

const motion = function ({ action, time, progress: u, id, extension: limit = 155 }: Pick<MechPose, 'action' | 'time' | 'progress' | 'id' | 'extension'>) {
	const bob = action === 'ko' ? 0 : Math.sin(time * (id === 2 ? 7 : 4) + id);
	const walk = action === 'walk' ? Math.sin(u * Math.PI * 2) : 0;
	const recoil = action === 'hurt' ? (.42 + .58 * ease(u / .25)) * (1 - ease(u)) : 0;
	const stun = action === 'stagger' ? 1 - ease((u - .7) / .3) : 0;
	const dash = action === 'dash' ? 1 - ease((u - .35) / .65) : 0;
	const guard = Number(action === 'guard');
	const ko = action === 'ko' ? ease(u / .67) : 0;
	const victory = action === 'victory' ? ease((u - .1) / .45) : 0;
	const jab = action === 'jab';
	const special = action === 'special';
	const uppercut = special && id === 0;
	const rush = special && id === 2;
	const slash = special && id === 4;
	const surge = action === 'super';
	const punch = isAttack(action);
	const attack = punch ? strike(id, action) : undefined;
	const contact = attack ? attack.windup / attack.length : 1;
	// Keep the wind-up legible until just before contact. Hold the key pose on hit-stop.
	const release = ease((u - contact + .15) / .15);
	const retract = ease((u - contact - .1) / (1 - contact - .1));
	const coil = punch ? ease(u / (contact - .15)) * (1 - release) : 0;
	const extension = punch ? release * (1 - retract) : 0;
	const wind = jab ? coil * .27 : coil;
	const drive = extension * (jab ? .52 : 1);
	const stance = id === 2 ? 8 : id === 3 ? 4 : id === 5 ? -6 : 0;
	const drop = stance + bob * 2 + Math.abs(walk) * 5 + guard * 8 + stun * 25 + dash * 21 - victory * 7
		+ wind * (uppercut ? 25 : 12) + drive * (uppercut ? -13 : rush ? 15 : 4);
	const hip = point(-4 + drive * 16 - wind * 7 + dash * 6, -70 + drop);
	const lean = dash * .56 - recoil * .4 + stun * .37 + guard * .14 - wind * .25
		+ drive * (uppercut ? .09 : rush ? .55 : .34) - victory * .12 + (id === 2 ? .15 : 0);
	const chest = point(hip.x + 4 + 43 * Math.sin(lean) + 2 * bob + stun * Math.sin(time * 16) * 4, hip.y - 41 * Math.cos(lean));
	const headTilt = stun * .36 - recoil * .32 - victory * .18 + lean * .45;
	const head = point(chest.x + 10 + 27 * Math.sin(lean), chest.y - 28 * Math.cos(lean) - victory * 4);
	const near = point(chest.x - 21 + (jab ? -8 : 25) * extension - wind * 9, chest.y - 3 + 7 * drive);
	const far = point(chest.x + 23 + (jab ? 9 : -25) * extension, chest.y + 1);

	const lead = id === 5 ? 20 : id === 4 ? 14 : id === 2 ? 0 : 5;
	const low = id === 4 ? 45 : id === 5 ? 36 : id === 2 ? 34 : 28;
	let front = point(55 - bob * 3 - walk * 7, chest.y + lead - 4 * bob);
	let rear = point(chest.x + (id === 2 ? -9 : 12) + walk * 8, chest.y + low - 3 * bob);
	if (punch) {
		if (jab) {
			front = blend(front, point(41, -111), coil);
			front = blend(front, point(Math.min(limit, 108), -110), extension);
			rear = blend(rear, point(17, -97), extension);
		} else {
			const arc = ease((u - contact + .13) / .28);
			const reach = Math.min(limit, surge ? 155 : special ? 115 : 129);
			const height = uppercut ? -66 - 97 * arc : slash ? -155 + 104 * arc : -103;
			rear = blend(rear, point(-65, slash ? -150 : uppercut ? -42 : -79), wind);
			rear = blend(rear, point(reach, height), extension);
			const grab = special && id === 1;
			front = blend(front, point(42, -110), wind);
			front = blend(front, grab ? point(Math.min(99, reach), -132) : point(8, -80), extension);
		}
	}
	if (guard) {
		front = point(49, -135);
		rear = point(29, -113);
	} else if (dash) {
		rear = blend(rear, point(-37, -51), dash);
		front = blend(front, point(65, -102), dash);
	} else if (stun || recoil || ko) {
		front = blend(front, point(60, -46), stun);
		rear = blend(rear, point(-20, -36), stun);
		front = blend(front, point(29, -72), recoil);
		rear = blend(rear, point(-69, -94), recoil);
		front = blend(front, point(13, -180), Math.sin(ko * Math.PI));
		rear = blend(rear, point(-56, -133), Math.sin(ko * Math.PI));
		front = blend(front, point(3, -151), ko);
		rear = blend(rear, point(2, -45), ko);
	} else if (victory) {
		if (id === 5) {
			front = blend(front, point(92, -158), victory);
			rear = blend(rear, point(-94, -150), victory);
		} else if (id === 4) {
			front = blend(front, point(55, -145), victory);
			rear = blend(rear, point(17, -91), victory);
		} else {
			front = blend(front, id === 1 ? point(42, -181) : point(49, -65), victory);
			rear = blend(rear, point(-41, (id === 1 ? -181 : -195) + bob * 2), victory);
		}
	}
	const heel = function(side: 1 | -1) {
		// A planted foot travels exactly half the 68px stride relative to the hip.
		const phase = u + (side === 1 ? 0 : .5);
		const stride = action === 'walk' ? phase - Math.floor(phase) : .25;
		const step = Math.max(0, -Math.sin(stride * Math.PI * 2));
		const slide = stride < .5 ? 17 - 68 * stride : 34 * ease(stride * 2 - 1) - 17;
		return blend(point(side * (36 + dash * 12 + drive * 7) - 5 + slide, -step * 13),
			point(side * 5 - 11, side > 0 ? -20 : 4), ko);
	};
	return { hip, chest, head, lean, headTilt, near, far, front, rear, forefoot: heel(1), backfoot: heel(-1), ko, wind, extension, victory };
};

type Rig = ReturnType<typeof motion>;

// A short blend carries the last pose across cancels and knockdowns.
// Strike contacts still land exactly on their simulation frame.
export const animator = function() {
	let last: Rig | undefined;
	let start: Rig | undefined;
	let changedAt = 0;
	let action: MechPose['action'] | undefined;
	let progress = 0;
	return function(ctx: CanvasRenderingContext2D, pose: MechPose) {
		const target = motion(pose);
		if (pose.action !== action || pose.action === 'jab' && pose.progress < progress) {
			start = last;
			changedAt = pose.time;
		}
		action = pose.action;
		progress = pose.progress;
		const duration = action === 'ko' || action === 'victory' ? .14 : action === 'hurt' || action === 'guard' ? .033 : .067;
		const t = ease((pose.time - changedAt + .016) / duration);
		if (start && t < 1) {
			for (const key of ['hip', 'chest', 'head', 'near', 'far', 'front', 'rear', 'forefoot', 'backfoot'] as const) {
				target[key] = blend(start[key], target[key], t);
			}
			for (const key of ['lean', 'headTilt', 'wind', 'extension'] as const) {
				target[key] = start[key] + (target[key] - start[key]) * t;
			}
		}
		last = target;
		drawMech(ctx, pose, target);
		const hand = action === 'jab' ? target.front : target.rear;
		return point(Math.round(pose.x) + pose.facing * Math.round(hand.x), Math.round(hand.y));
	};
};

type Context = CanvasRenderingContext2D;

const draw = function (ctx: Context, image: HTMLCanvasElement, at: Point, angle = 0, width = 1, height = 1) {
	ctx.save();
	ctx.translate(Math.round(at.x), Math.round(at.y));
	ctx.rotate(angle);
	ctx.scale(width, height);
	ctx.drawImage(image, -image.width / 2, -image.height / 2);
	ctx.restore();
};

const bone = function (ctx: Context, sprite: HTMLCanvasElement, a: Point, b: Point, thickness: number) {
	const x = b.x - a.x;
	const y = b.y - a.y;
	const angle = Math.atan2(y, x);
	draw(ctx, sprite, a, angle, Math.hypot(x, y) / 36, thickness);
	return angle;
};

const exhaust = function (ctx: Context, chest: Point, angle: number, scale: number, time: number) {
	ctx.save();
	ctx.translate(chest.x, chest.y);
	ctx.rotate(angle);
	for (const pipe of [-31, -20]) {
		const x = Math.round(pipe * scale);
		for (let i = 0; i < 5; i++) {
			const age = (time * 1.7 + pipe * -.24 + i / 5) % 1;
			const radius = Math.round(2 + 4 * age);
			const dx = Math.round(x - 12 * age * age + 2 * Math.sin(i + time * 7));
			const y = Math.round(-49 - 26 * age);
			ctx.fillStyle = '#512a49';
			ctx.globalAlpha = .4 * (1 - age);
			ctx.fillRect(dx - radius, y - radius, radius * 2, radius * 2);
			ctx.fillStyle = age < .4 ? '#ffea77' : '#ff671f';
			ctx.globalAlpha = 1 - age;
			ctx.fillRect(dx, y, 2, 3);
		}
	}
	ctx.restore();
};

const paint = function (ctx: Context, pose: MechPose, armor: Armor, rig: Rig) {
	const { hip, chest, head, lean, headTilt, near, far, front, rear, forefoot, backfoot, ko, wind, extension, victory } = rig;
	const { id, action, time, progress } = pose;
	const bulk = id === 3 ? 1.26 : id === 1 || id === 5 ? 1.12 : id === 2 || id === 4 ? .9 : 1;
	if (ko) {
		const rebound = Math.sin(Math.PI * Math.min(1, Math.max(0, (progress - .67) / .22)));
		ctx.translate(-8 * ko, -70 + 47 * ko * ko - rebound * 6);
		ctx.rotate(-1.49 * ko + rebound * .08);
		ctx.translate(0, 70);
	}
	const leg = function (side: 1 | -1) {
		const heel = side > 0 ? forefoot : backfoot;
		const step = ko ? 0 : -heel.y / 13;
		const ankle = point(heel.x, heel.y - 13);
		const knee = point(heel.x * .7 + 10 + step * 13 + hip.x * .6 + (side > 0 ? ko * 24 : 0), (ankle.y + hip.y) / 2 - 1 + side * -5);
		bone(ctx, armor.joint, point(hip.x + side * 10, hip.y), knee, bulk);
		draw(ctx, armor.foot, heel, step * .14 + ko * .7, bulk, 1);
		bone(ctx, armor.shin, knee, ankle, bulk);
	};
	const arm = function (back: boolean) {
		const shoulder = back ? far : near;
		const fist = back ? front : rear;
		const attacking = (action === 'jab') === back;
		// Fold elbows away from the torso. Pistons extend on contact.
		const straight = attacking || (id === 1 && action === 'special') ? extension : 0;
		const lift = id === 0 && action === 'special' ? 29 : 3;
		const elbow = blend(point(shoulder.x + (back ? 16 : -8), shoulder.y + 36),
			point((shoulder.x + fist.x) / 2, (shoulder.y + fist.y) / 2 + lift), straight);
		if (!back && wind > 0) {
			elbow.x -= 27 * wind;
			elbow.y -= (id === 4 && action === 'special' ? 51 : 13) * wind;
		}
		if (ko) {
			elbow.x += (back ? -20 : 27) * ko;
			elbow.y -= (back ? 64 : -2) * ko;
		}
		if (action === 'guard') {
			elbow.x = back ? 47 : 25;
			elbow.y = back ? -92 : -65;
		} else if (victory) {
			if (id === 5) {
				elbow.x += (back ? 21 : -29) * victory;
				elbow.y -= 31 * victory;
			} else if (id !== 4 && (!back || id === 1)) {
				elbow.x -= (back ? -4 : 17) * victory;
				elbow.y -= 73 * victory;
			}
		}
		bone(ctx, armor.joint, shoulder, elbow, bulk);
		draw(ctx, armor.pauldron, shoulder, lean * .46 + (back ? .12 : -wind * .25),
			(back ? -.74 : 1) * bulk, (back ? .8 : 1) * bulk);
		const angle = bone(ctx, armor.forearm, elbow, fist, bulk);
		const scale = (back ? .9 : 1) * bulk;
		draw(ctx, armor.fist, fist, angle, scale, scale);
	};
	const scarf = armor.scarves[Math.floor(time * 12) % 8];
	if (scarf && !ko) draw(ctx, scarf, point(head.x - 4, head.y + 7));
	if (id === 3 && !ko) exhaust(ctx, chest, lean, bulk, time);
	leg(1);
	arm(true);
	ctx.globalCompositeOperation = 'source-atop';
	ctx.fillStyle = '#10113852';
	ctx.fillRect(-200, -250, 420, 290);
	ctx.globalCompositeOperation = 'source-over';
	leg(-1);
	draw(ctx, armor.hip, hip, lean * .24, bulk);
	draw(ctx, armor.chest, chest, lean, bulk);
	draw(ctx, armor.head, head, headTilt);
	arm(false);
};

let buffer: Context | undefined;

// Assemble at combat resolution even for the enlarged menu and portrait renders.
export const drawMech = function (ctx: Context, pose: MechPose, rig = motion(pose)) {
	if (!buffer) {
		const sheet = document.createElement('canvas');
		sheet.width = 376;
		sheet.height = 227;
		const target = sheet.getContext('2d');
		if (!target) throw new Error('Could not create fighter sprite');
		buffer = target;
		buffer.imageSmoothingEnabled = false;
	}
	const sprite = buffer;
	sprite.clearRect(0, 0, sprite.canvas.width, sprite.canvas.height);
	sprite.save();
	sprite.translate(150, 226);
	paint(sprite, pose, armorFor(pose.id, pose.alt), rig);
	sprite.restore();
	if (pose.flash > 0) {
		sprite.save();
		sprite.globalCompositeOperation = 'source-atop';
		sprite.globalAlpha = Math.min(1, pose.flash);
		sprite.fillStyle = '#fffdfa';
		sprite.fillRect(0, 0, sprite.canvas.width, sprite.canvas.height);
		sprite.restore();
	}
	ctx.save();
	ctx.imageSmoothingEnabled = false;
	ctx.translate(Math.round(pose.x), Math.round(pose.y));
	ctx.scale(pose.facing, 1);
	ctx.shadowColor = '#c7f5ff96';
	ctx.shadowOffsetY = -1;
	ctx.shadowOffsetX = -pose.facing;
	ctx.drawImage(sprite.canvas, -150, -226);
	ctx.restore();
};

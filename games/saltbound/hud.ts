import { Vector3, type PerspectiveCamera } from 'three';
import { drives } from './systems';
import { frames, leadPoint, rocketSpec, weapons } from './arsenal';
import { aimPoint, angle, bearing, clamp, distance, forward, visible } from './field';
import { names } from './career';
import { deadline, meetsBonus, type Posting } from './company';
import { remainingHostiles } from './sim';
import type { Seat } from './suspension';
import type { Input, Point, Sim, SimEvent } from './types';

const mint = '#69ffdd',
	gold = '#ffbf52',
	ivory = '#fff2d1',
	red = '#ff664b',
	dark = '#051428df';
const tau = Math.PI * 2;
const percent = function (n: number) {
	return Math.ceil(n * 100) + '%';
};
export const hud = function (canvas: HTMLCanvasElement, job?: Posting) {
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('No dashboard');
	const c = ctx;
	const frame = new Image();
	frame.src = './cockpit.webp';
	const comm = new Image();
	comm.src = './crew.webp';
	let hit = 0,
		flash = 0,
		incoming = 0,
		message = '',
		until = 0,
		score = '',
		scoreUntil = 0;
	const effect = function (e: SimEvent, s: Sim) {
		if (e.kind === 'repair') {
			message = 'Pip   /   Emergency patch applied. Restored 25% of your core.';
			until = s.time + 3;
		}
		if (e.kind === 'hit') {
			if (e.unit === s.player) {
				flash = 1;
				incoming = bearing(s.player, e.source);
			}
			if (e.source === s.player) {
				hit = 1;
				if (e.broken) {
					score = e.section.toUpperCase() + ' DISABLED';
					scoreUntil = s.time + 1.25;
				}
			}
		}
		if (e.kind === 'kill' && e.unit.team === 'hostile') {
			score = names[e.unit.kind].toUpperCase() + ' DOWN';
			scoreUntil = s.time + 1.4;
		}
		if (e.kind === 'radio') {
			message = e.text;
			until = s.time + 3;
		}
	};
	const rect = function (x: number, y: number, w: number, h: number, color: string) {
		c.fillStyle = color;
		c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
	};
	const label = function (str: string, x: number, y: number, size: number, color = ivory, align: CanvasTextAlign = 'center', max = 1000) {
		c.font = '700 ' + size + 'px Condensed, sans-serif';
		c.textAlign = align;
		c.textBaseline = 'middle';
		c.fillStyle = color;
		c.lineWidth = 3;
		c.strokeStyle = '#06131dd9';
		c.lineJoin = 'round';
		c.strokeText(str, x, y, max);
		c.fillText(str, x, y, max);
	};
	const line = function (x: number, y: number, a: number, b: number, color: string, l = 2) {
		c.strokeStyle = color;
		c.lineWidth = l;
		c.beginPath();
		c.moveTo(x, y);
		c.lineTo(a, b);
		c.stroke();
	};
	const ring = function (x: number, y: number, r: number, color: string, l = 2, part = 1) {
		c.beginPath();
		c.arc(x, y, r, -Math.PI / 2, part * tau - Math.PI / 2);
		c.lineWidth = l;
		c.strokeStyle = color;
		c.stroke();
	};
	// Keep the brass rims from the canopy art. The left gauge measures road
	// speed, the right one the temperature of the coolant loop.
	const dial = function (x: number, value: number, hot: boolean) {
		c.save();
		c.translate(x, 821);
		c.beginPath();
		c.arc(0, 0, 41, 0, tau);
		c.fillStyle = hot ? '#400f16' : '#0a1424';
		c.fill();
		c.save();
		c.rotate(-Math.PI * 0.75);
		for (let i = 0; i <= 16; i++) {
			const major = i % 4 === 0;
			rect(major ? -2 : -1, -39, major ? 4 : 2, major ? 9 : 5, hot ? red : '#d78b40');
			c.rotate((Math.PI * 1.5) / 16);
		}
		c.restore();
		c.rotate((clamp(value, 0, 1) - 0.5) * Math.PI * 1.5);
		rect(-2, -33, 4, 44, hot ? ivory : gold);
		rect(-5, -5, 10, 10, hot ? red : '#e4781e');
		c.restore();
	};
	const radar = function (sim: Sim, x: number, y: number, r: number) {
		const { player, stage } = sim;
		c.save();
		c.translate(x, y);
		ring(0, 0, r, mint + 'bb', 1.6);
		c.fillStyle = dark;
		c.fill();
		c.clip();
		for (const b of sim.mission.buildings) {
			if (distance(b, player) > 320) continue;
			c.save();
			c.rotate(-sim.torsoYaw);
			rect(((b.x - player.x - b.w * 0.5) * r) / 300, ((b.z - player.z - b.d * 0.5) * r) / 300, (b.w * r) / 300, (b.d * r) / 300, '#587282a6');
			c.restore();
		}
		ring(0, 0, r * 0.5, '#52898599', 1);
		for (const d of [-1, 1]) line(0, 0, r * 0.85 * d, -r, '#80e4d066', 1);
		const dot = function (p: Point, color: string, w: number) {
			const a = bearing(player, p) - sim.torsoYaw;
			const d = Math.min(r - 4, (distance(player, p) * r) / 300);
			rect(Math.sin(a) * d - w / 2, -Math.cos(a) * d - w / 2, w, w, color);
		};
		for (const u of sim.units) if (u !== player && u.hp > 0) dot(u, u === sim.designated ? gold : u.team === 'hostile' ? red : mint, u === sim.target || u === sim.designated ? 9 : 6);
		if (stage.kind !== 'clear') dot(stage, gold, 8);
		const a = player.hull - sim.torsoYaw;
		line(0, 0, Math.sin(a) * r * 0.52, -Math.cos(a) * r * 0.52, ivory, 2.5);
		rect(-3, -3, 6, 6, mint);
		c.restore();
	};
	const draw = function (
		s: Sim,
		camera: PerspectiveCamera & { seat: Seat },
		device: Input['device'],
		dt: number,
		drop: number,
		first: boolean,
		storm: boolean,
		finish: number
	) {
		const { stage, player, time, target } = s;
		const ratio = canvas.clientWidth / Math.max(1, canvas.clientHeight);
		const H = 720,
			W = ratio * H,
			X = W / 2,
			Y = H / 2;
		const small = ratio < 1.56,
			portrait = ratio < 0.85;
		const touch = device === 'touch',
			pad = device === 'pad';
		const res = Math.min(1.5, Math.max(0.75, (canvas.clientHeight * (window.devicePixelRatio || 1)) / 720));
		if (canvas.height !== Math.round(H * res) || canvas.width !== Math.round(W * res)) {
			canvas.width = Math.round(W * res);
			canvas.height = Math.round(H * res);
		}
		c.setTransform(res, 0, 0, res, 0, 0);
		c.clearRect(0, 0, W, H);
		hit = Math.max(0, hit - dt * 6);
		flash = Math.max(0, flash - dt * 2.2);
		if (storm)
			for (let i = 0; i < 170; i++) {
				const a = (i * 313 - time * 135 + 1000 * W) % W,
					b = (i * 79 + time * (650 + (i % 4) * 115)) % H;
				line(a, b, a - 3, b + 13, '#b3dfef77', 1.3);
			}
		// Bleed steam along the canopy posts while the cooling valves are open.
		if (s.vent > 0) {
			for (const side of [-1, 1])
				for (let i = 0; i < 62; i++) {
					const age = (time * 1.7 + i * 0.066) % 1;
					const dx = 0.385 - age * 0.19 + (i % 9) * 0.01 + 0.024 * Math.sin(age * 7 + i * 3);
					c.globalAlpha = Math.min(1, s.vent * 5) * (1 - age) * 0.24;
					rect(X + W * side * dx - 16, 548 - age * (240 + i * 2), 14 + age * 78, 12 + age * 59, '#cfeef6');
				}
			c.globalAlpha = 1;
		}
		const projected = new Vector3();
		const marker = function (p: Point, height: number, color: string, objective: boolean, active = false, charge = 0) {
			const { x, y, z } = projected.set(p.x, height, p.z).project(camera);
			const out = z > 1 || z < 0 || Math.abs(x) > 0.79 || Math.abs(y) > 0.55;
			if (out) {
				const a = angle(bearing(player, p) - s.torsoYaw);
				const above = z >= 0 && z < 1 && Math.abs(y) > 0.55 && Math.abs(x) < 0.79;
				const dx = above ? x : Math.sin(a),
					dy = above ? -Math.sign(y) : -Math.cos(a);
				const mx = X + dx * W * 0.33,
					my = Y + dy * H * 0.216;
				c.save();
				c.translate(mx, my);
				c.rotate(above ? Math.atan2(dx, -dy) : a);
				line(-8, 5, 0, -5, color, 4);
				line(0, -5, 8, 5, color, 4);
				c.restore();
				if (objective) label(Math.round(distance(player, p)) + ' m', mx, my + 20, 18, gold);
				return;
			}
			const tx = X + x * X,
				ty = Y - y * Y;
			if (objective) {
				c.save();
				c.translate(tx, ty);
				c.rotate(Math.PI * 0.25);
				c.lineWidth = 3;
				c.strokeStyle = gold;
				c.strokeRect(-8, -8, 16, 16);
				c.restore();
				label(Math.round(distance(player, p)) + ' m', tx, ty - 24, 20, gold);
			} else {
				const tint = charge > 0.25 ? ivory : color;
				line(tx - 7, ty - 6, tx, ty, tint, 3);
				line(tx, ty, tx + 7, ty - 6, tint, 3);
				if (active || charge > 0.2) {
					rect(tx - 25, ty - 15, 50, 5, dark);
					rect(tx - 25, ty - 15, 50 * (active && target ? target.hp / target.maxHp : charge), 5, tint);
				}
			}
		};
		if (drop <= 0) {
			for (const u of s.units) {
				if (u === player || u.hp <= 0 || u.kind === 'tower') continue;
				if (u.team === 'ally' || visible(s, s.eye, aimPoint(u)) || stage.kind === 'clear')
					marker(u, u.y + u.height + 2, u === s.designated ? gold : u.team === 'ally' ? mint : red, false, u === target, u.charge);
			}
			if (stage.kind !== 'clear' && distance(player, stage) > 22) marker(stage, s.tower ? 22 : 5, gold, true);
		}
		if (s.zoom > 0.15) {
			c.globalAlpha = s.zoom * 0.66;
			ring(X, Y, H * 0.36 + W * 0.5, '#041222', W);
			c.globalAlpha = 1;
			for (let i = -4; i <= 4; i++) if (i) rect(X + i * 33, Y - 3, 2, 7, mint);
		}
		// Overscan covers the maximum seat travel plus the rotated corners.
		// Only the canopy and physical instruments ride on the suspension.
		const fit = ratio * 9 / 16;
		const { seat } = camera;
		const cockpit = function () {
			c.translate(X + seat.x * Math.min(1, fit), Y + seat.y);
			c.rotate(seat.roll * Math.min(fit, 1 / fit));
			c.scale(1.021, 1.052);
			c.translate(-X, -Y);
		};
		if (frame.naturalWidth) {
			c.save();
			cockpit();
			c.drawImage(frame, 0, 0, W, H);
			if (!portrait) {
				c.scale(W / frame.naturalWidth, H / frame.naturalHeight);
				dial(277, Math.abs(player.speed) / frames[s.loadout.frame].speed, false);
				dial(1395, s.heat / 100, s.heat > 80);
			}
			c.restore();
		}
		if (flash > 0) {
			const v = c.createRadialGradient(X, Y, 55, X, Y, Math.max(355, X));
			v.addColorStop(0, '#ff220000');
			v.addColorStop(1, '#ff3219ad');
			c.globalAlpha = flash;
			c.fillStyle = v;
			c.fillRect(0, 0, W, H);
			c.save();
			c.translate(X, Y);
			c.rotate(incoming - s.torsoYaw - 0.38);
			ring(0, 0, 92, red, 8, 0.12);
			c.restore();
			c.globalAlpha = 1;
		}
		if (drop > 0) {
			rect(0, 0, W, H, 'rgba(3,12,25,' + Math.min(1, drop * 1.25) + ')');
			label('▼   DESCENDING   ▼', X, Y, 34, gold);
			return;
		}
		if (finish > 0) {
			const won = s.status === 'won';
			const t = Math.min(1, finish / 0.95);
			rect(0, 0, W, H, 'rgba(3,10,18,' + t * t + ')');
			if (!won) for (let i = 0; i < 22; i++) rect(0, (i * 71 + t * 580) % H, W, 4 + (i % 8), '#ff392424');
			label(won ? 'EXTRACTION CONFIRMED' : s.reason.toUpperCase(), X, Y, portrait ? 24 : 36, won ? mint : red);
			return;
		}
		// Project the actual arm ray. The central chevrons stay with the heavier
		// torso, so a snap across the cockpit never lies about where a round will go.
		const cross = forward(player.yaw, player.pitch).multiplyScalar(100).add(s.eye).project(camera);
		const ax = X * (1 + cross.x);
		const ay = Y * (1 - cross.y);
		if (Math.hypot(ax - X, ay - Y) > 23) {
			for (const d of [-1, 1]) {
				line(X + 7 * d, Y + 6, X + 12 * d, Y, ivory);
				line(X + 7 * d, Y - 6, X + 12 * d, Y, ivory);
			}
		}
		const rockets = s.loadout.rack === 'rockets';
		if (rockets) {
			const rack = s.mounts[2];
			if (rack.warning && rack.ammo) label('POD   /   ' + rack.warning, X, Y + 48, 16, ivory);
			const ready = s.mounts[2].ammo > 0 && s.mounts[2].cooldown === 0 && !s.vent;
			const radius = Y * Math.tan(Math.PI / 45) / Math.tan(camera.fov * Math.PI / 360);
			for (const d of [-1, 1]) for (const k of [-1, 1]) {
				const x = X + d * radius, y = Y + k * radius;
				line(x, y, x - 7 * d, y, ready ? gold : ivory);
				line(x, y, x, y - 7 * k, ready ? gold : ivory);
			}
		}
		const aim = target ? gold : mint;
		ring(ax, ay, 16, '#041424aa', 4);
		ring(ax, ay, 16, aim, 1.8);
		for (const d of [-1, 1]) {
			line(ax + 9 * d, ay, ax + 29 * d, ay, dark, 4);
			line(ax + 9 * d, ay, ax + 29 * d, ay, aim, 2);
			if (hit) for (const k of [-1, 1]) line(ax + 20 * d, ay + 20 * k, ax + 29 * d, ay + 29 * k, ivory, 3);
		}
		rect(ax - 2, ay - 2, 4, 4, ivory);
		if (target) {
			ring(ax, ay, 34, s.lock === 1 ? gold : ivory, 2.7, s.lock);
			label(names[target.kind].toUpperCase() + '   ' + Math.round(distance(player, target)) + ' M', ax, ay - 66, 20, ivory);
			label(s.section.toUpperCase() + '  ' + percent(s.section === 'core' ? target.hp / target.maxHp : target[s.section]), ax, ay - 45, 17, gold);
			const rack = s.mounts[2];
			if (!rockets && rack.warning && rack.ammo) label('RACK  /  ' + rack.warning, ax, ay + 48, 16, ivory);
			if (s.lock === 1) label('LOCK   ' + (pad ? 'RB' : touch ? '' : 'Q'), ax, ay + 48, 18, gold);
			s.mounts.forEach(function (m, i) {
				if (i === 2 || !m.warning) return;
				const dx = (i === 0 ? -1 : 1) * (portrait ? 74 : 102);
				label(m.warning, ax + dx, ay, portrait ? 14 : 17, gold, 'center', portrait ? 61 : 90);
			});
		}
		const contact = s.designated ?? target;
		if (contact && contact.hp > 0 && device === 'mouse' && Math.abs(contact.speed) > 1 && visible(s, s.eye, aimPoint(contact))) {
			for (const [i, m] of s.mounts.entries()) {
				if (m.weapon !== 'plasma' && m.weapon !== 'rotary' || m.ammo === 0) continue;
				const lead = projected.copy(leadPoint(s, m.weapon, contact)).project(camera);
				if (lead.z >= 1 || Math.abs(lead.x) > .75 || Math.abs(lead.y) > .55) continue;
				const x = X * (1 + lead.x), y = Y * (1 - lead.y);
				const d = i === 0 ? -1 : 1;
				ring(x, y, 5, dark, 4);
				ring(x, y, 5, mint, 1.5);
				line(x + d * 5, y, x + d * 11, y, mint, 1.5);
			}
		}
		if (time < scoreUntil && !portrait) label(score, X, Y + 75, 19, ivory);
		const a = angle(player.hull - s.torsoYaw);
		if (!small) {
			rect(X - 138, 14, 276, 44, dark);
			for (let i = -6; i <= 6; i++) {
				const step = Math.round((s.torsoYaw * 36) / Math.PI) + i;
				const x = X + (step - (s.torsoYaw * 36) / Math.PI) * 21;
				rect(x, 43, 2, step % 3 === 0 ? 10 : 5, ivory);
				if (step % 3 === 0) label(String((step * 5 + 360) % 360).padStart(3, '0'), x, 30, 16);
			}
			label('▼', X, 51, 15, mint);
			const limit = drives[s.loadout.frame].twist;
			const travel = a / limit;
			const nearStop = Math.abs(travel) > .96;
			rect(X - 138, 58, 276, 29, dark);
			rect(X - 126, 61, 252, 2, '#587282');
			for (const d of [-1, 1]) rect(X + d * 126 - 1, 56, 3, 8, gold);
			rect(X, 61, 126 * travel, 2, gold);
			label('▲', X + travel * 126, 61, 15, nearStop ? red : gold);
			const heading = Math.round(player.hull * 180 / Math.PI + 360) % 360;
			label((s.aligning ? 'ALIGNING' : s.centering ? 'CENTERING' : 'LEGS') + '   ' + String(heading).padStart(3, '0') +
				'°     /     ' + (nearStop ? 'LIMIT' : 'TWIST') + '   ' + Math.round(-a * 180 / Math.PI) + '°', X, 76, 15, nearStop ? red : ivory);
		}
		const start = W * 0.093;
		const width = Math.min(325, W * (portrait ? 0.5 : 0.32));
		rect(start, 32, width, 62, dark);
		rect(start, 32, 4, 62, gold);
		label(stage.label.toUpperCase(), start + 14, 53, 23, ivory, 'left', width - 22);
		let note: string;
		if (stage.kind === 'clear') {
			const count = remainingHostiles(s);
			note = count + (count === 1 ? ' HOSTILE' : ' HOSTILES');
		} else if (stage.kind === 'defend') {
			note = Math.ceil((stage.duration ?? 40) - s.elapsed) + ' S  /  ' + percent((s.tower?.hp ?? 0) / (s.tower?.maxHp ?? 1)) + ' HP';
		} else note = Math.round(distance(player, stage)) + ' M   /   ' + percent(s.progress);
		label('0' + (s.index + 1) + '   ' + note, start + 14, 78, 18, gold, 'left', width - 24);
		rect(start, 92, s.progress * width, 3, gold);
		const ally = s.units.find((u) => u.team === 'ally');
		if (ally)
			label(
				'REN   ' + (ally.hp ? percent(ally.hp / ally.maxHp) + '  ' + s.order.toUpperCase() : 'OFFLINE'),
				start + 6,
				111,
				17,
				mint,
				'left',
				width
			);
		if (job) {
			const active = meetsBonus(job.job,s);
			const goal = job.job === 'strike' ? Math.ceil(deadline-time) + ' S LEFT' : job.bonus.toUpperCase();
			label(active ? 'BONUS   /   ' + goal : 'BONUS MISSED', start + 6, ally ? 131 : 111, 16, active ? gold : ivory, 'left', width - 10);
		}
		// Individual limb lamps open as damage accumulates. The center shows drive health.
		if (!portrait) {
			const conditions = [player.left, player.legs, player.right];
			conditions.forEach(function (health, i) {
				if (health === 1) return;
				const x = X + (i - 1) * 82;
				const color = health > 0.45 ? mint : health > 0.15 ? gold : red;
				rect(x - 39, 456, 78, 28, dark);
				rect(x - 36, 480, 72 * health, 3, color);
				label((['L', 'LEG', 'R'][i] ?? '') + '  ' + percent(health), x, 469, 17, color);
			});
		}
		const r = Math.min(portrait ? 46 : 69, W * 0.112);
		radar(s, W - start - r, portrait ? 48 + r : 24 + r, r);
		const marked = s.designated;
		if (marked && marked.hp > 0 && portrait) {
			label('◆  ' + Math.round(distance(player, marked)) + ' M', W - start - r, 42, 16, gold, 'center', r * 2);
		}
		if (marked && marked.hp > 0 && !portrait) {
			const base = W - start - r - 93;
			const y = 176;
			const width = 186;
			const core = marked.hp / marked.maxHp;
			rect(base, y, width, 28, dark);
			rect(base, y + 26, width * core, 2, gold);
			label('◆   ' + names[marked.kind].toUpperCase() + '  /  ' + Math.round(distance(player, marked)) + ' M   ' +
				percent(core), base + width / 2, y + 13, 16, gold, 'center', width - 8);
			if (marked.height > 8 && marked.kind !== 'tower') {
				rect(base, y + 28, width, 27, dark);
				[marked.left,marked.legs,marked.right].forEach(function (health, i) {
					const x = base + 31 + i * 62;
					label(['L ','LEG ','R '][i] + percent(health), x, y + 41, 15, health < .3 ? red : mint);
				});
			}
		}
		const vent = touch ? 'TAP VENT' : pad ? 'X   VENT' : 'V   VENT';
		const warning =
			s.shutdown ? 'SHUTDOWN   ' + s.vent.toFixed(1) + ' s' :
			s.vent > 0
				? 'COOLING   ' + s.vent.toFixed(1) + ' s'
				: s.heat > 80
					? 'HIGH HEAT   /   ' + vent
					: small && Math.abs(a) > drives[s.loadout.frame].twist * .96 ? 'TWIST LIMIT   /   ALIGN'
					: Math.max(Math.abs(player.x), Math.abs(player.z)) > s.mission.size - 24
						? 'SECTOR EDGE'
						: '';
		if (warning) label(warning, X, 229, 22, red, 'center', W * .85);
		const hint =
			s.shutdown ? 'VENT BEFORE 100 HEAT TO KEEP MOVING'
			: s.mission.training && !s.mission.crossing && s.index === 0 && Math.abs(a) < 0.33 && distance(player, stage) > 68 && s.throttle === 0
				? touch
					? 'DRAG TO AIM   /   ALIGN'
					: pad
						? 'RS   AIM     A   ALIGN LEGS'
						: 'MOUSE   AIM     F   ALIGN LEGS'
				: first && s.elapsed < 16 && stage.kind === 'clear'
					? pad
						? 'RT / LT   FIRE     RB   RACK     LB   ZOOM'
						: touch
							? 'DRAG TO AIM    •    HOLD GUNS TO FIRE'
							: 'LMB / RMB   FIRE     Q   RACK     SHIFT   ZOOM'
					: stage.kind !== 'clear' && !s.tower && distance(player, stage) <= (stage.radius ?? 30)
						? (touch ? 'STOP' : pad ? 'B   BRAKE' : 'SPACE   BRAKE') + '   /   ' + percent(s.progress)
						: Math.abs(a) > 0.34 && stage.kind !== 'clear'
							? 'ALIGN LEGS   ' + (touch ? '' : pad ? 'A' : 'F')
							: first && stage.kind !== 'clear'
								? pad
									? 'LS   THROTTLE / TURN      B   BRAKE'
									: touch
										? 'LEFT PAD   THROTTLE / TURN'
										: 'W S   THROTTLE     A D   TURN     SPACE   BRAKE'
								: '';
		if (hint) label(hint, X, portrait ? 446 : 512, portrait ? 16 : 20, gold, 'center', W * (portrait && touch ? .62 : .73));
		const voice = time < until ? message : s.elapsed < 5.8 ? stage.radio : '';
		if (voice) {
			const [speaker = '', body = ''] = voice.split('   /   ');
			const id = speaker === 'Ren' ? 2 : speaker === 'Pip' ? 1 : speaker === 'Venn' ? 3 : 0;
			const w = Math.min(W * (portrait ? 0.87 : 0.54), 516),
				l = X - w * 0.5,
				y = small ? 144 : 124;
			rect(l, y, w, 62, dark);
			if (speaker === 'Mercy') {
				label('RADIO', l + 31, y + 18, 16, gold);
				label('MERCY', l + 31, y + 40, 18);
			} else if (comm.naturalWidth) {
				const span = comm.naturalWidth / 2;
				c.drawImage(comm, (id % 2) * span, Math.floor(id / 2) * span, span, span, l, y, 62, 62);
			}
			const words = body.split(' ');
			let top = '',
				bottom = '';
			const font = portrait ? 15 : 20;
			c.font = '700 ' + font + 'px Condensed';
			for (const word of words) {
				if (bottom || c.measureText(top + ' ' + word).width > w - 92) bottom += ' ' + word;
				else top += (top ? ' ' : '') + word;
			}
			label(top, l + 74, y + (bottom ? 19 : 31), font, ivory, 'left', w - 85);
			if (bottom) label(bottom.trim(), l + 74, y + 42, font, ivory, 'left', w - 85);
		}
		// Match the physical CRT apertures of the dashboard art.
		c.save();
		cockpit();
		const panel = function (x: number, y: number, w: number, value: number, title: string, color: string) {
			label(title, x, y, 20, color, 'center', w);
			rect(x - w / 2, y + 16, w, 7, '#283344');
			rect(x - w / 2, y + 16, w * value, 7, color);
		};
		const hp = player.hp / player.maxHp;
		const legSpeed = Math.round(player.speed * 3.6);
		const left = portrait ? 0.175 * W : W * 0.277,
			right = W - left;
		const span = (portrait ? 0.27 : 0.08) * W;
		if (portrait) rect(0, 594, W, 126, dark);
		panel(left, 620, span, hp, (s.kitReady ? '+ ' : '') + 'CORE ' + percent(hp), hp < 0.35 ? red : mint);
		panel(right, 620, span, s.heat / 100, 'HEAT ' + Math.floor(s.heat), s.heat > 75 ? red : gold);
		label(legSpeed + ' KM/H', left, 654, 18, ivory, 'center', span);
		label('DRIVE ' + Math.round(s.throttle * 100) + '%', right, 654, 18, mint, 'center', span);
		const middle = portrait ? W * 0.16 : W * 0.081;
		label((s.loadout.fireMode ?? 'split').toUpperCase() + '   /   ' + (touch ? 'MODE' : pad ? 'D-RIGHT' : 'G'),
			X, 577, 16, mint);
		s.mounts.forEach(function (m, i) {
			const y = 599 + i * 28;
			const ready = m.ammo > 0 && !m.warning && s.vent === 0 && m.cooldown === 0 && (i !== 2 || rockets || s.lock === 1);
			const icon = (pad ? ['RT', 'LT', 'RB'] : touch ? ['1', '2', '3'] : ['L', 'R', 'Q'])[i];
			label(icon + '  ' + (m.reserve ? 'BACKUP' : i === 2 && rockets ? 'ROCKETS' : m.weapon.toUpperCase()), X - middle, y, 18, m.warning ? gold : ready ? mint : ivory, 'left', middle * 1.16);
			label(m.ammo === Infinity ? '∞' : m.ammo === 0 ? 'OUT' : String(m.ammo), X + middle, y, 18, ready ? gold : ivory, 'right', middle * 0.48);
			const fill = m.burn > 0 ? m.burn / .48 : m.spin > 0 ? m.spin : 1 - m.cooldown / (rockets && i === 2 ? rocketSpec : weapons[m.weapon]).cooldown;
			rect(X - middle, y + 11, middle * 2, 2, '#324151');
			rect(X - middle, y + 11, middle * 2 * clamp(fill, 0, 1), 2, m.burn || m.spin ? gold : ready ? mint : '#697987');
		});
		c.restore();
		if (player.legs === 0 || player.left === 0 || player.right === 0)
			label(
				[player.legs === 0 ? 'LEGS' : null, player.left === 0 ? 'LEFT' : null, player.right === 0 ? 'RIGHT' : null].filter(Boolean).join(' + ') +
					' DAMAGED',
				X,
				portrait ? 569 : 552,
				18,
				red
			);
	};
	return { draw, effect };
};

import { Vector3, type PerspectiveCamera } from 'three';
import { current, dangerRadius, salvoWarning, face, local, weaponReady, type Battle, type Ship } from './combat';

type Pen = CanvasRenderingContext2D;
const mint = '#67fbe8';
const red = '#ff7053';

// The firing sector and four shield gauges lie on the same plane as navigation.
// Projecting through the scene camera keeps them aligned during an orbit.
export const instruments = function (c: Pen, camera: PerspectiveCamera, b: Battle, w: number, h: number) {
	const v = new Vector3();
	const point = function (x: number, z: number, move = false) {
		v.set(x, 0, z).applyMatrix4(camera.matrixWorldInverse);
		v.z = Math.min(-1, v.z);
		v.applyMatrix4(camera.projectionMatrix);
		const u = (v.x + 1) * w / 2, y = (1 - v.y) * h / 2;
		if (move) c.moveTo(u, y);
		else c.lineTo(u, y);
	};
	const p = b.player, e = b.enemy;
	c.save();
	if (b.status === 'live') {
		const gun = current(b);
		const color = weaponReady(b) ? '#ffca6a' : mint;
		const half = gun.arc === 'Side' ? .69 : gun.arc === 'Bow' ? .42 : Math.PI;
		c.setLineDash([8, 8]);
		for (const a of gun.arc === 'Side' ? [-Math.PI / 2, Math.PI / 2] : [0]) {
			c.beginPath();
			if (half !== Math.PI) point(p.x, p.y, true);
			for (let i = 0; i <= 96; i++) {
				const angle = p.angle + a + half * (i / 48 - 1);
				point(p.x + gun.range * Math.cos(angle), p.y + gun.range * Math.sin(angle));
			}
			c.closePath();
			c.fillStyle = color + '13'; c.fill();
			c.lineWidth = 1.3; c.strokeStyle = color + '77'; c.stroke();
		}
		const warning = salvoWarning(b);
		const mark = warning?.mark;
		const aim = mark ?? p;
		c.beginPath(); point(aim.x, aim.y, true); point(e.x, e.y);
		c.setLineDash([3, 7]); c.strokeStyle = mark ? red : '#ffffff66'; c.stroke();
		c.setLineDash([]);
		if (mark) {
			const radius = dangerRadius(b);
			const free = warning.safe;
			c.beginPath();
			for (let i=0; i<=64; i++) {
				const a = Math.PI*i/32;
				point(mark.x + radius*Math.cos(a), mark.y + radius*Math.sin(a), i === 0);
			}
			c.fillStyle = '#fb3b2855'; c.fill();
			c.strokeStyle = '#1f0a19'; c.lineWidth = 5; c.stroke();
			c.strokeStyle = free ? mint : '#ff8064'; c.lineWidth = 2.5; c.stroke();
			for (let i=0; i<8; i++) {
				const a = Math.PI*i/4;
				const u = Math.cos(a), v = Math.sin(a);
				const r = radius + 17 + 6*Math.sin(b.time*8);
				c.beginPath();
				point(mark.x+radius*u,mark.y+radius*v,true); point(mark.x+r*u,mark.y+r*v);
				c.stroke();
			}
		}
	}
	const gauges = function (s: Ship, target: Ship) {
		if (!s.hp) return;
		const brace = s === p && b.brace > 0;
		for (const [i, value] of s.shields.entries()) {
			const arc = function (fraction: number) {
				c.beginPath();
				for (let j = 0; j <= 36; j++) {
					const a = i * Math.PI / 2 - .74 + 1.48 * fraction * j / 36;
					const x = Math.cos(a), z = Math.sin(a);
					const r = 1 / Math.hypot(x / 171, z / 84);
					const pos = local(s, r*x, r*z);
					point(pos.x, pos.y, !j);
				}
			};
			const hot = face(s, target) === i || brace;
			c.globalAlpha = hot ? 1 : .53;
			arc(1);
			c.lineWidth = hot ? 6 : 4; c.strokeStyle = '#061227'; c.stroke();
			c.lineWidth = 2; c.strokeStyle = '#b56969'; c.stroke();
			arc(brace ? 1 : value / s.cap);
			c.lineWidth = hot ? 3.5 : 2; c.strokeStyle = brace ? 'white' : s === p ? mint : red; c.stroke();
		}
	};
	gauges(p,e); gauges(e,p);
	c.restore();
};

export const drawStars = function (c: Pen, w: number, h: number, time: number, battle?: Battle) {
	const x = battle ? (battle.player.x + battle.enemy.x) / 2 : time * 4;
	const y = battle ? (battle.player.y + battle.enemy.y) / 2 : time * -2;
	for (let i = 1; i <= 175; i++) {
		const rate = .15 + i % 4 * .16;
		const u = ((i * 211.37 - x * rate) % w + w) % w;
		const v = ((Math.sin(i * 72.13) * 2042 - y * rate) % h + h) % h;
		c.globalAlpha = .4 + .35 * Math.sin(i + time * rate * 3);
		const r = i % 8 ? 1 : 1.7;
		c.fillStyle = i % 3 ? '#ffeecc' : '#ffc477'; c.fillRect(u, v, r, r);
		if (i % 17 === 0) {
			c.fillRect(u - 4, v, 9, 1); c.fillRect(u, v - 4, 1, 9);
		}
	}
	c.globalAlpha = 1;
};

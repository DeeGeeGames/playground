import { Vector3, type PerspectiveCamera } from 'three';
import { boss, distance, facing, height, type Run, type Point } from './combat';
import { obstacles } from './types';

export const radar = function (canvas: HTMLCanvasElement, s: Run, yaw: number, camera: PerspectiveCamera) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const width = canvas.clientWidth, h = canvas.clientHeight;
	if (width !== canvas.width || h !== canvas.height) {
		canvas.width = width;
		canvas.height = h;
	}
	ctx.clearRect(0, 0, width, h);
	const size = Math.min(76, width * .12, h * .103);
	const x = width - size - 17, y = size + (width < 650 ? 54 : 15);
	const dot = function (x: number, y: number, r: number, color: string, stroke = false) {
		ctx.beginPath();
		ctx.arc(x, y, r, 0, 2 * Math.PI);
		if (stroke) {
			ctx.strokeStyle = color;
			ctx.stroke();
		} else {
			ctx.fillStyle = color;
			ctx.fill();
		}
	};
	dot(x, y, size, '#071124ca');
	dot(x, y, size, '#cde7e9', true);
	dot(x, y, size * .5, '#597185', true);
	ctx.save();
	ctx.beginPath();
	ctx.arc(x, y, size, 0, Math.PI * 2);
	ctx.clip();
	const ping = function (p: Point, color: string, r: number, far = false) {
		const angle = facing(s.player, p) - yaw;
		const d = Math.min(far ? size - r : 1e4, distance(s.player,p) * size / 40);
		if (d <= size + r) dot(x + Math.sin(angle) * d, y - Math.cos(angle) * d, r, color);
	};
	for (const p of obstacles) ping(p, '#777d88', p.r * size / 40);
	for (const d of s.drops) ping(d, d.kind === 'cell' ? '#39fffd' : '#ffed71', d.kind === 'cell' ? 1.3 : 3);
	for (const e of s.foes) ping(e, boss(e) ? '#ffb632' : '#ff4052', boss(e) ? 5 : 2.4, boss(e));
	ctx.restore();
	ctx.fillStyle = '#fff';
	ctx.beginPath();
	ctx.moveTo(x, y - 6);
	ctx.lineTo(x + 4, y + 4);
	ctx.lineTo(x - 4, y + 4);
	ctx.fill();
	const e = s.aim;
	if (!e || e.health <= 0) return;
	const pos = new Vector3(e.x, height(e), e.z).project(camera);
	if (pos.z > 1 || pos.z < -1 || Math.abs(pos.x) > 1 || Math.abs(pos.y) > 1) return;
	const px = width * (1 + pos.x) / 2, py = h * (1 - pos.y) / 2;
	const r = Math.min(45, Math.max(13, e.r * h / Math.max(1, distance(e, s.player) + 10)));
	for (let i = 0; i < 4; i++) {
		ctx.beginPath();
		ctx.arc(px, py, r, i * Math.PI * .5 + .45, i * Math.PI * .5 + 1.11);
		ctx.strokeStyle = '#222338';
		ctx.lineWidth = 4;
		ctx.stroke();
		ctx.strokeStyle = '#ffed7a';
		ctx.lineWidth = 2;
		ctx.stroke();
	}
	ctx.lineWidth = 1;
};

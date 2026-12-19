// Sample the same spherical surface at a different longitude for each port.
const atlas = new Map<number, string>();
const sand = ['#211d31', '#58303b', '#914334', '#c65d38', '#e88342', '#ffb750', '#ffe294', '#fff4d1'];
const ice = ['#10182b', '#1a3150', '#275481', '#347faf', '#56b1cf', '#8bdbe7', '#cef4fb', '#ffffff'];
const moss = ['#101a2a', '#143549', '#1b5462', '#1d7f76', '#49a76c', '#8fc764', '#d8e89e', '#fffed8'];

export const planetArt = function (id: number): string {
	const cached = atlas.get(id);
	if (cached) return cached;
	const globe = document.createElement('canvas');
	globe.width = globe.height = 96;
	const ctx = globe.getContext('2d');
	if (!ctx) return '';
	const colors = id % 3 === 0 ? sand : id % 3 === 1 ? ice : moss;
	for (let y = 0; y < 96; y++) {
		for (let x = 0; x < 96; x++) {
			const u = (x - 47.5) / 47.5;
			const v = (y - 47.5) / 47.5;
			const z = Math.sqrt(1 - u * u - v * v);
			if (!Number.isFinite(z)) continue;
			const a = Math.atan2(u, z) + 4 * id;
			const b = Math.asin(v) + Math.sin(3 * a) * .09;
			const land = Math.cos(a * 6 - b * 4) + Math.cos(b * 15 + a * 2)
				+ .6 * Math.sin(23 * a + b * 32) + .35 * Math.cos(b * 47 + a * 42);
			const cloud = Math.cos(b * 40 + 2 * Math.sin(3 * a) + Math.cos(9 * b - a) + Math.sin(a * 10 + 50 * b) * .5);
			const light = .6 * z - .58 * u - .54 * v;
			const shade = 1.25 + light * 4 + (land > .2 ? 1 : land < -1 ? -.8 : 0)
				+ (cloud > .82 && land > -.6 ? 1.5 : 0) + (z < .25 ? 1.9 : 0);
			ctx.fillStyle = colors[Math.min(7, Math.max(0, Math.floor(shade)))] ?? '#ffffff';
			ctx.fillRect(x, y, 1, 1);
		}
	}
	const url = globe.toDataURL();
	atlas.set(id, url);
	return url;
};

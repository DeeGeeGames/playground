import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { farShore } from './landmarks';
import { atmosphere, overhead, skyline } from './skies';
import { rng, type Contract } from './campaign';

const palettes = {
	amber: ['#1b425d', '#f48b62', '#ffcd84', '#fff6b6', '#604357', '#2d364a', '#ac7262', '#192f3e'],
	storm: ['#10172d', '#465b73', '#b7dadd', '#deffff', '#405166', '#233349', '#65859b', '#192937'],
	haze: ['#544564', '#d77554', '#ffd397', '#ffe9c0', '#ac6451', '#533d44', '#c68d68', '#322e3b'],
	dawn: ['#28456b', '#d97882', '#ffdbbd', '#fffadd', '#735a7c', '#393354', '#ba7d89', '#323349'],
	night: ['#060d29', '#353766', '#9a7894', '#a4eeff', '#353859', '#141d38', '#685275', '#10213e'],
} as const;
const canvasTexture = function (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');
	paint(ctx);
	const tex = new T.CanvasTexture(canvas);
	tex.magFilter = T.NearestFilter;
	tex.minFilter = T.LinearMipMapLinearFilter;
	tex.wrapS = T.RepeatWrapping;
	return tex;
};

// Cylindrical mural. Both the water and sky sample it, so reflections track head movement.
const palette = function ({ planet, sky }: Contract) {
	return planet && planet !== 'brine' ? atmosphere[planet] : palettes[sky];
};
const horizon = function (site: Contract) {
	const { sky, seed, planet } = site;
	const [top, middle, base, sun, far, ridge] = palette(site);
	const r = rng(seed);
	return canvasTexture(3072, 560, function (c) {
		const gradient = c.createLinearGradient(0, 165, 0, 500);
		gradient.addColorStop(0, top);
		gradient.addColorStop(0.76, middle);
		gradient.addColorStop(1, base);
		c.fillStyle = gradient;
		c.fillRect(0, 0, 3072, 560);
		const x = 1682 + (seed % 185);
		if (sky === 'night' || planet === 'umbra' || planet === 'rime') {
			c.fillStyle = '#e3eaff';
			for (let i = 0; i < 1900; i++) c.fillRect(r() * 3072, r() * 410, 1, 1);
		}
		const radius = planet === 'umbra' ? 11 : 45;
		const glow = c.createRadialGradient(x, 410, radius === 11 ? 0 : 20, x, 410, radius === 11 ? 66 : 282);
		glow.addColorStop(0, sun);
		glow.addColorStop(1, sun + '00');
		c.fillStyle = glow;
		c.fillRect(x - 300, 0, 600, 560);
		c.fillStyle = sun;
		for (let j = -radius; j <= radius; j++) {
			const len = Math.floor(Math.sqrt(radius ** 2 - j * j));
			c.fillRect(x - len, 410 + j, len * 2, 1);
		}
		if (planet) overhead(c, planet);
		// Wrap each noise octave across the panorama seam. Terrace the
		// density to shade long cloud banks in flat bands of pixel color.
		const cloudField = function (cols: number, rows: number) {
			const field = Float32Array.from({ length: cols * (rows + 1) }, r);
			return function (u: number, v: number) {
				const x = u * cols,
					y = v * rows;
				const left = Math.floor(x) % cols,
					right = (left + 1) % cols;
				const fx = x - Math.floor(x),
					fy = y - Math.floor(y),
					k = Math.floor(y) * cols;
				const a = (field[k + left] ?? 0) * (1 - fx) + (field[k + right] ?? 0) * fx;
				const b = (field[k + cols + left] ?? 0) * (1 - fx) + (field[k + cols + right] ?? 0) * fx;
				return a * (1 - fy) + b * fy;
			};
		};
		const banks = cloudField(13, 10),
			rolls = cloudField(49, 23),
			tufts = cloudField(137, 61);
		const t = sky === 'night' || sky === 'storm' ? top : far;
		const tones = ['', base + '38', t + '55', t + '88', t + 'bd'];
		c.globalAlpha = planet === 'umbra' ? 0.12 : planet === 'rime' ? 0.42 : 1;
		for (let y = 0; y < 340; y += 2) {
			let start = 0,
				previous = '';
			for (let i = 0; i <= 3072; i += 2) {
				const u = i / 3072,
					v = y / 340;
				const sample = banks(u, v) * 0.54 + rolls(u, v) * 0.29 + tufts(u, v) * 0.17 - 0.3 * (1 - v) ** 2;
				const cloud = sample + (sky === 'storm' ? 0.12 : 0);
				const color = tones[cloud < 0.49 ? 0 : cloud < 0.51 ? 1 : cloud < 0.56 ? 2 : cloud < 0.63 ? 3 : 4] ?? '';
				if (color === previous && i < 3072) continue;
				if (previous) {
					c.fillStyle = previous;
					c.fillRect(start, y + 120, i - start, 2);
				}
				start = i;
				previous = color;
			}
		}
		for (let layer = 0; layer < 3; layer++) {
			c.fillStyle = layer === 2 ? ridge : far;
			c.globalAlpha = 0.43 + layer * 0.23;
			let noise = 0;
			for (let i = 0; i < 3072; i++) {
				noise = noise * 0.938 + (r() - 0.5) * 5;
				const high = 432 + layer * 21 + Math.sin(i * 0.026 + layer) * 11 + Math.cos(i * 0.009) * 16 + noise + Math.sin(i * 0.116) * 3;
				c.fillRect(i, Math.floor(high), 1, 140);
			}
		}
		c.globalAlpha = 1;
		if (planet && planet !== 'brine') {
			skyline(c, planet, seed);
			return;
		}
		for (let i = 0; i < 230; i++) {
			const l = Math.floor(r() * 3072),
				y = 446 + Math.floor(r() * 42);
			c.fillStyle = ridge;
			c.fillRect(l, y, 12, 90);
			c.fillRect(l + 2, y - 8, 8, 8);
			c.fillRect(l + 7, y - 19, 2, 13);
			if (i % 31 === 0) {
				c.fillRect(l + 5, y - 59, 4, 52);
				c.fillRect(l - 10, y - 53, 51, 3);
				c.fillRect(l + 37, y - 51, 1, 24);
				c.beginPath();
				c.moveTo(l + 7, y - 66);
				c.lineTo(l + 39, y - 51);
				c.lineTo(l + 7, y - 62);
				c.fill();
			}
			c.fillStyle = '#ffb058';
			c.fillRect(l + 2, y + 3, 4, 1);
			c.fillStyle = '#ff6441';
			c.fillRect(l + 7, y - 20, 2, 2);
		}
	});
};

const blocks = function () {
	const pieces: { matrix: T.Matrix4; color: T.Color }[] = [];
	const box = function (x: number, y: number, z: number, w: number, h: number, d: number, color: string, tilt = 0) {
		const m = new T.Matrix4().makeRotationZ(tilt);
		m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
		pieces.push({ matrix: m, color: new T.Color(color) });
	};
	const mesh = function () {
		const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial({ emissive: 0x070915 }), pieces.length);
		pieces.forEach(function (p, i) {
			batch.setMatrixAt(i, p.matrix);
			batch.setColorAt(i, p.color);
		});
		return batch;
	};
	return { box, mesh };
};

export const beaconTower = function (friendly: boolean) {
	const { box, mesh } = blocks();
	const signal = friendly ? '#4cfff4' : '#ff4214';
	for (let i = 0; i < 6; i++) {
		box(0, 1 + i * 2, 0, 10 - i, 2, 10 - i, i % 2 ? '#4d5055' : '#252938');
		box(0, 2 + i * 2, 0, 10.2 - i, 0.24, 10.2 - i, i % 2 ? signal : '#e8c393');
	}
	box(0, 14, 0, 1, 8, 1, '#282636');
	for (const x of [-3, 3]) {
		box(x, 13, 0, 0.6, 7, 0.65, '#b24428', -x * 0.18);
		box(x, 13, 0, 1, 3, 3, signal);
	}
	box(0, 18, 0, 1.6, 0.8, 1.6, signal);
	return mesh();
};
// Paint the quay on a single sheet. The six faces of each solid cover box
// sample separate tiles, leaving its collision dimensions untouched.
const warehouses = function (site: Contract) {
	const r = rng(site.seed + 133);
	const { planet } = site;
	const colour = planet === 'umbra' ? ['#34204a', '#534272', '#3c3463', '#373051', '#8269a5']
		: planet === 'rime' ? ['#4b839e', '#809aba', '#4589b0', '#b9dced', '#74adae']
		: planet === 'verdant' ? ['#d1c597', '#a5ae86', '#a6c6a8', '#c5c99c', '#d2c6a7']
		: planet === 'cinder' ? ['#80322b', '#352b3a', '#a24d26', '#68504a', '#483c45']
		: ['#b44b35', '#555f70', '#817467', '#416171', '#944332'];
	const night = site.sky === 'night';
	const tile = 192;
	const atlas = canvasTexture(tile * 4, tile * 4, function (c) {
		const rect = function (x: number, y: number, w: number, h: number, color: string) {
			c.fillStyle = color;
			c.fillRect(x, y, w, h);
		};
		const dark = '#151e2f',
			iron = '#313e51',
			trim = '#9aa6a2',
			chalk = '#dfd4ae';
		const glow = planet === 'umbra' ? '#ffb4ff' : planet === 'cinder' ? '#ffaf43' : night ? '#ffe878' : '#ffe8a2';
		for (let i = 0; i < 16; i++) {
			c.save();
			c.translate((i % 4) * tile, Math.floor(i / 4) * tile);
			c.beginPath();
			c.rect(0, 0, tile, tile);
			c.clip();
			const hull = colour[i % 5] ?? iron;
			const accent = planet === 'umbra' ? '#db88ff' : planet === 'rime' ? '#9efcfa' : i % 2 === 0 ? '#e6a24c' : '#d35f36';
			const panel = function (x: number, y: number, w: number, h: number) {
				rect(x, y, w, h, dark);
				rect(x + 2, y + 1, w - 4, h - 4, iron);
				for (let k = 0; k < h - 7; k += 5) rect(x + 2, y + 2 + k, w - 4, 2, '#596170');
			};
			const windows = function (y: number, count: number, lit: boolean) {
				rect(6, y - 2, 180, 16, dark);
				const w = Math.floor(176 / count);
				for (let j = 0; j < count; j++) {
					const x = 9 + j * w;
					const open = lit && r() > (night ? 0.13 : 0.42);
					rect(x, y, w - 2, 9, open ? glow : '#4d5972');
					rect(x, y, w - 2, 2, open ? planet === 'umbra' ? '#8b61e5' : '#ffa431' : '#27354a');
					rect(x, y + 9, w - 2, 2, open ? '#986142' : '#192232');
				}
			};
			rect(0, 0, 192, 192, hull);
			for (let x = 0; x < 192; x += 4) {
				rect(x, 0, 1, 192, '#21192738');
				rect(x + 1, 0, 1, 192, '#ffcc9425');
			}
			for (let j = 0; j < 220; j++) {
				const x = Math.floor(r() * 190),
					y = Math.floor(r() * 180);
				rect(x, y, 1, Math.floor(r() * 11) + 1, j % 3 ? '#2e21352e' : '#ffd58424');
			}
			rect(0, 133, 192, 59, iron);
			rect(0, 133, 192, 6, accent);
			rect(0, 139, 192, 3, dark);
			rect(0, 176, 192, 16, dark);
			rect(0, 0, 192, 6, dark);
			rect(0, 5, 192, 2, trim);
			rect(0, 7, 192, 6, '#141e2a88');
			for (const x of [4, 60, 126, 184]) {
				rect(x - 2, 6, 8, 169, '#202a3988');
				rect(x, 6, 4, 169, iron);
				rect(x, 6, 1, 169, trim);
			}
			windows(18, 12, i % 3 !== 1);
			if (i < 5) {
				rect(24, 72, 144, 120, dark);
				panel(29, 78, 134, 113);
				rect(21, 66, 150, 9, iron);
				rect(26, 67, 140, 3, trim);
				for (let j = 0; j < 7; j++) rect(35 + j * 18, 71, 11, 4, j % 2 ? dark : glow);
				for (const x of [25, 163]) for (let j = 0; j < 5; j++) rect(x, 142 + j * 10, 5, 5, accent);
				rect(94, 78, 4, 114, dark);
			} else if (i < 10) {
				windows(49, 8, true);
				windows(81, 8, i % 2 === 0);
				windows(112, 8, true);
				for (const x of [12, 65, 131]) panel(x, 143, 46, 27);
				rect(96, 146, 21, 46, dark);
				rect(98, 146, 17, 5, glow);
			} else if (i < 15) {
				panel(12, 42, 39, 59);
				panel(139, 43, 38, 48);
				panel(67, 129, 55, 63);
				for (const x of [18, 34, 151, 165]) {
					rect(x, 107, 10, 82, dark);
					rect(x, 107, 7, 82, trim);
					rect(x, 124, 8, 5, accent);
				}
				c.font = 'bold 43px monospace';
				c.fillStyle = chalk;
				c.fillText(String(i + 10), 69, 88);
				rect(69, 94, 50, 3, accent);
			} else {
				rect(0, 0, 192, 192, iron);
				for (let x = 0; x < 192; x += 24) rect(x, 0, 2, 192, dark);
				panel(34, 60, 56, 60);
				panel(98, 60, 56, 60);
				rect(6, 8, 180, 4, accent);
				rect(6, 180, 180, 4, accent);
			}
			if (i === 15 && planet && planet !== 'brine') {
				if (planet === 'verdant' || planet === 'rime') {
					rect(0, 0, 192, 192, planet === 'rime' ? '#d9ecfc' : '#488441');
					for (let j = 0; j < 400; j++) rect(Math.floor(r()*192), Math.floor(r()*192), 14, 11, j % 2 ? '#17395220' : '#ffffcb30');
				}
			} else if (planet === 'verdant') {
				// Lintel stones, a stepped opening and vines growing down the joints.
				const leaf = ['#17533f', '#28834d', '#6caf50', '#a6cf54'];
				rect(0, 0, 192, 192, hull);
				for (let j = 0; j < 8; j++) {
					for (let k = -1; k < 5; k++) {
						const x = k * 48 + 24 * (j % 2), y = j * 24;
						rect(x, y, 47, 23, '#315846');
						rect(x, y, 45, 20, hull);
						rect(x, y, 45, 3, '#fff6d8');
						rect(x, y, 46, 21, 'rgba(57,95,76,' + r() * 0.37 + ')');
					}
				}
				for (let j = 0; j < 5; j++) {
					rect(40 + j * 8, 94 - 14 * j, 112 - j * 16, 98 + 14 * j, '#576f52');
					rect(45 + j * 8, 98 - 14 * j, 102 - j * 16, 94 + 14 * j, '#102f2a');
				}
				for (const x of [63, 94, 125]) rect(x, 108, 4, 84, '#5ebea7');
				rect(0, 11, 192, 12, '#e4ddb5');
				rect(0, 23, 192, 6, '#486456');
				for (let x = 0; x < 192; x += 6) {
					const length = 3 + Math.floor(8 * r() + r() ** 4 * 16);
					for (let y = length; y > 0; y--) {
						const left = Math.floor(x + r() * 6);
						rect(left - 6, y * 5, 9, 6, leaf[Math.floor(r() * 2 + 1.8 - 1.6 * y / length)] ?? '#388458');
					}
					rect(x, 0, 6, 8, '#61933d');
				}
			} else if (planet === 'rime') {
				rect(0, 0, 192, 9, '#d8fdff');
				for (let x = 0; x < 192; x += 3) {
					rect(x, 7, 3, Math.floor(9 * r()), '#97dbe5');
					if (r() < 0.32) rect(x, 7, 2, Math.floor(r() * 26), '#e1f9ff');
					rect(x, 170 + Math.floor(Math.sin(x * 0.05) * 7 + r() * 3), 3, 36, '#c1d9eb');
				}
			} else if (planet === 'cinder') {
				rect(0, 119, 192, 73, '#2a2030');
				for (let x = 0; x < 192; x += 16) {
					for (let k = 0; k < 9; k++) rect(x + k, 119 + k, 8, 1, '#ff9e24');
					rect(x + 4, 133, 7, 51, '#782627');
					rect(x + 5, 139, 5, 43, '#ff5d13');
					rect(x + 5, 149, 5, 33, '#ffbe27');
				}
				for (const y of [143, 159, 175]) rect(0, y, 192, 4, dark);
			} else if (planet === 'umbra') {
				for (const x of [9, 175]) {
					rect(x, 9, 7, 183, '#221f4b');
					for (let k = 0; k < 8; k++) rect(x + 2, 10 + 23 * k, 3, 17, glow);
				}
				rect(0, 6, 192, 4, glow);
			}
			c.restore();
		}
	});
	atlas.colorSpace = T.SRGBColorSpace;
	atlas.wrapS = T.ClampToEdgeWrapping;
	const pieces = site.buildings.map(function (b) {
		const shape = new T.BoxGeometry(b.w, b.h, b.d);
		const uv = shape.attributes['uv'];
		if (!uv) throw new Error('Missing warehouse mapping');
		const coat = Math.floor(r() * 5);
		for (let face = 0; face < 6; face++) {
			const id = face === 2 || face === 3 ? 15 : coat + 5 * ((face + (b.h > 19 ? 1 : 0)) % 3);
			for (let j = 0; j < 4; j++) {
				const k = 4 * face + j;
				uv.setXY(k, ((id % 4) + 0.005 + 0.99 * uv.getX(k)) / 4, (3 - Math.floor(id / 4) + 0.005 + 0.99 * uv.getY(k)) / 4);
			}
		}
		return shape.translate(b.x, b.h / 2, b.z);
	});
	const geometry = pieces.length ? mergeGeometries(pieces) : new T.BufferGeometry();
	for (const p of pieces) p.dispose();
	const material = new T.MeshLambertMaterial({ map: atlas, emissive: 0x040714 });
	material.onBeforeCompile = function (shader) {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <map_fragment>',
			`
			#include <map_fragment>
			if (diffuseColor.r > .88 && diffuseColor.g > .55) totalEmissiveRadiance += diffuseColor.rgb;
		`
		);
	};
	const mesh = new T.Mesh(geometry, material);
	return {
		mesh,
		dispose() {
			atlas.dispose();
			geometry.dispose();
			material.dispose();
		},
	};
};

export const basin = function (site: Contract) {
	const data = palette(site);
	const clock = { value: 0 };
	const defines = { [site.planet?.toUpperCase() ?? 'HOME']: 1 };
	const { box, mesh } = blocks();
	const wharf = warehouses(site);
	farShore(site, box);
	const shore = mesh();
	shore.material.customProgramCacheKey = () => site.planet ?? 'home';
	shore.material.onBeforeCompile = function (shader) {
		shader.uniforms['time'] = clock;
		shader.fragmentShader = '#define ' + (site.planet?.toUpperCase() ?? 'HOME') + '\nuniform float time;\n' + shader.fragmentShader.replace(
			'#include <color_fragment>',
			`
			#include <color_fragment>
			#ifdef UMBRA
				if(diffuseColor.r>.43) totalEmissiveRadiance+=diffuseColor.rgb*(1.6+.42*sin(time*2.7));
			#elif defined(CINDER)
				if(diffuseColor.r>.75) totalEmissiveRadiance+=diffuseColor.rgb*(1.1+.16*sin(time*7.));
			#elif defined(VERDANT)
				if(diffuseColor.b>.5&&diffuseColor.g>.65) {
					float crest=fract(vViewPosition.y*.08-time*.83);
					totalEmissiveRadiance+=diffuseColor.rgb*(.46+.8*step(.82,crest));
				}
			#elif defined(BRINE)
				if(diffuseColor.g>.86) totalEmissiveRadiance+=diffuseColor.rgb*(1.+pow(max(cos(time*1.8),0.),14.)*2.);
			#endif
		`
		);
		// A lighter veil keeps the far bank distinct from the painted skyline.
		shader.vertexShader = shader.vertexShader.replace(
			'#include <fog_vertex>',
			`
			#include <fog_vertex>
			#ifdef USE_FOG
				vFogDepth *= .37;
			#endif
		`
		);
	};
	const { size } = site;
	const map = canvasTexture(2048, 2048, function (c) {
		c.fillStyle = '#fff';
		c.fillRect(0, 0, 2048, 2048);
		c.translate(1024, 1024);
		c.scale(1024 / size, 1024 / size);
		// Red carries baked building shadows.
		for (const b of site.buildings) {
			const { x, z, w, d, h } = b;
			const a = x - w / 2,
				f = z - d / 2;
			c.fillStyle = '#2affff';
			c.beginPath();
			c.moveTo(a, f);
			c.lineTo(a + h * 0.82, f - h * 0.42);
			c.lineTo(a + w + h * 0.82, f - h * 0.42);
			c.lineTo(a + w + h * 0.82, f + d - h * 0.42);
			c.lineTo(a + w, f + d);
			c.lineTo(a, f + d);
			c.fill();
			c.fillStyle = '#00ffff';
			c.fillRect(a - 1, f - 1, w + 2, d + 2);
		}
	});
	const scene = new T.Scene();
	const night = site.sky === 'night';
	scene.fog = new T.FogExp2(data[6], site.sky === 'storm' ? 0.0046 : 0.0035);
	const light = new T.DirectionalLight(night ? 0xd6e7ff : 0xffecd4, night ? 1.2 : 2.2);
	light.position.set(-250, 320, 140);
	scene.add(wharf.mesh, shore, light, new T.HemisphereLight(night ? 0xb6cdff : 0xfff7ee, 0xb991a6, night ? 1.3 : 1.7));
	const panorama = horizon(site);
	const sky = new T.Mesh(
		new T.BoxGeometry(2, 2, 2),
		new T.ShaderMaterial({
			defines,
			uniforms: {
				sky: { value: panorama },
				map: { value: map },
				time: clock,
				size: { value: size },
				sea: { value: new T.Color(data[7]).convertLinearToSRGB() },
				haze: { value: new T.Color(data[6]).convertLinearToSRGB() },
			},
			side: T.BackSide,
			depthWrite: false,
			vertexShader: `
			varying vec3 ray;
			void main(){
				ray=position;
				gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
			}`,
			fragmentShader: `
			uniform sampler2D sky, map;
			uniform float time, size;
			uniform vec3 sea, haze;
			varying vec3 ray;
			float hash(vec2 p) {
				vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
				a+=dot(a,a.yzx+33.33);
				return fract((a.x+a.y)*a.z);
			}
			float noise(vec2 p){
				vec2 f=fract(p), i=floor(p);
				f=f*f*(3.-2.*f);
				return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
			}
			void main(){
				vec3 dir=normalize(ray);
				float u=.5+atan(dir.x,-dir.z)/6.2831853;
				float v=.112+.91*abs(dir.y);
				vec3 rgb=texture2D(sky,vec2(u,v)).rgb;
				if(dir.y<0.){
					float range=-cameraPosition.y/dir.y;
					vec2 p=cameraPosition.xz+dir.xz*range;
					float grain=hash(floor(p*2.5));
					float grit=noise(p*.086)+noise(p*.53)*.25;
					float wet=step(grit+grain*.14,.77);
					vec3 mud=mix(sea,haze,.28+.36*floor(grit*6.)/6.+.1*grain);
					float shadow=texture2D(map,.5+p*vec2(1,-1)/(2.*size)).r;
					#if defined(CINDER)
						float fissure=abs(grit-.57);
						float pulse=.5+.5*sin(time*2.3+noise(p*.17)*7.);
						vec3 basalt=mix(sea,vec3(.49,.21,.15),.12+.13*floor(grit*5.)+.12*grain);
						vec3 magma=mix(vec3(.96,.17,.03),vec3(1.,.85,.24),step(fissure,.025)*(.54+.4*pulse));
						rgb=mix(basalt,magma,1.-smoothstep(.034,.09,fissure));
					#elif defined(RIME)
						vec3 ice=mix(vec3(.22,.53,.66),vec3(.82,.94,1.),.18+.11*floor(grit*6.)+.1*grain);
						float crack=abs(noise(p*.09)+noise(p*.44)*.12-.51);
						rgb=mix(ice,rgb,.27*wet);
						if(crack<.017) rgb=mix(rgb,sea,.61);
						if(crack>=.017&&crack<.031) rgb=vec3(.82,1.,1.);
					#elif defined(UMBRA)
						float ridge=abs(grit-.59);
						vec3 dust=mix(sea,haze,.1+.15*floor(grit*4.)+.15*grain);
						vec3 sparks=vec3(.65,.39,1.)*(.69+.31*sin(time*1.7+grain*70.));
						rgb=mix(dust,sparks,step(ridge,.045)*step(.38,grain));
					#else
						float rip=noise(p*vec2(.49,2.5)+time*.72)+grain*.38;
						vec3 reflection=texture2D(sky,vec2(u+.014*(rip-.7),v+.08*(rip-.7))).rgb;
						#ifdef VERDANT
							mud=mix(vec3(.05,.29,.18),vec3(.64,.82,.27),.09*floor(grit*5.)+.38*grain);
							wet=step(grit+grain*.14,.57);
						#endif
						rgb=mix(mud, mix(sea,reflection,.36+.31*rip)*(.7+step(1.,rip)*.56),wet);
					#endif
					float road=abs(mod(p.x+51.,102.)-51.);
					if(road<10.){
						float tile=hash(floor(p/4.));
						vec3 concrete=mix(sea,haze,.2+.2*grain+.16*tile);
						if(min(abs(mod(p.y,4.)),abs(mod(p.x,4.)))<.08) concrete*=.68;
						#if defined(VERDANT)
							concrete=mix(vec3(.43,.45,.3),vec3(.82,.8,.61),tile*.54+.25*grain)*(.77+.23*step(.13,mod(p.y,4.)));
							wet=step(.4,noise(p*.16));
							if(abs(road-7.)<.45) concrete*=.53;
						#elif defined(UMBRA)
							if(abs(road-8.7)<.25&&mod(p.y,12.)<10.) concrete=vec3(.8,.53,1.);
						#else
							if((abs(road-8.7)<.26||road<.21&&mod(p.y,8.)<4.)&&grain>.17) concrete=vec3(.98,.64,.27);
						#endif
						rgb=mix(concrete,rgb,.14+wet*.27);
					}
					rgb*=mix(vec3(.41,.56,.72),vec3(1.),shadow);
					float border=size-max(abs(p.x),abs(p.y));
					if(abs(border)<1.1) rgb=vec3(1.,.36,.13);
					rgb=mix(rgb,haze,smoothstep(85.,640.,range));
					rgb=mix(rgb,texture2D(sky,vec2(u,.112)).rgb,smoothstep(540.,1500.,range));
				}
				gl_FragColor=vec4(rgb,1.);
			}`,
		})
	);
	sky.frustumCulled = false;
	sky.renderOrder = -1;
	scene.add(sky);
	const drift = floatingDebris(site, clock);
	if (drift) scene.add(drift);
	return {
		scene,
		clock,
		dispose() {
			wharf.dispose();
			shore.dispose();
			shore.geometry.dispose();
			shore.material.dispose();
			panorama.dispose();
			sky.geometry.dispose();
			sky.material.dispose();
			map.dispose();
			drift?.geometry.dispose();
			drift?.material.dispose();
		},
	};
};

// A small, world-anchored volume wrapped around the pilot. Ash, snow,
// blossom and electrostatic dust all use the same single point batch.
const floatingDebris = function ({ planet, seed }: Contract, time: { value: number }) {
	if (!planet || planet === 'brine') return;
	const r = rng(seed + 914);
	const tones = {
		cinder: [620, 0xff9b31, 4.5, 1.8],
		rime: [1300, 0xf9ffff, -6.2, -4],
		verdant: [470, 0xffd78e, -1.3, 2.5],
		umbra: [350, 0xe8a2ff, .7, -.33],
	} as const;
	const [amount, tint, rise, wind] = tones[planet];
	const geometry = new T.BufferGeometry();
	geometry.setAttribute('position', new T.BufferAttribute(Float32Array.from({ length: amount * 3 }, r), 3));
	const material = new T.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: { time, tint: { value: new T.Color(tint) }, flow: { value: new T.Vector2(wind, rise) } },
		vertexShader: `
			uniform float time;
			uniform vec2 flow;
			varying float brightness;
			void main() {
				vec3 p=position*vec3(96.,50.,96.);
				p.xy+=flow*time*(.7+.5*position.z);
				p.x+=sin(p.z+time*1.5)*.9;
				p.xz=mod(p.xz-cameraPosition.xz+48.,96.)-48.;
				p.y=mod(p.y,50.)-cameraPosition.y;
				float dist=length(p);
				brightness=smoothstep(.5,3.,dist)*(1.-smoothstep(25.,48.,dist))*(.7+.24*sin(time*3.+position.y*20.));
				gl_PointSize=clamp(1.5*projectionMatrix[1][1]*17./max(1.,dist),1.,3.);
				gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
			}`,
		fragmentShader: `
			uniform vec3 tint;
			varying float brightness;
			void main(){
				gl_FragColor=vec4(tint,brightness);
				#include <colorspace_fragment>
			}`,
	});
	const drift = new T.Points(geometry, material);
	drift.frustumCulled = false;
	return drift;
};

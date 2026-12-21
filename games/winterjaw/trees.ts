import * as T from 'three';
import { height, obstacles, randomStream, snow } from './terrain';
import { sightline } from './materials';

type Tree = 'pine' | 'aspen' | 'snag' | 'hide';
const tau = Math.PI * 2;
const radial = function(a: number) { return new T.Vector3(Math.cos(a), 0, Math.sin(a)); };

// Neutral textures let one branch take on green, alpine and First Pine colours.
const texture = function(draw: (pen: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 512;
	const pen = canvas.getContext('2d');
	if (!pen) throw new Error('Missing tree texture canvas');
	draw(pen);
	const map = new T.CanvasTexture(canvas);
	map.anisotropy = 4;
	return map;
};

const bark = function() {
	const map = texture(function(pen) {
		const rand = randomStream(536);
		pen.fillStyle = '#bcaea3';
		pen.fillRect(0, 0, 512, 512);
		for (let i = 0; i < 7200; i++) {
			const x = rand() * 512, y = rand() * 610 - 98;
			const size = i < 600 ? 1 : 0.15;
			pen.strokeStyle = rand() < 0.58 ? '#180e08bc' : '#fffde186';
			pen.lineWidth = 0.8 + 10 * size * rand();
			pen.beginPath();
			pen.moveTo(x, y);
			pen.lineTo(x + (rand() - 0.5) * 10 * size, y + (12 + rand() * 84) * size);
			pen.stroke();
		}
	});
	map.wrapS = map.wrapT = T.RepeatWrapping;
	return map;
};

// A cluster of aspen leaves or a tapered pine bough. Both grow along the U axis.
const branch = function(aspen: boolean) {
	return texture(function(pen) {
		const rand = randomStream(aspen ? 621 : 273);
		const gray = function(value: number) {
			const c = Math.floor(value);
			return `rgb(${c} ${c} ${c})`;
		};
		const stroke = function(x: number, y: number, dx: number, dy: number, width: number, shade: number) {
			pen.strokeStyle = gray(shade);
			pen.lineWidth = width;
			pen.beginPath();
			pen.moveTo(x, y);
			pen.lineTo(x + dx, y + dy);
			pen.stroke();
		};
		if (aspen) {
			for (let i = 0; i < 49; i++) {
				const a = rand() * tau;
				const r = 193 * Math.sqrt(rand());
				const x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r;
				const tint = 56 + 131 * rand() + x * 0.14;
				for (let j = 0; j < 21; j++) {
					const angle = rand() * tau, length = rand() * 51;
					pen.fillStyle = gray(tint * (0.63 + rand() * 0.87));
					pen.beginPath();
					pen.ellipse(x + Math.cos(angle) * length, y + Math.sin(angle) * length, 5 + rand() * 8.6, 6 + rand() * 9, angle, 0, tau);
					pen.fill();
				}
			}
			return;
		}
		stroke(0, 256, 477, 0, 6, 72);
		for (let i = 0; i < 18; i++) {
			const t = i / 18;
			const x = 45 + 417 * t;
			const length = (0.56 + rand() * 0.44) * (36 + 177 * (1 - t));
			const dx = length * (0.24 + rand() * 0.34), dy = (i % 2 ? -1 : 1) * length;
			stroke(x, 256, dx, dy, 4, 71);
			for (let j = 0; j < 11; j++) {
				const u = j / 11;
				const ox = x + dx * u, oy = 256 + dy * u;
				const sx = (j % 2 ? -1 : 1) * (13 + 14 * rand());
				const sy = Math.sign(dy) * (24 + rand() * 21) * (1.1 - 0.45 * t);
				const shade = 67 + rand() * 64 + u * 83;
				stroke(ox, oy, sx, sy, 4, shade);
				for (let k = 0; k < 19; k++) {
					const f = rand();
					const q = (k % 2 ? 1 : -1) * (0.45 + rand() * 0.89);
					stroke(ox + sx * f, oy + sy * f, 0.31 * (sx + sy * q), 0.32 * (sy - sx * q),
						1.6 + 1.5 * rand(), shade * (0.7 + 0.86 * rand()));
				}
			}
		}
	});
};

class Form {
	readonly positions: number[] = [];
	readonly uv: number[] = [];
	readonly shades: number[] = [];
	readonly normals: number[] = [];
	readonly indices: number[] = [];

	point(p: T.Vector3, u: number, v: number, shade: number) {
		this.positions.push(p.x, p.y, p.z);
		this.uv.push(u, v);
		this.shades.push(shade, shade, shade);
	}
	quad(a: number, b: number, c: number, d: number) {
		this.indices.push(a, b, c, c, d, a);
	}
	wood(points: [T.Vector3, number][], sides: number) {
		const start = this.positions.length / 3;
		const base = points[0], end = points.at(-1);
		if (!base || !end) return;
		const axis = new T.Vector3().subVectors(end[0], base[0]).normalize();
		const right = new T.Vector3(0, 0, 1).cross(axis).normalize();
		const forward = axis.clone().cross(right);
		for (const [i, [p, size]] of points.entries()) {
			for (let j = 0; j <= sides; j++) {
				const a = j * tau / sides;
				const point = p.clone().addScaledVector(right, Math.cos(a) * size).addScaledVector(forward, Math.sin(a) * size);
				this.point(point, j / sides, p.distanceTo(base[0]) * 0.33, 0.76 + 0.23 * Math.sin(a * 3 + i * 1.7));
				if (i && j) {
					const k = start + i * (sides + 1) + j;
					this.quad(k - sides - 2, k - sides - 1, k, k - 1);
				}
			}
		}
	}
	spray(start: T.Vector3, end: T.Vector3, angle: number, width: number, tilt: number, tone: number) {
		const i = this.positions.length / 3;
		const across = radial(angle + Math.PI / 2).multiplyScalar(Math.cos(tilt)).setY(Math.sin(tilt));
		for (const side of [-1, 1]) {
			const normal = radial(angle + side * 0.86).setY(0.64 + 0.39 * side * Math.sin(tilt)).normalize();
			for (const p of [start, end]) {
				this.point(p.clone().addScaledVector(across, width * side), p === start ? 0 : 1,
					side > 0 ? 1 : 0, tone * (p === start ? 0.46 : 1.37));
				this.normals.push(normal.x, normal.y, normal.z);
			}
		}
		this.quad(i, i + 1, i + 3, i + 2);
	}
	geometry() {
		const g = new T.BufferGeometry();
		g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
		g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
		g.setAttribute('color', new T.Float32BufferAttribute(this.shades, 3));
		g.setIndex(this.indices);
		if (this.normals.length) g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
		else g.computeVertexNormals();
		return g;
	}
}

// A narrow, folded strip hangs from the lowest fork on the coast.
const hangingHide = function(cloth: Form, fork: T.Vector3) {
	const rand = randomStream(633);
	const across = 12;
	for (let i = 0; i <= 15; i++) {
		const t = i / 15;
		const center = fork.clone().add(new T.Vector3(0.08 * Math.sin(t * 8) - 0.22 * t, -2.76 * t, 0.39 * t * t));
		const side = radial(0.38 + t * 0.76);
		const width = 0.18 + 0.33 * Math.sin(Math.PI * t ** 0.7);
		for (let j = 0; j <= across; j++) {
			const u = j / across;
			const p = center.clone().addScaledVector(side, (u * 2 - 1) * width * (0.88 + 0.23 * rand()));
			p.z += Math.sin(21 * u + Math.sin(6 * t)) * width * 0.26;
			p.y -= i === 15 ? rand() * 0.42 : 0.043 * rand();
			const k = cloth.positions.length / 3;
			cloth.point(p, u * 0.53, t, 0.67 + 0.23 * rand());
			if (i && j) cloth.quad(k - across - 2, k - across - 1, k, k - 1);
		}
	}
};

// Both detail levels share the same whorls and forks to keep the crown stable.
const model = function(kind: Tree, detail: boolean) {
	const rand = randomStream(kind === 'pine' ? 486 : 779);
	const twig = randomStream(655);
	const stem = new Form(), leaves = new Form();
	const pine = kind === 'pine', bare = kind === 'snag' || kind === 'hide';
	const axis = function(y: number) {
		const bend = Math.max(0, y - 3.5), fork = Math.max(0, y - 5);
		const lean = bare ? 1 : pine ? 0.11 : 0.32;
		return new T.Vector3((y * 0.17 - bend * 0.54 + fork * 0.62) * lean, y, (bend * 0.27 - fork * 0.45) * lean);
	};
	const girth = kind === 'hide' ? 2 : 1;
	const trunk: [T.Vector3, number][] = [
		[axis(-0.55), 0.44 * girth], [axis(0.22), 0.31 * girth], [axis(1.6), 0.246 * girth], [axis(3.5), 0.202],
		[axis(5), 0.171], [axis(7), 0.109], [axis(bare ? 8.6 : 9.95), 0.019],
	];
	stem.wood(detail ? trunk : trunk.filter((_, i) => i !== 1 && i !== 5), detail ? 9 : 4);
	if (detail) {
		for (let i = 0; i < 6; i++) {
			const dir = radial(i * 2.4);
			stem.wood([[axis(0.96), 0.15], [dir.clone().multiplyScalar(0.32).setY(0.11), 0.175],
				[dir.multiplyScalar(0.92).setY(-0.16), 0.032]], 4);
		}
	}
	if (pine) {
		for (let i = 0; i < 58; i++) {
			const t = i / 58;
			const angle = i * 2.4 + rand() * 0.88;
			const reach = (0.77 + 0.48 * rand()) * (2.39 * (1 - t) ** 0.93 + 0.23);
			const y = 3.24 + t * 6.71 + (rand() - 0.5) * (1 - t) * 1.04;
			const root = axis(y);
			const end = root.clone().addScaledVector(radial(angle), reach);
			end.y += reach * (-0.59 + t * 0.32 + rand() * 0.45);
			const tilt = (i % 2 ? 1 : -1) * (0.42 + 0.68 * rand());
			const shade = (0.62 + rand() * 0.85) * (0.87 + t * 0.37);
			leaves.spray(root, end, angle, reach * (detail ? 0.45 : 0.55), tilt, shade);
			if (detail) {
				const offset = root.clone().lerp(end, 0.44);
				const spray = end.clone().addScaledVector(radial(angle + 1.17), reach * 0.28);
				spray.y -= 0.14 * reach;
				leaves.spray(offset, spray, angle, reach * 0.44, -tilt, shade * 0.97);
			}
		}
	} else {
		for (let i = 0; i < (bare ? 7 : 14); i++) {
			const t = i / 14;
			const a = i * 2.4 + 0.4 * rand();
			const dir = radial(a);
			const start = axis(3.4 + t * (bare ? 7 : 4.9));
			const fork = start.clone().addScaledVector(dir, 0.69 + rand()).setY(start.y + 0.42 + rand());
			const end = fork.clone().addScaledVector(radial(a + 0.83), 0.75 - t * 0.39).setY(fork.y + 0.38 + rand());
			if (detail || bare) stem.wood([[start, 0.102], [fork, 0.056], [end, 0.011]], detail ? 5 : 3);
			else stem.wood([[start, 0.089], [end, 0.015]], 3);
			if (kind === 'hide' && i === 0) hangingHide(leaves, fork);
			if (detail || bare) {
				const tip = fork.clone().addScaledVector(radial(a - 0.71), 0.64).setY(fork.y + 0.85);
				if (bare && detail) {
					const spur = tip.clone().addScaledVector(radial(a + 1.1), 0.26).setY(tip.y + twig() * 0.52);
					const thorn = end.clone().addScaledVector(radial(a - 0.07), 0.32).setY(end.y + twig() * 0.63);
					stem.wood([[fork, 0.058], [tip, 0.029], [spur, 0.003]], 3);
					stem.wood([[end, 0.023], [thorn, 0.005]], 3);
				} else stem.wood([[fork, 0.047], [tip, 0.008]], 3);
			}
			if (bare) continue;
			for (let j = 0; j < 6; j++) {
				const angle = a + 2.4 * j;
				const radius = 0.85 + rand() * 0.6;
				const pole = radial(angle).multiplyScalar(radius);
				const center = end.clone().addScaledVector(pole, 0.6);
				const top = center.clone().addScaledVector(pole, -0.48).setY(center.y + radius);
				const bottom = center.clone().addScaledVector(pole, 0.48).setY(center.y - radius);
				const shade = 0.77 + 0.79 * rand();
				if (detail || j < 4) leaves.spray(bottom, top, angle, radius * 1.06, 0.38 * Math.sin(angle), shade);
			}
		}
	}
	return { stem, leaves };
};

const material = function(map: T.Texture, focus: T.Vector3, time: T.Uniform<number>, crown: boolean, seed = false) {
	const m = new T.MeshLambertMaterial({
		map, side: T.DoubleSide, vertexColors: true, alphaTest: crown ? 0.34 : 0,
	});
	m.onBeforeCompile = function(s) {
		s.uniforms['focus'] = new T.Uniform(focus);
		s.uniforms['clock'] = time;
		s.vertexShader = 'varying vec3 world; uniform float clock;\n' +
			s.vertexShader.replace('#include <begin_vertex>', `
				#include <begin_vertex>
				world = (instanceMatrix * vec4(transformed, 1.)).xyz;
				${crown ? 'transformed.x += uv.x * .027 * sin(clock * 1.67 + world.y + world.z * .48);' : ''}
			`);
		s.fragmentShader = 'varying vec3 world; uniform vec3 focus;\n' +
			s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + sightline);
		if (seed) {
			// The seed is sewn into the folded fur, visible from either shore.
			s.fragmentShader = 'uniform float clock;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
				float d = length((vMapUv - vec2(.255, .62)) * vec2(1.9, 2.76));
				float light = 1. + .23 * sin(clock * 3.);
				outgoingLight += vec3(.04, 1.4, 2.) * light * (2. * (1. - smoothstep(.06, .09, d)) + exp(-d * 10.));
				#include <opaque_fragment>
			`);
		}
		if (crown) {
			// Preserve the fine tips in mipmaps, then light both sides as one volume.
			s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
				vec4 sampleColor = texture2D(map, vMapUv, -.86);
				sampleColor.rgb /= max(.38, sampleColor.a);
				diffuseColor *= sampleColor;
			`).replace('#include <normal_fragment_begin>', `
				#include <normal_fragment_begin>
				normal *= faceDirection;
			`).replace('#include <opaque_fragment>', `
				#if NUM_DIR_LIGHTS > 0
					float sun = max(0., -dot(normalize(vViewPosition), directionalLights[0].direction));
					float edge = smoothstep(.41, .91, vMapUv.x) + .5 * smoothstep(.18, .43, abs(vMapUv.y - .5));
					float transmission = pow(sun, 4.) * (.028 + .17 * edge);
					outgoingLight += diffuseColor.rgb * directionalLights[0].color * transmission;
				#endif
				#include <opaque_fragment>
			`);
		}
	};
	m.customProgramCacheKey = function() { return seed ? 'winterjaw-seed' : crown ? 'winterjaw-crown' : 'winterjaw-bark'; };
	return m;
};

const placements = function(kind: Tree) {
	const rand = randomStream(320);
	const tint = function(size: number, x: number, z: number) {
		if (kind === 'aspen') return new T.Color(0xe28a21).lerp(new T.Color(0xffc52d), rand());
		if (kind === 'hide') return new T.Color(0xf74725).multiplyScalar(1.23);
		if (size > 20) return new T.Color(0x9a3e19); // The First Pine
		return new T.Color(0x274234).lerp(new T.Color(0x576336), rand() * 0.73)
			.lerp(new T.Color(0xc0d5e2), snow(x, z));
	};
	return obstacles.filter(o => o.kind === kind).map(function({ x, z, size, radius }) {
		const matrix = new T.Matrix4().makeRotationY(kind === 'hide' ? 0 : rand() * tau);
		const scale = size / 10;
		matrix.scale(new T.Vector3(0.86 + rand() * 0.31, 1, 0.91 + rand() * 0.24).multiplyScalar(scale));
		matrix.setPosition(x, height(x, z), z);
		const wood = new T.Color(kind === 'aspen' ? 0xf5ecd7 : kind === 'pine' ? 0x786353 : 0xaba091);
		// Match the pine's collision radius independently of its crown spread.
		const girth = radius / (scale * 0.265);
		const stem = kind === 'pine' ? matrix.clone().scale(new T.Vector3(girth, 1, girth)) : matrix;
		const crown = tint(size, x, z);
		return { matrix, stem, wood, crown, x, z };
	});
};

export const forest = function() {
	const root = new T.Group();
	const focus = new T.Vector3();
	const clock = new T.Uniform(0);
	const wood = bark();
	const trunk = material(wood, focus, clock, false);
	const fur = material(wood, focus, clock, false, true);
	const needles = material(branch(false), focus, clock, true);
	const autumn = material(branch(true), focus, clock, true);
	const batches: T.InstancedMesh[] = [];
	const batch = function(source: Form, shade: T.Material, size: number, cast: boolean) {
		const mesh = new T.InstancedMesh(source.geometry(), shade, size);
		mesh.castShadow = cast;
		mesh.receiveShadow = cast;
		batches.push(mesh);
		root.add(mesh);
		return mesh;
	};
	const species = function(kind: Tree) {
		const trees = placements(kind);
		const foliage = kind === 'pine' ? needles : kind === 'hide' ? fur : autumn;
		const layer = function(detail: boolean) {
			const { stem, leaves } = model(kind, detail);
			const wood = batch(stem, trunk, trees.length, detail);
			const crown = kind === 'snag' ? undefined : batch(leaves, foliage, trees.length, detail);
			return { wood, crown };
		};
		const near = layer(true), far = layer(false);
		const layers = [near, far];
		return function(x: number, z: number, quality: boolean) {
			for (const { wood, crown } of layers) {
				wood.count = 0;
				if (crown) crown.count = 0;
			}
			for (const tree of trees) {
				const distance = Math.hypot(tree.x - x, tree.z - z);
				if (distance > (quality ? 148 : 108)) continue;
				const { wood, crown } = distance < (quality ? 43 : 21) ? near : far;
				wood.setMatrixAt(wood.count, tree.stem);
				wood.setColorAt(wood.count++, tree.wood);
				if (crown) {
					crown.setMatrixAt(crown.count, tree.matrix);
					crown.setColorAt(crown.count++, tree.crown);
				}
			}
		};
	};
	const groups = [species('pine'), species('aspen'), species('snag'), species('hide')];
	let lastX = Infinity, lastZ = Infinity, high = true;
	const update = function(x: number, z: number, time: number, quality: boolean) {
		clock.value = time;
		focus.set(x, height(x, z) + 0.8, z);
		// Refresh the instance buffers on travel or quality changes only.
		if (high === quality && Math.hypot(x - lastX, z - lastZ) < 3) return;
		lastX = x;
		lastZ = z;
		high = quality;
		for (const place of groups) place(x, z, quality);
		for (const mesh of batches) {
			mesh.visible = mesh.count > 0;
			if (!mesh.visible) continue;
			mesh.instanceMatrix.needsUpdate = true;
			if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
			mesh.computeBoundingSphere();
		}
	};
	const dispose = function() {
		for (const mesh of batches) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
		fur.dispose();
		for (const mat of [trunk, needles, autumn]) {
			mat.map?.dispose();
			mat.dispose();
		}
		root.clear();
	};
	return { root, update, dispose };
};

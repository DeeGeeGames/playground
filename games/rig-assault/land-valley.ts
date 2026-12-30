import * as T from 'three';
import { uploadInstances } from './instances';
import type { Terrain } from './terrain';
import { palettes } from './land-biomes';

type Tree = { x: number; z: number; h: number };

const canvas2d = function (width: number, height: number) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Cannot generate valley textures.');
	return ctx;
};

const textureOf = function (ctx: CanvasRenderingContext2D) {
	const texture = new T.CanvasTexture(ctx.canvas);
	texture.colorSpace = T.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
};

// One set of road segments drives the paint and foliage clearances.
export const routes = function ({ map }: Terrain) {
	const segments = map.roads.flatMap(({ width, points }) => points.slice(1).flatMap(function (end, i) {
		const start = points[i];
		if (!start) return [];
		const dx = end.x - start.x, dz = end.z - start.z;
		const length = Math.hypot(dx, dz);
		return [{ x: (start.x + end.x) / 2, z: (start.z + end.z) / 2, length,
			cos: dx / length, sin: dz / length, width }];
	}));
	const clear = function (x: number, z: number, gap: number) {
		for (const segment of segments) {
			const dx = x - segment.x, dz = z - segment.z;
			if (Math.abs(dz * segment.cos - dx * segment.sin) < segment.width / 2 + gap
				&& Math.abs(dx * segment.cos + dz * segment.sin) < segment.length / 2 + gap) return false;
		}
		return !map.fronts.some(s => (x - s.x) ** 2 + (z - s.z) ** 2 < (32 + gap) ** 2);
	};
	return { segments, clear };
};
type Roads = ReturnType<typeof routes>;

export const groves = function (random: () => number, { map, extent, ground }: Terrain, roads: Roads) {
	const trees: Tree[] = [];
	const { biome, boundary } = map;
	const clusters = { pass: 280, woodland: 730, alpine: 310, mesa: 0, caldera: 0 }[biome];
	for (let i = 0; i < clusters; i++) {
		const cx = (random() * 2 - 1) * extent, cz = (random() * 2 - 1) * extent;
		const edge = Math.max(Math.abs(cx), Math.abs(cz)) > boundary * .82;
		const count = edge ? 53 : biome === 'woodland' ? 26 : 16;
		for (let j = 0; j < count; j++) {
			const a = random() * 6.28, r = (biome === 'woodland' ? 94 : 65) * random();
			const x = cx + r * Math.sin(a), z = cz + r * Math.cos(a);
			if (Math.max(Math.abs(x), Math.abs(z)) > extent - 4) continue;
			if (biome === 'alpine' && ground(x, z) > 64) continue;
			if (!roads.clear(x, z, edge ? 15 : 39)) continue;
			if (map.obstacles.some(o => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + 6) ** 2)) continue;
			trees.push({ x, z, h: (edge ? 26 : 15) * (.37 + random() * .86) });
		}
	}
	return trees;
};

// Overlapping boughs with broken edges survive both close vehicle views
// and distant silhouettes without a mesh per branch.
export const forest = function (trees: readonly Tree[], random: () => number, { map, ground }: Terrain) {
	if (!trees.length) return;
	const autumn = map.biome === 'woodland', frost = map.biome === 'alpine';
	const ctx = canvas2d(256, 512);
	ctx.fillStyle = '#40291b';
	ctx.beginPath();
	ctx.moveTo(121, 512); ctx.lineTo(128, 0); ctx.lineTo(135, 512); ctx.fill();
	for (let i = 0; i < 195; i++) {
		const y = 452 - i * 2.3;
		const spread = autumn ? 120 * Math.sqrt(Math.max(0, 1 - ((y - 196) / 184) ** 2)) : 6 + y * .242;
		if (spread < 1) continue;
		const dx = (i % 2 ? 1 : -1) * (.2 + random() * .8) * spread;
		const dy = (7 + y * .088) * (.2 + random());
		ctx.lineWidth = 2 + random() * 2;
		ctx.strokeStyle = '#252d20';
		ctx.beginPath(); ctx.moveTo(128, y); ctx.lineTo(128 + dx, y + dy); ctx.stroke();
		const light = (i % 2 ? .82 : 1) * (1 - y * .00092);
		for (let j = 0; j < 68; j++) {
			const t = random(), x = 128 + t * dx, z = y + t * dy;
			const length = 3 + (1.2 - t) * (6 + random() * 16);
			const value = light * (17 + random() * 39);
			ctx.fillStyle = autumn ? `hsl(38 83% ${value * 1.55}%)`
				: frost && j > 23 ? `hsl(205 42% ${value + 44}%)` : `hsl(84 30% ${value}%)`;
			ctx.beginPath(); ctx.moveTo(x - 3, z + 3);
			ctx.lineTo(x + 3, z + 3); ctx.lineTo(x + dx * .09, z - length * (random() * 1.8 - .42));
			ctx.fill();
		}
	}
	const material = new T.MeshLambertMaterial({ map: textureOf(ctx), side: T.DoubleSide, alphaTest: .38 });
	const mesh = new T.InstancedMesh(new T.PlaneGeometry(autumn ? .78 : .48, 1).translate(0, .5, 0), material, trees.length * 2);
	const matrix = new T.Matrix4(), tint = new T.Color();
	let index = 0;
	for (const { x, z, h } of trees) {
		const bearing = random() * Math.PI, y = ground(x, z) - .28;
		if (autumn) tint.setRGB(.66 + random() * .34, .1 + random() ** 2 * .9, .68);
		else tint.setRGB(.47 + random() * .45, .62 + random() * .29, .68 + random() * .29);
		for (let side = 0; side < 2; side++) {
			matrix.makeRotationY(bearing + Math.PI / 2 * side);
			matrix.scale(new T.Vector3(h, h, h));
			matrix.setPosition(x, y, z);
			mesh.setMatrixAt(index, matrix);
			mesh.setColorAt(index++, tint);
		}
	}
	return mesh;
};

const roadMap = function (trees: readonly Tree[], random: () => number, { map, extent }: Terrain, roads: Roads) {
	const { biome, boundary } = map;
	const ctx = canvas2d(2048, 2048);
	ctx.translate(1024, 1024);
	ctx.scale(1024 / extent, 1024 / extent);
	const road = function (x: number, z: number, angle: number, length: number, width: number) {
		ctx.save();
		ctx.translate(x, z); ctx.rotate(angle);
		for (const [pad, colour] of [[9, '#906f4d5c'], [4, '#988161b5'], [1, '#aaa08a'], [0, '#686963']] as const) {
			ctx.fillStyle = colour;
			ctx.fillRect(-length / 2, -width / 2 - pad, length, width + pad * 2);
		}
		for (const side of [-1, 1]) {
			ctx.fillStyle = '#c2b89e';
			ctx.fillRect(-length / 2, side * (width / 2 - 1.1) - .19, length, .38);
			ctx.fillStyle = '#151a1d36';
			ctx.fillRect(-length / 2, side * width * .21 - .9, length, 1.8);
			ctx.fillStyle = '#6259476c';
			for (let i = -length / 2; i < length / 2; i += 1.4) {
				ctx.fillRect(i, side * (width * .5 + random() * 10), 1 + random() * 6, .6 + random() * 2);
			}
		}
		for (let i = -length / 2; i < length / 2; i += 14) {
			ctx.fillStyle = '#dbc78a'; ctx.fillRect(i, -.27, 6, .54);
			ctx.fillStyle = '#282f3273'; ctx.fillRect(i + 10, -width / 2, .27, width);
		}
		ctx.restore();
	};
	for (const { x, z, cos, sin, length, width } of roads.segments) {
		road(x, z, Math.atan2(sin, cos), length + 5, width);
	}
	for (const { x, z } of map.fronts) {
		ctx.fillStyle = '#736f64';
		ctx.beginPath(); ctx.arc(x, z, 32, 0, Math.PI * 2); ctx.fill();
		ctx.strokeStyle = '#f9bf46'; ctx.lineWidth = 1.65;
		ctx.setLineDash([8, 2]);
		ctx.beginPath(); ctx.arc(x, z, 65, 0, Math.PI * 2); ctx.stroke();
		ctx.setLineDash([]);
		for (let i = -20; i <= 20; i += 5) {
			ctx.fillStyle = '#332d286e';
			ctx.fillRect(x + i, z - 22, .38, 44);
			ctx.fillRect(x - 22, z + i, 44, .38);
		}
	}
	// Scars from earlier artillery, including radial ejecta and blackened cores.
	for (let i = 0; i < 169; i++) {
		const x = (random() - .5) * boundary * 1.65, z = (random() - .5) * boundary * 1.37, r = 3 + random() ** 2 * 14;
		const burn = ctx.createRadialGradient(x, z, 0, x, z, r);
		burn.addColorStop(0, '#100f0de8'); burn.addColorStop(.38, '#2d201997');
		burn.addColorStop(.55, '#bda5826e'); burn.addColorStop(1, '#362c1b00');
		ctx.fillStyle = burn;
		ctx.fillRect(x - r, z - r, 2 * r, 2 * r);
		ctx.fillStyle = '#241d18a8';
		for (let j = 0; j < 57; j++) {
			const a = random() * 6.28, d = r * (.2 + 1.2 * random() ** 2);
			ctx.fillRect(x + Math.cos(a) * d, z + Math.sin(a) * d, random() * 1.83, random() * 1.2);
		}
	}
	for (const { x, z, r } of map.obstacles) {
		const shade = ctx.createRadialGradient(x, z, r * .8, x, z, r * 1.46);
		shade.addColorStop(0, '#130f0bf5'); shade.addColorStop(1, '#302a1800');
		ctx.fillStyle = shade;
		ctx.fillRect(x - r * 1.5, z - r * 1.5, r * 3, r * 3);
	}
	ctx.fillStyle = '#0b1e2078';
	for (const { x, z, h } of trees) {
		ctx.beginPath();
		ctx.ellipse(x + h * .58, z + h * .65, h * 1.08, h * .19, .81, 0, Math.PI * 2);
		ctx.fill();
	}
	// A canopy footprint remains visible beneath the upright foliage
	// when viewed straight down from the command table.
	const canopy = biome === 'woodland' ? ['#451e12eb', '#923918df', '#d87b28db']
		: biome === 'alpine' ? ['#142734eb', '#385164df', '#c4dbe5db'] : ['#17231beb', '#203622dd', '#495734db'];
	for (const [i, shade] of canopy.entries()) {
		ctx.fillStyle = shade;
		for (const { x, z, h } of trees) {
			ctx.beginPath();
			ctx.arc(x - h * .022 * i, z - h * .022 * i, h * (.197 - i * .06), 0, Math.PI * 2);
			ctx.fill();
		}
	}
	ctx.strokeStyle = '#e88e27'; ctx.setLineDash([9, 4]); ctx.lineWidth = 1.2;
	ctx.strokeRect(1 - boundary, 1 - boundary, 2 * boundary - 2, 2 * boundary - 2);
	return textureOf(ctx);
};

export const valley = function (trees: readonly Tree[], random: () => number, noise: T.Texture, terrain: Terrain, roads: Roads) {
	const { extent, segments, ground, map } = terrain;
	const palette = palettes[map.biome];
	const geometry = new T.PlaneGeometry(extent * 2, extent * 2, segments, segments).rotateX(-Math.PI / 2);
	const attr = geometry.getAttribute('position');
	for (let i = 0; i < attr.count; i++) attr.setY(i, ground(attr.getX(i), attr.getZ(i)));
	geometry.computeVertexNormals();
	const material = new T.MeshLambertMaterial({ map: roadMap(trees, random, terrain, roads) });
	material.defines = { [map.biome.toUpperCase()]: 1 };
	material.onBeforeCompile = function (shader) {
		shader.uniforms['noiseMap'] = { value: noise };
		shader.uniforms['low'] = { value: new T.Color(palette.low) };
		shader.uniforms['high'] = { value: new T.Color(palette.high) };
		shader.uniforms['stone'] = { value: new T.Color(palette.stone) };
		shader.uniforms['extent'] = { value: extent };
		shader.vertexShader = 'varying vec2 reliefData;\n' + shader.vertexShader.replace('#include <begin_vertex>',
			'#include <begin_vertex>\nreliefData = vec2(position.y,normal.y);');
		shader.fragmentShader = 'uniform sampler2D noiseMap; uniform vec3 low, high, stone; uniform float extent; varying vec2 reliefData;\n' + shader.fragmentShader
			.replace('#include <map_fragment>', `
				vec4 road = texture2D(map,vMapUv);
				vec2 uv = vMapUv * (extent/704.);
				vec3 macro = texture2D(noiseMap,uv*4.17).rgb;
				vec3 grass = texture2D(noiseMap,uv*22.7).rgb;
				vec3 soil = texture2D(noiseMap,uv*88.7).rgb;
				vec3 dust = texture2D(noiseMap,uv*355.).rgb;
				float shoulder = smoothstep(.1,.9,road.a);
				road.a = clamp(shoulder + shoulder*(1.-shoulder)*(soil.r + grass.g - 1.)*2.4, .0, 1.);
				float edge = (1.-2.*max(abs(vMapUv.x-.5),abs(vMapUv.y-.5))) * extent;
				road.a *= smoothstep(18.,100.,edge);
				float meadow = smoothstep(.32,.72,macro.r*.69 + grass.r*.22 + soil.r*.23);
				float y = reliefData.x;
				float rock = smoothstep(.028,.094,1.-reliefData.y + .022*grass.r);
				#ifdef ALPINE
					meadow = smoothstep(-2.,48., y + 53.*(meadow-.31));
				#elif defined(MESA)
					meadow = max(meadow*.78,1.-smoothstep(-21.,6.,y + grass.r*9.));
				#elif defined(WOODLAND)
					meadow = mix(meadow,smoothstep(-47.,54.,y),.36);
				#endif
				vec3 cover = mix(low,high,meadow);
				cover = mix(cover,stone,max(rock,smoothstep(.55,.81,grass.r*.62+macro.g*.4)));
				float grit = max(.15,-.021 + .56 * soil.r + .52 * soil.g + .64 * dust.g + .32*dust.b);
				diffuseColor.rgb = mix(cover,road.rgb,road.a) * grit * (.51 + .62 * grass.g + .34 * grass.r);
				#ifdef CALDERA
					float vent = abs(macro.r + grass.r*.073 + soil.g*.012 - .555);
					float heat = (1.-smoothstep(0.,55.,y))*(1.-road.a);
					float ember = 1.-smoothstep(.003,.019,vent);
					float glow = 1.-smoothstep(.0,.062,vent);
					totalEmissiveRadiance += vec3(1.,.122,.012)*heat*(ember + .32*glow);
				#endif
				#ifndef PASS
					// Topographic ink fades out on the way into the cockpit.
					float contour = abs(fract(y/12.+.5)-.5);
					float line = 1.-smoothstep(.0,max(.015,fwidth(y/12.)),contour);
					diffuseColor.rgb *= 1.-.49*line*smoothstep(270.,750.,cameraPosition.y);
				#endif
				diffuseColor.rgb *= .38 + .62*smoothstep(.0,108.,edge);
			`).replace('#include <normal_fragment_maps>', `
				float relief = soil.g*.75 + dust.g*.66;
				vec3 bump = dFdx(relief)*normalize(dFdx(vViewPosition)) + dFdy(relief)*normalize(dFdy(vViewPosition));
				normal = normalize(normal + bump * .84 * (1.-smoothstep(8.,73.,vViewPosition.z)));
			`);
	};
	const mesh = new T.Mesh(geometry, material);
	mesh.receiveShadow = true;
	return mesh;
};

// Stream just the tussocks near the camera. Reassigning clumps beyond
// the fade distance keeps the field anchored to terrain while moving.
export const verge = function (random: () => number, clock: { value: number }, { ground, map }: Terrain, roads: Roads) {
	if (map.biome === 'caldera' || map.biome === 'alpine') return;
	const arid = map.biome === 'mesa';
	const ctx = canvas2d(128, 64);
	for (let i = 0; i < 136; i++) {
		const x = random() * 96 + 16, lean = random() * 16 - 8 + (x - 64) * .19;
		const h = (random() * .82 + .18) * (63 - Math.abs(x - 64) * .66);
		ctx.fillStyle = `hsl(${arid ? 34 : 53} 34% ${19 + random() * 45}%)`;
		ctx.beginPath(); ctx.moveTo(x - 1.48, 64);
		ctx.lineTo(x + 1.5, 64); ctx.lineTo(x + lean, 64 - h); ctx.fill();
	}
	const material = new T.MeshLambertMaterial({ map: textureOf(ctx), side: T.DoubleSide, alphaTest: .43 });
	material.onBeforeCompile = function (shader) {
		shader.uniforms['clock'] = clock;
		shader.vertexShader = 'uniform float clock;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
			#include <begin_vertex>
			vec3 foot = instanceMatrix[3].xyz;
			float fade = 1.-smoothstep(43.,66.,distance(cameraPosition,foot));
			transformed.x += transformed.y*.09*sin(foot.x*.87+foot.z*.37+clock*2.2);
			transformed *= fade;
		`);
	};
	const clumps = Array.from({ length: arid ? 810 : 4700 }, () => ({
		x: random() * 148, z: random() * 148, angle: random() * Math.PI,
		h: random() ** 2 * .71 + .16, green: random(),
	}));
	const geo = new T.PlaneGeometry(2.52, 1).translate(0, .5, 0);
	const mesh = new T.InstancedMesh(geo, material, clumps.length * 2);
	mesh.frustumCulled = false;
	mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
	const matrix = new T.Matrix4(), tint = new T.Color(), size = new T.Vector3();
	let lastX = Infinity, lastZ = Infinity;
	const update = function (eye: T.Vector3) {
		mesh.visible = eye.y - ground(eye.x, eye.z) < 67;
		if (!mesh.visible || Math.max(Math.abs(lastX - eye.x), Math.abs(lastZ - eye.z)) < 7) return;
		lastX = eye.x; lastZ = eye.z;
		let index = 0;
		for (const clump of clumps) {
			const x = clump.x + 148 * Math.round((eye.x - clump.x) / 148);
			const z = clump.z + 148 * Math.round((eye.z - clump.z) / 148);
			if (!roads.clear(x, z, 2)) continue;
			const y = ground(x, z) - .045;
			tint.setRGB(.56 + clump.green * .46, .8 + clump.green * .16, .58);
			size.setScalar(clump.h);
			for (let side = 0; side < 2; side++) {
				matrix.makeRotationY(clump.angle + Math.PI / 2 * side).scale(size).setPosition(x, y, z);
				mesh.setMatrixAt(index, matrix);
				mesh.setColorAt(index++, tint);
			}
		}
		mesh.count = index;
		uploadInstances(mesh.instanceMatrix, index);
		uploadInstances(mesh.instanceColor, index);
	};
	return { mesh, update };
};

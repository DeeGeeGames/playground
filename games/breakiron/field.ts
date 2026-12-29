import * as T from 'three';
import { armorMaterial } from './armor';
import type { Battle } from './battle';
import { Plating, brass, carbon, edge, iron, sides, steel } from './plating';

const mineBody = function () {
	const part = new Plating();
	part.drum(0, .21, 0, 1.03, .42, carbon, 'y', .84);
	part.drum(0, .39, 0, .86, .16, brass, 'y', .76);
	part.drum(0, .52, 0, .78, .21, iron, 'y', .62);
	part.drum(0, .65, 0, .47, .12, steel, 'y');
	part.drum(0, .74, 0, .37, .13, carbon, 'y');
	for (const s of sides) {
		part.plate(s * .71, .38, 0, .42, .51, .51, steel, 0, s * .32);
		part.plate(0, .37, s * .71, .54, .39, .46, iron, -s * .32);
		for (const t of sides) part.drum(s * .38, .63, t * .38, .063, .095, edge, 'y');
	}
	return part;
};

const powerCell = function () {
	const part = new Plating();
	part.drum(0, .3, 0, 1.4, .57, carbon, 'y', 1.13);
	part.drum(0, .53, 0, 1.14, .14, brass, 'y');
	part.drum(0, 1.32, 0, .7, 1.6, iron, 'y');
	for (const y of [1.16, 1.52]) part.drum(0, y, 0, .87, .068, carbon, 'y');
	for (const y of [.81, 1.96]) {
		part.drum(0, y, 0, 1.09, .28, 0x48604a, 'y');
		part.drum(0, y - .16, 0, 1.04, .08, steel, 'y');
	}
	for (const s of sides) {
		part.hose([[.76*s, .79, -.71], [1.21*s, .83, -.56], [1.31*s, 1.62, .08], [.77*s, 2, .46]], .11, carbon);
		for (const t of sides) {
			part.drum(.64*s, 1.39, .64*t, .16, 1.76, steel, 'y');
			part.drum(.64*s, 2.27, .64*t, .18, .17, brass, 'y');
			part.plate(.82*s, .22, .82*t, .61, .41, .6, iron);
		}
	}
	part.drum(0, 2.22, 0, .87, .32, steel, 'y', .51);
	part.drum(0, 2.45, 0, .41, .18, carbon, 'y');
	return part;
};

// The same pool of ground decals carries the perimeter paint, mine trip lines
// and cooling slag. Coordinates are in metres out to the interaction radius.
const groundMaterial = function (time: T.IUniform<number>) {
	return new T.ShaderMaterial({
		depthWrite: false, transparent: true, uniforms: { time },
		vertexShader: `
			varying vec2 local;
			varying vec2 world;
			varying vec3 field;
			void main() {
				vec4 p = instanceMatrix * vec4(position,1.);
				local = position.xz;
				world = p.xz;
				field = instanceColor;
				gl_Position = projectionMatrix * modelViewMatrix * p;
			}`,
		fragmentShader: `
			uniform float time;
			varying vec2 local;
			varying vec2 world;
			varying vec3 field;
			float hash(vec2 p) {
				vec3 h = fract(p.xyx * vec3(.1031,.11369,.13787));
				h += dot(h,h.yzx + 19.19);
				return fract((h.x+h.y)*h.z);
			}
			float noise(vec2 p) {
				vec2 g = floor(p), f = fract(p);
				f = f*f*(3.-2.*f);
				return mix(mix(hash(g),hash(g+vec2(1.,0.)),f.x),
					mix(hash(g+vec2(0.,1.)),hash(g+vec2(1.)),f.x),f.y);
			}
			void main() {
				float r = length(local);
				float sector = atan(local.y,local.x) * 1.90986;
				float coarse = noise(world*1.32);
				float grit = noise(world*8.3);
				float wear = .23+.39*coarse+.35*grit;
				float aa = min(.025,.5*fwidth(r));
				float line = 1.-smoothstep(.009,.016+aa,abs(r-.984));
				float dash = step(.42,fract(sector*2.));
				vec3 rgb;
				float alpha;
				if (field.x < .5) {
					// Uplink. Blue paint, chipped concrete slots, inner chevrons.
					float stripe = step(.5,fract(sector*5.+r*7.));
					float apron = smoothstep(.84,.85,r)*(1.-smoothstep(.925,.93,r));
					float paint = line+apron*(.24+.7*stripe);
					rgb = mix(vec3(.018,.068,.11),vec3(.076,.52,.81),paint);
					alpha = (.09+.19*r*r+paint*.83)*wear;
				} else if (field.x < 1.5) {
					// Salvage. Soft ground spill and four broken pickup brackets.
					float ticks = step(.76,fract(sector/3.+.12));
					rgb = mix(vec3(.008,.015,.013),vec3(.065,.54,.23),smoothstep(.245,.83,r));
					alpha = .78*(1.-smoothstep(.2,.48,r))+line*ticks*wear;
				} else {
					bool danger = field.y > .5;
					vec3 warning = danger ? vec3(.9,.058,.012) : vec3(.87,.52,.113);
					float strength = (danger ? .92 : .73)*wear;
					float tick = step(.93,fract(sector))*smoothstep(.873,.88,r)*(1.-smoothstep(.92,.94,r));
					rgb = warning;
					alpha = (line*dash+tick)*strength;
					if (field.x < 2.5) {
						float shadow = 1.-smoothstep(.12,.23,r);
						rgb = mix(rgb,vec3(.006),smoothstep(.08,.43,shadow));
						alpha += shadow*.72;
					} else {
						// Drifting heat under a broken, stationary skin of dark oxide.
						float flow = noise(world*.61+time*vec2(.13,-.072));
						float grain = noise(world*19.4);
						float stone = noise(world*3.55+grit*.26);
						float crust = noise(world*1.25+coarse*.41+grit*.13);
						float vein = abs(crust-.37-.24*flow);
						float molten = 1.-smoothstep(.014,.057+.075*flow,vein);
						float splits = 1.-smoothstep(.006,.081,abs(stone-.5));
						float pool = 1.-smoothstep(.73,.93,r+.26*(coarse-.48)+.11*(grit-.5));
						float hot = (molten*.81+splits*.22+flow*.38)*(.72+grit*.45);
						hot *= .52+.48*smoothstep(0.,1.7,field.z);
						vec3 crustColor = vec3(.037,.026,.021)*(.12+stone*1.19+grain*.9);
						vec3 slag = crustColor+vec3(1.48*pow(hot,2.35),.31*pow(hot,4.),.044*pow(hot,7.));
						rgb = mix(slag,warning,alpha);
						alpha = max(pool,alpha);
					}
				}
				gl_FragColor = vec4(rgb,alpha);
				#include <colorspace_fragment>
			}`,
	});
};

const haloMaterial = function () {
	return new T.ShaderMaterial({
		transparent: true, depthWrite: false, blending: T.AdditiveBlending,
		vertexShader: `
			varying vec2 offset;
			varying vec3 tint;
			void main() {
				vec4 p = modelViewMatrix * instanceMatrix[3];
				p.xy += position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
				offset = position.xy;
				tint = instanceColor;
				gl_Position = projectionMatrix * p;
			}`,
		fragmentShader: `
			varying vec2 offset;
			varying vec3 tint;
			void main() {
				float d = max(0., 1.-length(offset));
				gl_FragColor = vec4(tint, d*d*d);
				#include <colorspace_fragment>
			}`,
	});
};

export const createField = function (scene: T.Scene) {
	const time = { value: 0 };
	const metal = armorMaterial();
	const bright = new T.MeshBasicMaterial();
	const root = new T.Group();
	root.visible = false;
	scene.add(root);
	const stamp = new T.Matrix4(), ink = new T.Color();
	const layer = function (geometry: T.BufferGeometry, material: T.Material, capacity: number) {
		const mesh = new T.InstancedMesh(geometry, material, capacity);
		mesh.count = 0;
		mesh.frustumCulled = false;
		mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
		if (material instanceof T.ShaderMaterial) mesh.setColorAt(0, ink);
		mesh.castShadow = mesh.receiveShadow = material === metal;
		root.add(mesh);
		return {
			draw(x: number, y: number, z: number, w = 1, h = 1, d = 1, color?: T.Color) {
				if (mesh.count >= capacity) return;
				stamp.makeScale(w, h, d).setPosition(x, y, z);
				mesh.setMatrixAt(mesh.count, stamp);
				if (color) mesh.setColorAt(mesh.count, color);
				mesh.count++;
			},
			clear() { mesh.count = 0; },
			flush() {
				mesh.visible = mesh.count > 0;
				if (!mesh.visible) return;
				mesh.instanceMatrix.needsUpdate = true;
				if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
			},
			dispose() { mesh.dispose(); geometry.dispose(); },
		};
	};
	const metalLayer = function (body: Plating) {
		return layer(body.fit(new T.Group(), metal).geometry, metal, 48);
	};
	const mine = metalLayer(mineBody()), cell = metalLayer(powerCell());
	const housing = new Plating();
	housing.drum(0, .19, 0, .62, .38, iron, 'y', .43);
	housing.drum(0, .42, 0, .34, .26, steel, 'y');
	const bollard = metalLayer(housing);
	const ground = groundMaterial(time), glow = haloMaterial();
	const decal = layer(new T.CircleGeometry(1, 96).rotateX(-Math.PI / 2), ground, 96);
	const lamp = layer(new T.CylinderGeometry(1, 1, 1, 12), bright, 192);
	const flare = layer(new T.PlaneGeometry(2, 2), glow, 384);
	const layers = [mine, cell, bollard, decal, lamp, flare];
	const clear = function () {
		root.visible = false;
		for (const item of layers) item.clear();
	};
	return {
		render(b: Battle, dt: number) {
			clear();
			if (b.setup.mode !== 2 && !b.zones.length) return;
			root.visible = true;
			time.value += dt;
			const t = time.value;
			if (b.setup.mode === 2) {
				decal.draw(0, .034, 0, 18, 1, 18, ink.setRGB(0, 0, 0));
				const live = Math.hypot(b.player.x, b.player.z) < 18;
				for (let i = 0; i < 12; i++) {
					const a = i * Math.PI / 6;
					const x = Math.sin(a) * 18, z = Math.cos(a) * 18;
					const pulse = .7 + .3 * Math.cos(2 * a - 5 * t);
					bollard.draw(x, 0, z);
					lamp.draw(x, .64, z, .29, .26, .29, ink.setHex(live ? 0xb5f6ff : 0x73cfff));
					flare.draw(x, .71, z, 2.9, 2.5, 1, ink.setRGB(.028, .38, .79).multiplyScalar(pulse));
				}
			}
			for (const zone of b.zones) {
				const { x, z, hostile, life } = zone;
				if (zone.type === 'repair') {
					cell.draw(x, 0, z);
					decal.draw(x, .047, z, 6, 1, 6, ink.setRGB(1, 0, life));
					const pulse = .73 + .24 * Math.sin(4 * t);
					lamp.draw(x, 1.36, z, .839, .85, .839, ink.setHex(0x57bf7c));
					lamp.draw(x, 2.69, z, .31, .38, .31, ink.setHex(0xbcffd2));
					flare.draw(x, 2.84, z, 3.2, 3.2, 1, ink.setRGB(.053, .60, .21).multiplyScalar(pulse));
					flare.draw(x, 4.7, z, 1.18, 6.7, 1, ink.setRGB(.024, .32, .124).multiplyScalar(pulse));
					continue;
				}
				const armed = zone.type === 'mine';
				decal.draw(x, .056, z, 8, 1, 8, ink.setRGB(armed ? 2 : 3, hostile ? 1 : 0, life));
				if (armed) {
					mine.draw(x, 0, z);
					const pulse = .25 + .75 * Math.pow(.5 + .5 * Math.sin(t * 10), 3);
					ink.setHex(hostile ? 0xff3921 : 0xffb842).multiplyScalar(pulse);
					lamp.draw(x, .87, z, .23, .18, .23, ink);
					flare.draw(x, .98, z, 2.4, 1.72, 1, ink);
				} else {
					for (let i = 0; i < 16; i++) {
						const age = (t * .74 + i * .384) % 1;
						const r = 1.4 + (i * 3.17) % 5;
						const size = .04 + .13 * (1 - age);
						flare.draw(x + Math.sin(i * 12.3) * r + age, .13 + age * 2.6, z + Math.cos(i * 12.3) * r,
							size, size * 2.4, 1, ink.setRGB(1, .33, .042).multiplyScalar(1 - age));
					}
				}
			}
			for (const item of layers) item.flush();
		},
		clear,
		dispose() {
			root.removeFromParent();
			for (const item of layers) item.dispose();
			for (const material of [ground, glow, bright, metal]) material.dispose();
		},
	};
};

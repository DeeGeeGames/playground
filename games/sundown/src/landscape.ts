import {
	AdditiveBlending, BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry,
	Float32BufferAttribute, Group, InstancedMesh, LineSegments, Mesh, MeshBasicMaterial,
	Object3D, Points, ShaderMaterial, type Material, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three';
import { bake, createInk, type Ink } from './cel';
import type { Sector } from './sectors';
import type { Site, World } from './model';
import { createSky } from './sky';

const slate = 0x3f526a, black = 0x18263b, iron = 0x697c91, canvas = 0xf9deac;
const brass = 0xf8a240, rust = 0xa34c2d, cold = 0x70faff, lamp = 0xffd378;
const tau = 2*Math.PI;

// Build each independently moving part in its own frame, then weld all the
// colored panels, windows and gantries together into a single surface.
const workshop = function (ink: Ink) {
	const root = new Group();
	const piece = function (g: BufferGeometry, color: number, x: number, y: number, z: number, lit: boolean) {
		const m = new Mesh(g,new MeshBasicMaterial({color}));
		m.position.set(x,y,z);
		m.userData['glow'] = lit;
		root.add(m);
		return m;
	};
	const box = function (color: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = false) {
		return piece(new BoxGeometry(w,h,d),color,x,y,z,lit);
	};
	const drum = function (color: number, x: number, y: number, z: number, r: number, h: number, top = r, lit = false) {
		return piece(new CylinderGeometry(top,r,h,12),color,x,y,z,lit);
	};
	const rim = function (color: number, a: number, r: number, y: number, w: number, h: number, d: number, lit = false) {
		box(color,r*Math.sin(a),y,r*Math.cos(a),w,h,d,lit).rotation.y = a;
	};
	const assemble = function () { bake(root,ink); return root; };
	return { box, drum, rim, assemble };
};

// The mail locomotive and its articulated string of water tanks. The same
// consist seen on the wire crosses the sky above the sector it supplies.
const waterTrain = function (ink: Ink) {
	const engine = workshop(ink);
	const crimson = 0xb72130, yellow = 0xffbd44, smoke = 0x395670;
	const boiler = function (p: ReturnType<typeof workshop>, color: number, x: number, y: number, z: number, r: number, l: number, lit = false) {
		p.drum(color,x,y,z,r,l,r,lit).rotation.z = -Math.PI / 2;
	};
	const {box,drum} = engine;
	box(black,8,-21,0,187,15,64);
	box(crimson,8,-13,0,190,6,67);
	box(yellow,10,-9,0,185,2,66);
	boiler(engine,smoke,28,10,0,26,121);
	for (const x of [-32,-11,14,40,61,78]) boiler(engine,brass,x,10,0,27.5,3);
	boiler(engine,crimson,82,10,0,29,17);
	boiler(engine,brass,92,10,0,24,4);
	boiler(engine,black,95,10,0,21,4);
	boiler(engine,lamp,98,10,0,12,4,true);
	boiler(engine,0xfff9ca,101,10,0,8,3,true);
	drum(iron,61,44,0,8,26,12);
	drum(black,61,61,0,13,12,18);
	drum(brass,61,69,0,18,4);
	for (const x of [-15,19]) {
		drum(brass,x,35,0,9,10);
		drum(yellow,x,42,0,7,5,4);
	}
	box(crimson,-59,15,0,50,62,63);
	box(black,-59,29,0,51,26,64);
	box(iron,-59,50,0,61,8,72);
	box(yellow,-59,46,0,61,2,72);
	for (const s of [-1,1]) {
		for(let i=0;i<3;i++) {
			box(lamp,-75+16*i,29,32*s,11,16,2,true);
			box(lamp,-33,29,s*(7+9*i),2,16,6,true);
		}
		for (const x of [-61,19,68]) {
			boiler(engine,black,x,-27,s*30,13,44);
			boiler(engine,brass,x-18,-27,s*30,14,7);
			boiler(engine,cold,x-23,-27,s*30,11,4,true);
		}
		for (let j=0;j<4;j++) box(brass,11+14*j,7,26*s,8,12,4);
		box(iron,16,0,s*31,142,4,4);
		box(lamp,16,-17,s*34,130,2,2,true);
	}
	for (let j=-4;j<=4;j++) box(crimson,106,-27,8*j,7,37,6).rotation.z=.58;
	box(yellow,115,-42,0,9,5,76);
	const consist = new Group();
	consist.add(engine.assemble());
	const tank = workshop(ink);
	tank.box(iron,0,-15,0,168,8,21);
	tank.box(black,0,-19,0,136,12,53);
	boiler(tank,0x257a97,0,6,0,25,129);
	for (const x of [-59,-33,33,59]) boiler(tank,brass,x,6,0,27,5);
	boiler(tank,canvas,0,6,0,26,34);
	tank.drum(black,0,32,0,10,7);
	tank.drum(lamp,0,36,0,10,2,10,true);
	for(const s of [-1,1]) {
		tank.box(0x12527a,0,6,s*26,13,13,3).rotation.z=.78;
		for (const x of [-43,43]) {
			boiler(tank,slate,x,-23,s*21,9,32);
			boiler(tank,cold,x-16,-23,s*21,8,3,true);
		}
	}
	const car = tank.assemble();
	const cars = Array.from({length: 8},(_,i) => {
		const part = i ? car.clone() : car;
		consist.add(part);
		return part;
	});
	return {
		root: consist,
		update(t: number) {
			let x = -15, z = 0;
			for (const [i,car] of cars.entries()) {
				const yaw = .075*i + .12*Math.sin(t*.21-i*.47);
				x -= 158*Math.cos(yaw);
				z += 158*Math.sin(yaw);
				car.position.set(x,4*Math.sin(t+i*.48),z);
				car.rotation.y = yaw;
			}
		},
	};
};

const port = function (site: Site, ink: Ink) {
	const { box,drum,rim,assemble } = workshop(ink);
	const sign = site.color;
	const style = site.id % 3;
	// Train depot. The lower half houses pressure tanks and a bell-shaped
	// engine. The painted water tower and its transmitting mast stand above.
	drum(black,0,-12,0,32,116,26);
	drum(slate,0,-77,0,21,34,38);
	drum(brass,0,-66,0,38,5,38);
	drum(iron,0,-91,0,22,8,23);
	drum(cold,0,-96,0,15,3,15,true);
	drum(iron,0,24,0,35,9,41);
	drum(black,0,35,0,40,14);
	drum(sign,0,48,0,43,13,29);
	drum(canvas,0,56,0,29,6,18);
	drum(slate,0,74,0,15,34,13);
	drum(sign,0,91,0,23,22);
	drum(canvas,0,101,0,24,6,8);
	drum(brass,0,81,0,24,6);
	for (let i=0; i<12; i++) {
		const a = tau*i/12;
		rim(i%3 ? lamp : cold,a,39,35,15,5,3,true);
		rim(iron,a,26,-41,6,42,9);
		rim(black,a,23,91,6,15,2);
		if (i%2) {
			const x = 36*Math.sin(a), z = 36*Math.cos(a);
			const height = style === 2 ? 19 : 31;
			drum(canvas,x,-38,z,9,height);
			drum(sign,x,-33,z,9.3,6);
			drum(iron,x,-38-height/2,z,7,4,9);
		}
	}
	for (const side of [-1,1]) {
		box(iron,side*11,110,0,2,30,2);
		box(lamp,side*11,126,0,3,4,3,true);
		for (let i=0; i<3; i++) {
			const a = i*Math.PI/3 + (side === 1 ? Math.PI : 0);
			rim(black,a,65,-23,24,7,80);
			rim(sign,a,93,-19,24,3,13);
			rim(cold,a,104,-22,18,4,2,true);
			for (const flank of [-1,1]) {
				rim(iron,a+flank*.13,83,-15,3,18,5);
				rim(lamp,a+flank*.13,83,-5,3,3,4,true);
			}
		}
	}
	if (style === 1) {
		box(slate,0,113,0,132,5,5);
		for (const side of [-1,1]) box(sign,side*62,111,0,19,12,10);
	}
	const spindle = assemble();

	// A centrifugal rail of alternating habitation cars, docking spokes and
	// illuminated access collars. Each frontier port has a different gearing.
	const rail = workshop(ink);
	const n = [24,16,20][style] ?? 20;
	const span = 2*117*Math.tan(Math.PI/n);
	for (let i=0; i<n; i++) {
		const a = i*tau/n;
		rail.rim(black,a,116,0,span+1,16,16);
		rail.rim(i%3 ? canvas : sign,a,116,10,span-.5,6,21);
		rail.rim(iron,a,116,-9,span,5,20);
		rail.rim(i%3 ? lamp : cold,a,124,1,span*.72,5,2,true);
		rail.rim(black,a,125,1,2,8,3);
		if (i%4===0) {
			rail.rim(slate,a,71,0,15,12,91);
			rail.rim(brass,a,87,0,18,14,8);
			rail.rim(sign,a,118,0,span,37,32);
			rail.rim(slate,a,135,0,span*.8,29,5);
			rail.rim(black,a,138,0,span*.56,20,3);
			rail.rim(cold,a,140,9,span*.55,4,3,true);
			rail.rim(iron,a,118,25,4,14,4);
			rail.rim(lamp,a,118,32,4,4,4,true);
		}
	}
	const wheel = rail.assemble();
	spindle.add(wheel);
	spindle.rotation.set(.31+style*.08, .73*site.id, style===1 ? -.91 : -.12);
	return { root: spindle, update(time: number) { wheel.rotation.y = time*(.047+.009*style); } };
};

const wreck = function (site: Site, ink: Ink, random: () => number) {
	const aft = workshop(ink);
	// Snapped ore scow. The two ends roll apart at the torn cargo deck.
	aft.box(slate,-54,0,0,57,42,59);
	aft.box(black,-47,4,0,56,46,38);
	aft.box(rust,-46,27,0,43,7,38);
	for (const side of [-1,1]) {
		for (const [x,r,h,c] of [[-82,14,31,iron],[-96,16,10,black],[-101,11,2,rust]] as const) {
			aft.drum(c,x,1,side*17,r,h).rotation.z = Math.PI/2;
		}
		aft.drum(black,-102,1,side*17,9,2).rotation.z = Math.PI/2;
		for (const x of [-89,-86,-83]) {
			aft.drum(slate,x,1,side*17,14.5,1.4).rotation.z = Math.PI/2;
		}
		aft.box(site.color,-62,29,side*10,10,4,16);
		aft.box(iron,-73,25,side*17,10,5,3).rotation.z = -.56;
		aft.box(black,-50,0,side*30,40,10,2);
		for (let i=0; i<5; i++) {
			aft.box(i%3 ? iron : lamp,-65+i*7,0,side*31,4,3,1,i%3===0);
		}
		for (const y of [-14,14]) {
			aft.box(rust,-30,y,side*30,80,7,6).rotation.z = random()*.16;
			aft.box(iron,-20,y,side*22,63,4,12).rotation.y = random()*.18;
		}
	}
	for (let i=0; i<8; i++) {
		aft.box(i%3 ? black : 0xff5b27,-21,(random()-.5)*32,(random()-.5)*39,18,6,6,i%3===0);
	}
	const hull = aft.assemble();
	const bow = workshop(ink);
	bow.box(black,56,0,0,60,35,48);
	bow.box(iron,77,0,0,46,29,52);
	bow.box(rust,65,16,0,28,15,55);
	bow.box(black,73,29,0,18,14,32);
	bow.box(iron,72,37,0,21,4,35);
	bow.box(lamp,82.5,31,4,2,4,14,true);
	bow.box(iron,76,42,11,2,18,2).rotation.z = .45;
	bow.box(black,101,2,0,3,11,42);
	bow.box(iron,100,-11,0,7,7,53);
	for (let i=0; i<8; i++) bow.box(i%3 ? site.color : black,103,2,i*5-18,2,4,3);
	for (let i=0; i<4; i++) bow.box(slate,33+i*10,0,0,4,43,56);
	for (let i=0; i<22; i++) {
		const reach = (random()-.5)*150;
		bow.box(i%2 ? slate : rust,random()*54-15,reach,(random()-.5)*113,random()*14+3,random()*7+1,random()*12+1)
			.rotation.set(i,reach*.01,i*.3);
	}
	const nose = bow.assemble();
	nose.rotation.set(-.34,.38,-.26);
	hull.add(nose);
	hull.rotation.set(.74,site.id*.57,-.3);
	return { root: hull, update(time: number) { nose.rotation.x = -.34+.14*Math.sin(time*.09); } };
};

const satellite = function (site: Site, ink: Ink) {
	const { box, drum, assemble } = workshop(ink);
	drum(black,0,0,0,16,77);
	drum(canvas,0,14,0,20,30);
	drum(site.color,0,12,0,21,10);
	drum(cold,0,-29,0,17,7,17,true);
	drum(iron,0,38,0,8,12,33);
	drum(black,0,45,0,30,3);
	drum(brass,0,50,0,3,16);
	box(lamp,0,59,0,4,5,4,true);
	box(slate,0,0,0,180,6,6);
	for (const side of [-1,1]) {
		box(brass,61*side,0,0,70,52,3);
		for (let i=0; i<4; i++) {
			box(0x306497,side*(36+17*i),0,0,15,48,4);
		}
		for (const y of [-12,0,12]) box(iron,61*side,y,0,69,1,5);
		box(cold,96*side,0,0,3,48,5,true);
	}
	const root = assemble();
	root.rotation.z = .3;
	return { root, update(time: number) { root.rotation.y = time*.065+site.id; } };
};

const cache = function (ink: Ink) {
	const { box, assemble } = workshop(ink);
	box(brass,0,0,0,32,20,20);
	for (const side of [-1,1]) {
		box(black,side*11,0,0,4,23,23);
		box(iron,side*16,0,0,2,21,21);
		box(cold,0,0,side*10,13,6,2,true);
		box(cold,side*17,0,0,1,9,9,true);
	}
	const root = assemble();
	return { root, update(time: number) { root.rotation.set(time*.095,time*.15,.28); } };
};

// Bands of slate and iron ore sit above and below the shipping lanes. Create
// them in one batch so sparse fragments need no individual draw calls.
const belt = function (random: () => number, field: World['rocks'], sector: Sector) {
	const boulders = new InstancedMesh(new DodecahedronGeometry(1,0),new ShaderMaterial({
		vertexShader: `
			varying vec3 color;
			void main() {
				vec3 p = position;
				float chip = fract(sin(dot(floor(p*17.),vec3(2.3,17.8,53.4)))*983.);
				vec4 world = instanceMatrix * vec4(p*(.78+.37*chip),1.);
				vec3 n = normalize(mat3(instanceMatrix)*normal);
				float light = dot(n,normalize(vec3(.56,.16,-1.)));
				color = mix(vec3(.015,.018,.044),vec3(.066,.061,.112),step(-.24,light));
				color = mix(color,vec3(.29,.15,.116),step(.31,light));
				color = mix(color,vec3(.54,.31,.19),step(.75,light));
				float edge = 1. - smoothstep(.03,.57,abs(dot(n,normalize(cameraPosition-world.xyz))));
				color += edge*vec3(.22,.091,.08) + vec3(.008,.006,.015)*step(.43,chip);
				${sector === 'Frostline' ? 'color = vec3(.022,.06,.18) + color.r * vec3(.65,1.65,1.95) + edge*vec3(.04,.23,.25);' : ''}
				${sector === 'Cinder Crown' ? 'color = color*vec3(1.15,.4,.86) + edge*vec3(.35,.04,.02);' : ''}
				color = mix(color,vec3(.075,.051,.125),smoothstep(1300.,14500.,distance(world.xyz,cameraPosition)));
				gl_Position = projectionMatrix * viewMatrix * world;
			}
		`,
		fragmentShader: `
			varying vec3 color;
			void main() {
				gl_FragColor = vec4(color,1.);
				#include <colorspace_fragment>
			}
		`,
	}),790+field.length);
	const pose = new Object3D();
	for (let i=0; i<790; i++) {
		const a = random()*tau, r = 3500 + (i%3)*3300 + random()*1600;
		const size = 9 + (random()**4)*132;
		const y = (i%2 ? -1 : 1)*(960 + random()*1350);
		pose.position.set(Math.sin(a)*r,y,Math.cos(a)*r);
		pose.scale.set(size*(.5+random()),size*(.5+random())*(sector === 'Frostline' ? 2.45 : 1),size*.87);
		pose.rotation.set(i,i*.013,random()*tau);
		pose.updateMatrix();
		boulders.setMatrixAt(i,pose.matrix);
	}
	for(const [i,r] of field.entries()){
		pose.position.copy(r);
		pose.scale.setScalar(r.radius);
		pose.rotation.set(i,i*.44,i*.88);
		pose.updateMatrix();
		boulders.setMatrixAt(790+i,pose.matrix);
	}
	return boulders;
};

const motes = function (random: () => number) {
	const geometry = new BufferGeometry();
	geometry.setAttribute('position',new Float32BufferAttribute(Float32Array.from({length: 2400},random),3));
	const dust = new Points(geometry,new ShaderMaterial({
		transparent: true, depthWrite: false, blending: AdditiveBlending,
		vertexShader: `
			varying float glow;
			void main(){
				vec3 p = (fract(position-cameraPosition/750.)-.5)*750.;
				gl_Position = projectionMatrix * viewMatrix * vec4(p+cameraPosition,1.);
				gl_PointSize = clamp(180./length(p),1.,3.);
				glow = smoothstep(12.,80.,length(p))*(1.-smoothstep(70.,375.,length(p)))*.52;
			}
		`,
		fragmentShader: `
			varying float glow;
			void main(){ gl_FragColor = vec4(.77,.79,.86,glow); }
		`,
	}));
	dust.frustumCulled = false;
	return dust;
};

export const createLandscape = function (scene: Scene, sites: readonly Site[], renderer: WebGLRenderer, field: World['rocks'], sector: Sector) {
	let seed = 13592;
	const random = function () {
		seed = Math.imul(seed,1664525)+1013904223 >>> 0;
		return seed / 4294967296;
	};
	const ink = createInk();
	// An orbit can put the camera inside a gantry. Stipple its ink and
	// outline together as they cross the lens, preserving the ship beneath.
	const fadeNear = function (shader: { fragmentShader: string }) {
		shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>', `
			float depth = 1./gl_FragCoord.w;
			if (depth < 220.) {
				float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
				if (smoothstep(140.,220.,depth)<=grain) discard;
			}
			#include <colorspace_fragment>
		`);
	};
	ink.paint.onBeforeCompile = ink.outline.onBeforeCompile = fadeNear;
	const group = new Group();
	const sky = createSky(group,sites,random,renderer,sector);
	const train = waterTrain(ink);
	group.add(train.root);
	const structures = sites.map(function (site) {
		const model = site.kind === 'port' ? port(site,ink) :
			site.kind === 'wreck' ? wreck(site,ink,random) :
			site.kind === 'planet' ? satellite(site,ink) : cache(ink);
		model.root.position.copy(site);
		group.add(model.root);
		return { site, model };
	});
	const rocks = belt(random,field,sector);
	rocks.material.onBeforeCompile = fadeNear;
	group.add(rocks,motes(random));
	scene.add(group);
	return {
		update(camera: PerspectiveCamera, time: number, wire: boolean, trainHere: boolean) {
			train.root.visible = wire || trainHere;
			if (wire) {
				train.root.position.set(0,0,0);
				train.root.rotation.set(0,-.91+.13*Math.sin(time*.17),.09);
			} else {
				const angle = time*.009;
				train.root.position.set(4100*Math.sin(angle),1520,-4100*Math.cos(angle));
				train.root.rotation.set(0,-angle,0);
			}
			if (train.root.visible) train.update(time);
			const { x,y,z } = camera.position;
			sky.update(x,y,z,time);
			for (const { site,model } of structures) {
				const range = camera.position.distanceTo(model.root.position);
				model.root.visible = site.kind !== 'cache' || (!site.taken && range < 3900);
				if (model.root.visible) model.update(time);
			}
		},
		dispose() {
			scene.remove(group);
			sky.dispose();
			rocks.dispose();
			const paints = new Set<Material>();
			group.traverse(function (item) {
				if (item instanceof Mesh || item instanceof Points || item instanceof LineSegments) {
					item.geometry.dispose();
					paints.add(item.material);
				}
			});
			for (const paint of paints) paint.dispose();
		},
	};
};

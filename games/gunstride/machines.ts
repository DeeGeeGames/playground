import * as T from 'three';
import { forge, sides, black, steel, gunmetal, ivory } from './mech-forge';
import { boss, height, type Kind, type Run } from './combat';

const crimson = 0xc70a35, plum = 0x49274e, rose = 0xff3153, brass = 0xffb527;
const hull = function (kind: Kind) {
	const f = forge();
	const flying = kind === 'sentry', small = kind === 'spider', large = kind === 'warden' || kind === 'monarch';
	const paint = kind === 'monarch' ? ivory : flying ? 0x8147d0 : crimson;
	f.plate(black, 0, 0, 0, 1.33, .84, 1.45, .8, .19);
	f.plate(paint, 0, .36, -.12, 1.38, .42, 1.6, .63, .3);
	f.box(rose, 0, .04, -.71, .99, .17, .2);
	f.tube(brass, 0, .03, -.82, .16, .13);
	for (const side of sides) {
		f.plate(plum, side * .73, -.04, .1, .36, .6, 1.52, 1, .1);
		f.tube(black, side * .67, .07, .91, .29, .45);
		f.tube(rose, side * .67, .07, 1.16, .17, .08);
		if (flying) {
			f.plate(black, side * 1.15, .25, .32, .39, 1.38, .95, .7, .67, -side * .55);
			f.box(paint, side * 1.06, .42, .34, .49, 1.09, 1.08, .52, -side * .44);
			f.tube(rose, side * 1.08, -.61, .16, .2, .46, 'y', .11);
		} else if (kind === 'skimmer') {
			f.plate(crimson, side * .86, -.15, -.21, .39, .56, 2, .65, .32, side * .35);
			f.box(steel, side * .86, -.27, -1.12, .18, .2, .67);
		} else if (small) {
			for (const z of [-.6, .6]) {
				f.box(black, side, .12, z, .93, .23, .33, 0, side * .36);
				f.box(crimson, side * 1.52, -.15, z, .26, .97, .32, 0, side * .39);
			}
		} else {
			f.plate(gunmetal, side * .89, -.45, .04, .44, .86, 2.08, 1, .1);
			f.plate(paint, side * .88, -.1, -.16, .62, .67, 2.17, .87, .05);
			for (let i = 0; i < 5; i++) f.tube(black, side * .88, -.83, -.8 + .4 * i, .29, .54, 'x');
			if (!large) {
				f.plate(ivory, side * .65, .17, -1.17, .34, .82, .4, .24, -.84, side * .23);
				continue;
			}
			f.plate(plum, side * .92, .72, .32, .75, 1, 1.22, 1.1, .21, -side * .16);
			f.plate(crimson, side * .92, 1.1, .26, .92, .38, 1.36, .89);
			for (const dx of sides) for (const dy of sides) {
				f.tube(black, side * .92 + dx * .18, .8 + dy * .18, -.37, .18, .5);
				f.tube(brass, side * .92 + dx * .18, .8 + dy * .18, -.64, .096, .08);
			}
			f.tube(black, side * .49, .3, -1.22, .19, 1.81);
			f.tube(crimson, side * .49, .3, -2, .25, .47);
			if (kind === 'monarch') {
				for (let i = 0; i < 3; i++) {
					f.plate(i === 1 ? crimson : brass, side * (.35 + i * .22), 1.34, .62, .2, 2 - .34 * i, .33, .05, .41, -side * (.19 + i * .3));
				}
			}
		}
	}
	const root = new T.Group();
	const material = new T.MeshLambertMaterial({vertexColors: true});
	f.finish(root, material, material);
	const shape = root.children[0];
	if (!(shape instanceof T.Mesh)) throw new Error('Missing enemy hull');
	return {mesh: new T.InstancedMesh(shape.geometry, material, 112), material};
};

export const createMachines = function (scene: T.Scene) {
	const kinds: Kind[] = ['spider', 'sentry', 'ram', 'skimmer', 'warden', 'monarch'];
	const groups = new Map(kinds.map(kind => [kind, hull(kind)]));
	for (const {mesh} of groups.values()) {
		mesh.frustumCulled = false;
		scene.add(mesh);
	}
	const pose = new T.Object3D(), color = new T.Color();
	return {
		update(s: Run) {
			for (const {mesh} of groups.values()) mesh.count = 0;
			for (const e of s.foes) {
				const batch = groups.get(e.kind);
				if (!batch) continue;
				const {mesh} = batch;
				const glide = e.kind === 'skimmer' || e.kind === 'sentry';
				const walk = Math.sin(e.id + s.time * (glide ? 4 : 22));
				pose.position.set(e.x, height(e) + (glide ? .17 : .04) * walk, e.z);
				pose.scale.setScalar(e.r);
				pose.rotation.set(e.wind > 0 ? .16 : 0, -e.yaw, walk * (boss(e) ? .009 : .066), 'YXZ');
				pose.updateMatrix();
				mesh.setMatrixAt(mesh.count, pose.matrix);
				color.setScalar(e.flash > 0 ? 5 : 1);
				if (e.wind > 0) color.setRGB(2.6, .45, .45);
				if (e.shielded) color.setRGB(1.15, .62, 1.95);
				mesh.setColorAt(mesh.count++, color);
			}
			for (const {mesh} of groups.values()) {
				mesh.instanceMatrix.needsUpdate = true;
				if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
			}
		},
		dispose() {
			for (const {mesh, material} of groups.values()) {
				mesh.geometry.dispose();
				mesh.dispose();
				material.dispose();
			}
		},
	};
};

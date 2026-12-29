import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshPhongMaterial, Quaternion, Scene, Vector3 } from 'three';
import type { Gun } from './arsenal';
import { Plating, black, bone, brass, carbon, edge, iron, sides, steel } from './plating';
import type { Point } from './spatial';

const dimensions: Partial<Record<Gun, [length: number, radius: number]>> = {
	sworn: [1.65, .15], hunter: [2.03, .16], wire: [2.3, .17], breach: [1.94, .235],
	bomb: [1.57, .294], mortar: [1.04, .206], slag: [.94, .211],
	rotary: [.29, .049], cannon: [.63, .105], gravity: [.72, .127], rail: [1.13, .063],
};

export const bodyLength = function (gun: Gun) { return dimensions[gun]?.[0] ?? 0; };

// All sections run from 0 (nozzle) to 1 (tip). The flight axis is local +Z.
const casing = function (gun: Gun, length: number, radius: number) {
	const part = new Plating();
	const z = function (u: number) { return (u - .5) * length; };
	const sleeve = function (a: number, b: number, color: number, base = 1, tip = base) {
		part.drum(0, 0, z((a + b) / 2), radius * base, (b - a) * length, color, 'z', radius * tip);
	};
	const fins = function (aft: number, fore: number, span: number, color: number) {
		for (const s of sides) {
			const r = s * radius;
			for (const horizontal of [true, false]) {
				const fin = function (u: number, reach: number): [number, number, number, number, number] {
					const offset = r * (.4 + reach / 2), size = radius * (reach + .4), thickness = radius * .19;
					return horizontal ? [z(u), offset, 0, size, thickness] : [z(u), 0, offset, thickness, size];
				};
				part.shell('z', color, [fin(aft, span), fin(aft + .32 * (fore - aft), span), fin(fore, .42)]);
			}
		}
	};
	const oxide = 0xa84927, olive = 0x616348;
	switch (gun) {
		case 'sworn': case 'hunter': case 'wire': case 'breach': {
			const heavy = gun === 'breach';
			sleeve(0, .02, black, .63);
			sleeve(.02, .1, steel, .81, .68);
			sleeve(.1, .18, iron, .94, 1);
			sleeve(.18, .71, heavy ? olive : 0xd2cdbb);
			sleeve(.29, .34, carbon, 1.035);
			sleeve(.63, .69, brass, 1.035);
			fins(.04, .31, heavy ? 1.15 : 1.85, iron);
			if (gun === 'wire') fins(.32, .62, 2.65, olive);
			if (gun === 'hunter') fins(.56, .7, 1.17, steel);
			sleeve(.71, .83, heavy ? brass : oxide, 1, heavy ? .94 : .78);
			sleeve(.83, .96, gun === 'sworn' ? bone : carbon, heavy ? .94 : .78, heavy ? .56 : .34);
			sleeve(.96, 1, heavy ? iron : black, heavy ? .56 : .34, heavy ? .24 : .09);
			break;
		}
		case 'bomb': case 'mortar':
			sleeve(0, .35, steel, .29, .4);
			fins(.01, .34, gun === 'bomb' ? .97 : .65, carbon);
			sleeve(.25, .49, olive, .38, 1);
			sleeve(.49, .74, olive);
			sleeve(.63, .69, brass, 1.024);
			sleeve(.74, .94, olive, 1, .45);
			sleeve(.94, 1, steel, .45, .2);
			break;
		case 'slag':
			sleeve(0, .16, iron, .7, 1);
			sleeve(.16, .82, 0xe57725, .94);
			for (const a of [.16, .37, .58, .79]) sleeve(a, a + .1, carbon, 1.06);
			sleeve(.89, 1, steel, .98, .37);
			break;
		default:
			sleeve(0, .17, brass);
			sleeve(.17, .63, gun === 'gravity' ? iron : steel);
			sleeve(.63, 1, edge, 1, .09);
			if (gun === 'rail') fins(.01, .24, 1.82, iron);
			if (gun === 'gravity') for (const a of [.23, .46]) sleeve(a, a + .084, brass, 1.1);
	}
	return part;
};

export const createOrdnance = function (scene: Scene) {
	const material = new MeshPhongMaterial({ vertexColors: true, specular: 0x97917c, shininess: 24 });
	const batches = new Map<Gun, { mesh: InstancedMesh; count: number }>();
	const axis = new Vector3(0, 0, 1), scale = new Vector3(1, 1, 1);
	const origin = new Vector3(), velocity = new Vector3(), rotation = new Quaternion(), transform = new Matrix4();
	const friendly = new Color(0xffffff), hostile = new Color(0xf3987d);
	return {
		draw(gun: Gun, position: Point, direction: Point, enemy: boolean) {
			const size = dimensions[gun];
			if (!size) return;
			let batch = batches.get(gun);
			if (!batch) {
				const geometry = casing(gun, ...size).fit(new Group(), material).geometry;
				const mesh = new InstancedMesh(geometry, material, 96);
				mesh.frustumCulled = false;
				mesh.instanceMatrix.setUsage(DynamicDrawUsage);
				scene.add(mesh);
				batch = { mesh, count: 0 };
				batches.set(gun, batch);
			}
			const { mesh, count } = batch;
			if (count >= mesh.instanceMatrix.count) return;
			rotation.setFromUnitVectors(axis, velocity.copy(direction).normalize());
			mesh.setMatrixAt(count, transform.compose(origin.copy(position), rotation, scale));
			mesh.setColorAt(count, enemy ? hostile : friendly);
			batch.count++;
		},
		flush() {
			for (const batch of batches.values()) {
				const { mesh, count } = batch;
				mesh.count = count;
				mesh.visible = count > 0;
				if (count) {
					mesh.instanceMatrix.needsUpdate = true;
					if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
				}
				batch.count = 0;
			}
		},
		dispose() {
			for (const { mesh } of batches.values()) {
				mesh.removeFromParent();
				mesh.geometry.dispose();
				mesh.dispose();
			}
			batches.clear();
			material.dispose();
		},
	};
};

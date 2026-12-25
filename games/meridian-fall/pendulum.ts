import type { Group } from 'three';
import { pelagic } from './pelagic';
import { azure, dark, gold, ice, iron, red, sides, steel, white } from './ship-parts';
import { Shipwright } from './shipwright';

// Orra's clock. Keep the two moving hands separate from the batched dial
// and carry the flagship on a cradle in front of their sweep.
export const pendulum = function (): Group {
	const rim = new Shipwright();
	rim.radial(60, function () {
		rim.block(iron, 4.61, 0, 0, .94, .52, .82);
		rim.block(steel, 4.87, 0, 0, .4, .48, 1.08);
		rim.block(azure, 5.09, 0, 0, .06, .43, .15, true);
		for (const side of sides) {
			rim.block(gold, 4.12, 0, side * .39, .08, .46, .1, true);
			rim.block(ice, 4.42, 0, side * .43, .29, .06, .05, true);
		}
	}, 'z');
	rim.radial(12, function () {
		rim.block(white, 4.69, 0, 0, .99, .42, 1.29);
		rim.block(red, 4.91, 0, 0, .16, .44, 1.31);
		rim.block(dark, 4.12, 0, 0, 1.42, .24, 1);
		rim.block(gold, 4.13, 0, 0, 1.18, .13, 1.1, true);
		rim.block(steel, 2.34, 0, -.7, 3.95, .11, .16);
	}, 'z');
	rim.radial(4, function () {
		rim.block(iron, 2.49, 0, -.51, 4.1, .35, .43);
		rim.block(azure, 2.31, 0, -.28, 3.74, .06, .08, true);
		rim.block(white, 4.96, 0, 0, 1.1, .77, .65);
		rim.block(gold, 5.32, 0, 0, .15, .82, .72, true);
	}, 'z');
	rim.block(iron, 0, 0, 0, 1.54, 1.54, 2.5);
	rim.block(steel, 0, 0, 1.2, 5.35, .56, .42);
	for (const sign of sides) {
		rim.block(red, sign * 2.2, 0, 1.45, .5, .72, .91);
		rim.light(gold, sign * 4.1, 0, .65, 2.2);
	}
	const model = rim.build();
	for (const [name, length, z] of [['minute', 3.85, .68], ['hour', 2.84, .89]] as const) {
		const hand = new Shipwright();
		hand.block(iron, 0, length * .4, z, .29, length * 1.2, .16);
		hand.block(gold, 0, length * .4, z, .15, length * 1.22, .18, true);
		for (const part of hand.build().children.slice()) {
			part.name = name;
			model.add(part);
		}
	}
	const flagship = new Shipwright();
	pelagic(flagship, 'dreadnought');
	for (const part of flagship.build().children.slice()) {
		part.position.multiplyScalar(.61);
		part.scale.multiplyScalar(.61);
		part.rotateY(Math.PI / 2);
		part.position.applyQuaternion(part.quaternion);
		part.position.z += 1.94;
		model.add(part);
	}
	return model;
};

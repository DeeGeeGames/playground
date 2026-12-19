import { expect, test } from 'bun:test';
import { echoes } from '../lore';
import { height, obstacles, springs } from '../terrain';
import { clearings, distance, offset, waters } from '../world';

test('story locations, springs and combat clearings remain free of scenery collisions', function() {
	const targets = [...clearings, ...waters, ...echoes.map(function(p) { return { ...p, radius: 2.5 }; })];
	for (const target of targets) {
		const overlaps = obstacles.filter(function(item) {
			return distance(item, target) < item.radius + target.radius;
		});
		expect(overlaps).toEqual([]);
	}
});

test('drinking spots have visible shallows bounded by dry banks in every direction', function() {
	for (const spring of springs) {
		expect(height(spring.x, spring.z)).toBeLessThan(spring.level);
		for (let i = 0; i < 16; i++) {
			const yaw = i * Math.PI / 8;
			const water = offset(spring, yaw, spring.radius - 1);
			const bank = offset(spring, yaw, spring.radius + 1);
			expect(height(water.x, water.z)).toBeLessThan(spring.level);
			expect(height(bank.x, bank.z)).toBeGreaterThan(spring.level);
		}
	}
});

export type Frame = 'pup' | 'lancer' | 'bastion' | 'kite';
export type Weapon = 'vulcan' | 'salvo' | 'rocket' | 'rail' | 'arc' | 'scatter' | 'drone' | 'nova';

export const obstacles: {x: number, z: number, r: number}[] = [
	{x: -18, z: -24, r: 4.2}, {x: 26, z: -14, r: 3.5}, {x: 10, z: 24, r: 5},
	{x: -31, z: 14, r: 3.4}, {x: -58, z: -17, r: 6}, {x: 46, z: 28, r: 4.6},
	{x: -32, z: 54, r: 5}, {x: 5, z: -58, r: 5}, {x: 59, z: -38, r: 4},
	{x: -43, z: -54, r: 3.5}, {x: 14, z: 65, r: 3.5}, {x: -66, z: 26, r: 3.5},
];

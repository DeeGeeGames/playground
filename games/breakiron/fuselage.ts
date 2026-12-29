import { Plating, black, bone, carbon, edge, iron, sides, steel } from './plating';

export type Cab = 'cockpit' | 'optic' | 'helmet' | 'bunker' | 'spear';

// The canopy, its sill and the nose share the same break in profile. Keep the
// glazing separate so weathering stops at the window frames.
const canopy = function (skin: Plating, glass: Plating, lights: Plating, paint: number, trim: number, cab: Cab, lamp: number) {
	const broad = cab === 'bunker', spear = cab === 'spear';
	const w = broad ? 1.26 : spear ? 1.04 : .86;
	const tip = broad ? -1.58 : spear ? -2.26 : -2.02;
	const roof = broad ? 1.04 : spear ? 1.19 : 1.37;
	const rake = broad ? -.86 : spear ? -.64 : -.44;
	const sill = tip + .2;
	skin.shell('z', iron, [
		[tip, 0, .15, .68*w, .35, .55], [sill, 0, .17, .94*w, .66],
		[-1.01, 0, .12, 1.32*w, 1.13, .63], [-.36, 0, .24, 1.57*w, 1.67], [.42, 0, .29, 1.25*w, 1.36],
	]);
	skin.shell('z', paint, [
		[tip-.035, 0, .04, .61*w, .21], [sill, 0, .01, 1.01*w, .44, .66],
		[-1, 0, -.09, 1.36*w, .87], [-.22, 0, -.12, 1.34*w, .99],
	]);
	skin.shell('z', trim, [
		[tip-.058, 0, .218, .71*w, .19, .3], [sill, 0, .26, 1.01*w, .27, .38],
		[-.76, 0, .32, 1.54*w, .31], [-.08, 0, .45, 1.71*w, .47],
	]);
	// Dark windscreen with a shallow center ridge, sloping quarter lights
	// and an armored roof running back to the turbine spine.
	glass.shell('z', 0x23434b, [
		[sill-.039, 0, .414, .836*w, .13, .3], [sill+.17, 0, .446, 1.008*w, .324, .45],
		[rake, 0, roof-.35, 1.26*w, .7, .55], [.11, 0, roof-.37, 1.29*w, .69],
	]);
	skin.shell('z', carbon, [
		[rake-.11, 0, roof-.03, .68*w, .086], [rake+.17, 0, roof-.24, 1.36*w, .68],
		[.29, 0, roof-.34, 1.43*w, .81], [.94, 0, .57, 1.11*w, .88],
	]);
	skin.shell('z', paint, [
		[rake-.09, 0, roof+.028, .79*w, .094, .36], [rake+.2, 0, roof-.015, 1.17*w, .29],
		[.37, 0, roof-.2, 1.49*w, .48], [.88, 0, .81, 1.16*w, .55],
	]);
	for (const s of sides) {
		skin.hose([[.24*w*s,.485,sill-.039], [.29*w*s,.61,sill+.17], [.29*w*s,roof+.018,rake-.015], [.38*w*s,roof+.035,rake+.2]], .032, iron);
		skin.hose([[.408*w*s,.389,sill], [.52*w*s,.45,sill+.17], [.66*w*s,.62,rake], [.63*w*s,.75,.18]], .05, steel);
		skin.hose([[.625*w*s,.57,rake-.08], [.52*w*s,roof-.14,rake-.07], [.32*w*s,roof,rake-.09]], .04, iron);
		skin.drum(.4*w*s, .19, tip+.16, .07, .19, iron);
	}
	skin.drum(0, .108, tip-.083, .105, .128, carbon);
	lights.drum(0, .108, tip-.152, .054, .023, lamp);
	if (broad) skin.hose([[0,.485,sill-.039], [0,.62,sill+.17], [0,roof+.01,rake]], .038, iron);
};

const turret = function (skin: Plating, glass: Plating, lights: Plating, paint: number, trim: number, optic: boolean, suit: boolean, lamp: number) {
	const y = suit ? 1.32 : optic ? .69 : 1.07;
	const z = suit ? -.32 : optic ? -1.06 : -.76;
	skin.drum(0, .88, z+.24, .37, .81, carbon, 'y');
	skin.shell('z', steel, [
		[z-.66,0,y-.16,.46,.49], [z-.29,0,y,.91,.94,.66], [z+.31,0,y,1.14,.98,.7], [z+.77,0,y-.18,.72,.77],
	]);
	skin.shell('z', paint, [
		[z-.87,0,y+.13,.51,.11], [z-.36,0,y+.32,.96,.31], [z+.18,0,y+.27,1.21,.64,.69], [z+.93,0,y-.12,.84,.86],
	]);
	if (optic) {
		skin.drum(0,y-.086,z-.56,.38,.56,carbon,'z',.46);
		skin.drum(0,y-.086,z-.85,.31,.1,steel);
		glass.drum(0,y-.086,z-.91,.26,.09,0x294348);
		lights.drum(0,y-.086,z-.96,.102,.045,lamp);
		for (const s of sides) skin.drum(s*.44, y-.19, z-.48, .09, .32, trim);
	} else {
		glass.shell('z', 0x213038, [[z-.79,0,y,.42,.23],[z-.29,0,y+.03,1.07,.43],[z+.13,0,y+.03,.98,.31]]);
		skin.shell('z', iron, [[z-.76,0,y-.26,.33,.26],[z-.47,0,y-.29,.63,.42],[z+.33,0,y-.28,1.06,.61]]);
		lights.plate(0,y,z-.798,.29,.048,.018,lamp);
		for (const s of sides) skin.drum(s*.502, y, z+.074, .235, .17, trim, 'x');
	}
};

export const fuselage = function (skin: Plating, glass: Plating, lights: Plating, id: number, paint: number, trim: number, lamp: number, cab: Cab) {
	const suit = id >= 32, high = cab === 'helmet' || cab === 'optic';
	// Deep keel over the traverse ring, widening into the shoulder crossmember.
	skin.shell('y', carbon, [
		[-.91,0,.12,1.01,1.09,.65], [-.63,0,.07,1.43,1.46,.55],
		[.26,0,-.01,2.29,1.89,.63], [.71,0,.08,1.98,1.61,.55], [1,0,.12,1.18,1.31,.65],
	]);
	skin.drum(0, .33, .09, .37, 2.86, iron, 'x');
	skin.shell('z', paint, [[-1.36,0,-.19,.41,.36],[-.98,0,-.21,1.13,.82],[-.37,0,-.15,1.57,1.27],[.07,0,-.08,1.45,1.49]]);
	if (high) turret(skin,glass,lights,paint,trim,cab === 'optic',suit,lamp);
	else canopy(skin,glass,lights,paint,trim,cab,lamp);

	// Ram air intakes on either side of the flight deck. Sloping cheek plates
	// run outwards and back into the shoulder bearings.
	for (const s of sides) {
		const x = s * (cab === 'bunker' ? .955 : .842);
		const f = high ? -1.21 : -1.39;
		skin.shell('z', paint, [
			[f,x*.84,.15,.36,.58], [f+.33,x,.21,.62,1.18,.42],
			[-.39,x*1.12,.45,.83,1.43,.66], [.18,x*1.17,.4,.74,1.42,.61], [.78,x,.29,.43,.84],
		]);
		skin.shell('z', iron, [[f-.082,x*.85,.14,.319,.46],[f+.16,x*.92,.18,.46,.75],[f+.28,x,.22,.54,.82]]);
		skin.shell('z', black, [[f-.098,x*.85,.15,.28,.39,.24],[f+.006,x*.85,.15,.33,.48]]);
		for (const y of [.01,.11,.21,.31]) skin.plate(x*.85,y,f-.115,.265,.036,.065,steel,-.31);
		skin.shell('z', trim, [[f-.05,x*.84,.431,.279,.076],[f+.35,x,.736,.43,.19],[-.48,x*1.11,1.05,.52,.17],[-.29,x*1.11,1.074,.44,.13]]);
		skin.hose([[.49*s,-.64,.1],[.71*s,-.64,-.51],[.92*s,-.35,-.96],[.98*s,.075,-.94]], .072, carbon);
		skin.drum(s*1.22,.37,.09,.43,.19,steel,'x');
		skin.drum(s*1.36,.37,.09,.34,.18,carbon,'x');

		// Twin vector nozzles beneath backswept heat exchanger cowls.
		const nacelle = s*.73;
		skin.shell('z', paint, [
			[-.13,nacelle,.58,.74,.92], [.51,nacelle*1.09,.46,.91,1.72,.53],
			[1.08,nacelle*1.18,.27,.84,1.54,.61], [1.49,nacelle,.04,.72,.87,.58],
		]);
		skin.shell('z', trim, [[.21,nacelle,.95,.69,.36],[.56,nacelle*1.1,1.12,.64,.47],[.72,nacelle*1.11,1.103,.68,.38]]);
		skin.hose([[s*1.16,.63,.32],[s*1.34,.62,.73],[s*1.19,.41,1.18],[s*.98,.09,1.49]],.058,carbon);
		skin.hose([[s*.62,-.26,1.41],[s*.47,-.56,1.42],[s*.37,-.76,.98],[s*.33,-.78,.31]],.066,iron);
		for (let i = 0; i < 5; i++) skin.plate((.836-.012*i)*s,1.185-.126*i,.832+.139*i,.52,.082,.21,i === 0 ? edge : iron,.43,-s*.14);
		skin.drum(nacelle, -.04, 1.34, .43, .46, carbon,'z',.361);
		skin.drum(nacelle, -.04, 1.569, .376, .19, steel,'z',.402);
		skin.drum(nacelle, -.04, 1.665, .314, .087, black);
		skin.drum(nacelle, -.04, 1.699, .214, .064, iron);
		lights.drum(nacelle, -.04, 1.733, .139, .032, lamp);
		skin.drum(nacelle, -.04, 1.75, .082, .052, carbon);
	}
	// Narrow central armored spine, serial and a protected radio whip.
	skin.shell('z', steel, [[.27,0,.63,.69,1.16],[.72,0,.46,.98,1.37],[1.31,0,.29,.76,1.11],[1.54,0,.17,.51,.61]]);
	skin.shell('z', carbon, [[1.11,0,.31,.81,.87],[1.555,0,.19,.469,.51,.34]]);
	skin.serial(0,.21,1.563,id+1,.239);
	for (let i = 0; i < 5; i++) skin.plate(0,1.147-.107*i,.751+.146*i,.54,.08,.24,iron,.35);
	skin.drum(-.47,1.204,.593,.119,.36,iron,'y',.067);
	skin.hose([[-.47,1.2,.59],[-.47,1.57,.68],[-.47,suit?1.87:2.05,.97]],.022,carbon);
	skin.drum(-.47,1.4,.64,.051,.112,bone,'y');
};

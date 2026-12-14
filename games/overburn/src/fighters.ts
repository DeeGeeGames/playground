export type Pose = 'ready' | 'charge' | 'beam' | 'hit' | 'down' | 'win';

type Context = CanvasRenderingContext2D;
type Stamp = (ctx: Context, x: number, y: number) => void;
type Point = readonly [x: number, y: number];

// Each cutout has a joint in pixel coordinates. Bake the palette once on first use.
const palette = function (colors: Readonly<Record<string, string>>) {
	return function (jointX: number, jointY: number, pixels: string): Stamp {
		const rows = pixels.trim().split(/\s+/);
		let tile: HTMLCanvasElement | undefined;
		return function (ctx, x, y) {
			if (!tile) {
				tile = document.createElement('canvas');
				// A transparent gutter keeps rotation antialiasing outside the ink.
				tile.width = Math.max(...rows.map(row => row.length)) + 2;
				tile.height = rows.length + 2;
				const brush = tile.getContext('2d');
				if (!brush) throw new Error('Fighter canvas unavailable');
				rows.forEach((row, y) => {
					for (const [x, key] of Array.from(row).entries()) {
						if (key === '.') continue;
						const color = colors[key];
						if (!color) throw new Error(`Missing fighter color ${key}`);
						brush.fillStyle = color;
						brush.fillRect(x + 1, y + 1, 1, 1);
					}
				});
			}
			ctx.drawImage(tile, x - jointX - 1, y - jointY - 1);
		};
	};
};

const common = {
	'#': '#100c26', w: '#fffdf2',
	r: '#76123f', R: '#cc173b', f: '#ff3848', F: '#ff9069',
	p: '#606796', v: '#afc8ea',
} as const;

const hero = palette({
	...common,
	d: '#131c3f', s: '#253960', u: '#196282', t: '#229cae', c: '#66eeef', l: '#d0ffff',
	a: '#8c384b', b: '#d56a58', e: '#ffab73', h: '#ffe6b8',
});

const rival = palette({
	...common,
	d: '#28122f', s: '#4e204c', u: '#8c2863', t: '#db3069', c: '#ff6363', l: '#ffb053',
	a: '#781d40', b: '#d24330', e: '#ff8c27', h: '#ffe576',
});

const silver = hero(16, 26, `
	.............###........#
	......##......#w###....#l#
	.......#l##...#lwww####lw#
	........#ww####lwwwwwwlww###..#
	.###.....#wwwwwwwwwwwwwwlwl###l#
	..##ll####lvwwwwwwwwwwwwwwwwwl#
	....#lwwwwwvlwwwwwwwwwwwwwwwl#
	.....##vlwwwwwwwwlwwwwwlwwwl##
	..#####vvllwwwwwlvwwwwllwwwwwl#
	...##vllwwwwwwlvvwwlwlvwwwllwwl#
	.....#vvllllllvpvwlvwpvwwlv#vwl#
	......##vvvvvpvvwvpvw#vwlva##vl#
	....##vllvvvvpvlvp#wv#vl#beh##v#
	..##vvvvpvvpvvvp##vp#v#aeeeh#.#
	..#####ppvvvpv##ba#pp#ab##eh#
	.....##pvvppv#beba#p#eeb#####
	....#ppvp#pv#behaab#bee#wwwc#
	...###pp#pv##aheabbaeeehw#ch#
	......##pp#dabbbbbaeeehhhhhh#
	.......##ddaabaaabbeeheehhhh#
	........#aaabbaaabeebbeehhhhw#
	........#abbbbbaaabehhhhhh###
	.......##abeeeebaaabeeeeeha#
	......#s#abeeeeebaaabehh##e#
	.....#dd#abeeeeeeebaaabeeh#
	....#ddd#abeeeeeebba##abhh#
	...#sdddaabbbbbbbaa#..####
`);

const scarf = hero(11, 5, `
	.....###....##
	..###ff#####ff#####
	.#fFFfffffffFFfffff#####
	#rffRRffffffffffRRRfffFF#
	#RrRffRRRRRRRRRRfffffRR#
	.#rRRRffRRRrrrrRRRRRRr#
	..##rrRRRffffRRRRRRrr#
	....##rrRRRRRRRrrrr##
	......####rrrrrr###
	..........######
`);

const mask = rival(16, 27, `
	................#.............#
	...............#h#...........#h#
	...............#h#..........#wh#
	......#........#he#.........#wh#
	.....#l#......#bhe#........#whe#
	.....#lh#.....#ehb#.......#whhe#
	....#feeh##..#ehhb#.......#wheb#
	....#efleee##ehheb#......#whhe#
	..##befeeeef##beb###..###hheeb#
	.#ebbebbeefRfr##sutt##ctheebb#
	..#bRbeffRfr##dduuccllcfeeba#
	..#rrRffrf##ts#sutcccttt###a##
	.#RrRffrR#ts##tsttcctsfcccuutc#
	#rfRRRrr#us##uttccuuttttucctt#
	.#fRrf##sd##utuuusss##sutuc##
	..#rR##sd#dsss##d###ee##su#f#
	.#rR#tds#lutst##dss##lhh###eh#
	.#rr#us#chtttuccuussd##lhweh#
	..##tu#eecusuuutttctuss###rt#
	..#tu#eeb#dss##suuttcttssuute#
	..#u##bb#ds#e#ds##ssutttcllee#
	..###su#du#wh#dsuu###sddddd##
	...#dssdus#he##d##wwh###hhe#
	..#dusssus#he#sd##w#hh#hhw#
	.#dsutttss#hb#ssd#e##h#he##
	#dsutucusds##dsss#ssl##ssuc#
	#dutcussssdddsdsssstuulllc#
	##sssdddsssdd###ssuttttuu#
	..###ddddd###...#########
`);

const crest = rival(17, 13, `
	.........##.........#......#
	..........#e##......#e#...#h#
	......#....#he##....#he##.#eh#
	......#e#..#ehhe###.#ehhe##ee#
	..##...#ee##behheee##beehheeb##
	...#b###bheeefeeehhebbeeheefbee#
	....#ebbbeehhefeeehheeeeeefeeeb#
	#....#ehheeebeeeeeeheebbbfeebb#
	#b###bbehheebbbfbeeeebfRfbbbR#
	.#reebfeeeeebfffeeebffRRfRrf#
	..#rbeeeeeeffRfeeeeffRRrrrr#
	...##rffeeffRrRffefRrrrRRR##
	....#RffRffrefRrRrRrfRRRrRRF#
	..##befRRrfReffRfRRfRrrrRrf#
	.#beefRrfeefeefRrrRrRrrrfR#
	#ffRrrfeeefeeffRrrRrrrrrR#
	#rrRffefRfeeffRrRrr#rrRr#
	.##RfeRrffffRrrRfR##rRrr#
	..#RfRrfffRrrRfRr#.#rrr#
	.#fRrRffRrRrRffr#..#rr#
	#fRrRffr#rrRffr#...#r#
	#Rr#Rfr#.#rRfr#....##
	###Rfr#..#rfr#
	..#Rr#...#rr#
	.#rr#....#r#
	.###.....##
`);

const lowerBody = function (dye: typeof hero) {
	return dye(34, 37, `
		.....................######################
		....................#utsddddssssddddsssuutc#
		....................#tuddddssssssddssuutttc##
		...................#usd###dsuutuuuussuucccttt###
		..................#sddssdddddsuutttuuuussuuttttt####
		.................#sdsuuuussdddddsuuuuuuusssuuttttccc###
		.................#duuutuuusssdddddsuutuuuuuussssssuuttc##
		................#dsuutussssssddddsdssuuuuuuuuuuuuuuuttuuc#
		...............#dsssuusssssddd#dddsddssuuuuussuuuuuuuuutc#
		..............#dsssusssdssddd#sdddddddddssuuuuuussduuuttc#
		.............#dssuuusssddd###sdd##ddddddddssssssddssutttt#
		.............#duuussdddds##dssd#..###dddddddddddsuuttttu#
		............#dusssdd#dssd#dd###......###ddddd#dsuuttttuc#
		............#ssdd##dssdd####............#####dssuuuusutc#
		...........#d##dsuuusdd#...................#ddsssddsuut#
		...........#dusuuusdd##...................#dusddddssttt#
		..........#dussssssdd#....................#dsssuuttuutc#
		..........#dssdsssudd#.....................#ddsssuuttuc#
		.........#dssuuutudd#.......................#sdddsuutc#
		.........#pddsssstu#........................#duuuttcc#
		........#dvppdddsu#.........................#pddssssuc#
		........#dsspvvpvc#........................#svvvpppvvv#
		.......#dssddpsuu#.........................#sspvvvwwlc#
		.......#sddssuutu#.........................#ussspppttc#
		......#sddssutcu#..........................#ddusssdutc#
		......#dsssuutc#...........................#dsuuttssuc#
		.....#ddssuutc#............................#dsuttccstc#
		.....#dssutuc#..............................#dsuttcctc#
		....#dsssuut#...............................#ddsuutcuc#
		....#dsssuud#...............................#dssddsuutc#
		...#dssdusuc##..............................#duusssuuutc##
		...#dsuddssuuc##............................#dsuussddtttcc##
		..#dsusdddsuutcc###.........................#dddsuussddsttccc####
		..#dsudddddssuutttt#........................#dssddsssdddsuutttttc#
		..#dddddddddssssssu#........................#ddddddddddddddssssssu#
		..#sssssssssssssssu#........................#sssssssuusuuuuuuuuuut#
		..##################........................#######################
	`);
};

const tunic = hero(13, 26, `
	.........#########
	......###sutttttcc###
	....##uuuutcccccccttt##..##
	...#uuttuuusttttttsuutc##tc#
	..#tttttuussussstttduutcctc#
	.#utttttussusssssstdsutctcc#
	#susstuuussuussddduddsucttc#
	#ssuuuusssssuussddsdduutttc#
	#duuttuusssduussddddsuttsttc#
	#dsuuuttusssduusddsduuussutc#
	#duusssutussdsusddduutssuutc#
	.#ssddsssuussdssdsuutdssuutc#
	.#dsddssduuuussdsuucsdssuut#
	..#ddsdddsuuusddstctdddsuut#
	...#duudddssusdstctsddddsu#
	...#dsusssddssstctsdssdsu#
	....#sddsusddutctsdssdsuc#
	....#dsdddsuutctddsdsuut#
	....#dssdsuutctddssuuutc#
	....#dsssutcctdssuuuttc#
	....#ddsstctdssuuussutc#
	....#dsutctssuuuddssut#
	...#suutcddsdddsdssuuc#
	...#duttdssssdddsuuutc#
	...#dtsdsuuuuuuuuuutc#
	...#dsssuuttccctttttc#
	....#########sssssuu#
`);

const armor = rival(15, 26, `
	.......##########.....###
	.....##suutttcccu####tccu#
	...##sssuuuuttccctuutcclc#
	..#dssddssussttcccutcccuucc#
	.#sdd####dssduuuuuttcutsutc#
	#u###dsus##ddsduuutcctsuutcc#
	#sddsssuutu##ddsddsssdddsutc#
	#ssuuuuttttuu###d##s##dsuutc#
	#dsuuuuustttuuud#elhel#dutttc#
	#dssddsssuuttcuu#ewwhe#dssutc#
	.#ddsddsssuuttcs#eewhe#ssuutc#
	.#dsssssddssuutsd#lhe#dssuuuc#
	..#dssuutusddsssdd#e#dssdddsc#
	..#dddsuuuccusdddd#u#ddsssuuc#
	...#ddddssuutcccud#t#suuttcc#
	....#sssddddsssuu#utc#uussd#
	....#duusssddddd#dutc#dddss#
	....#dsuuttussdd#sutt#ssutc#
	.....#ddssuuttu##stcc##uuuc#
	.....#dsdddsuuus#suta#dssd#
	.....#duussddddd#sutt#duuc#
	.....#dsuuttcuud#sut#dutcc#
	....#dddsssuuttu#suc#uttcu#
	....#dsudddsssss#suu#ussd#
	....#udsuusddddd#su#dddss#
	...#sssdssuuuutu#su#stutuc#
	....######################
`);

const sash = hero(13, 4, `
	.................#####
	..#######......##pvvlc##
	.#uuttccc######pvwwvccuc#
	.#ddssuuttcccccpvppvvts#
	#ddddsssssttttupvvvvcus#
	.#duuuusssdssssuuppvduc#
	..#ddddsssuuttccuuuutc#
	...####ddddddssssduuu#
	.......##############
`);

const girdle = rival(14, 5, `
	................#####...####
	.#######......##behee###eeb#
	#elbeehhe#####beelhlhhbbeb#
	#beebbbeeheeebehedsebheab#
	.#abbbbeeehhbehh#uuc#hea#
	#u#aaaaabbeebbhe#tcl#heau#
	#ssbbbbbaaaaabeh#utu#eauuc#
	.#dseeeeeeeebaeeh##hebattu#
	.#dsabbbeehhebaeehhebastt#
	..#dsaabbbaabbaaeeebusss#
	..#sdd##dddssdaabebssuuc#
	..#ssssu##dddssaaassuttc#
	.#uussuuuc###dsssssuutcc#
	#dssdsuut#...##dsuutttuc#
	##d#duutc#....#duuutcsu#
	.#d#dutc#......#duucsu#
	.#s#utc#.......#dut#tc#
	.##.##..........#uc##u#
	.................##..#
`);

const shoulder = hero(8, 8, `
	.......#######
	....###ccctttc#
	..##cttttcccttu#
	.#ttuttuuutcccu#
	#ttuuutuuuuuttc#
	#uutuuutuuusstu#
	#uusuusuuussstc#
	#ussusssstcuusc#
	#ssusssdssstc##u#
	#ssdsdsddddssucc#
	#ddssds######duuc#
	#sdds##......#dtu#
	#s###.........#u#
	##.............#
`);

const pauldron = rival(15, 10, `
	.........##..........#
	........#he#........#l#
	..##....#hee##.....#eb#
	..#e##..#heeeb#####eb#
	..#ehe###eeebutccttua#
	...#eheeebbsuttttccustu##
	...#eeebbuduutuuusttcuutc#
	..#uabbbusutssuuusssssstcc#
	.#suuuussussssdsuuuutttccl#
	#ussuussssddssdddssuuutcc#
	#sssuuussddd#bebbbaaaabbb#
	#ssuussdd##beeeehhhheeeb#
	#sussdd##beebaasssuusab#
	#ssdd##beeaassssssuuu#
	#dd##beeaadsuuusuuut#
	##beeaa#ddddsssssuu#
	.#ba#...####ddddds#
	.###........######
`);

const bicep = function (dye: typeof hero) {
	return dye(6, 3, `
		....#####
		..##beeee##
		.#abbeeeehh#
		.#abeeehhhh#
		#abehhhhheh#
		#abeeeeeebh#
		#abeebbebbe#
		#bbeabeeebeh#
		#aabbeeeebee#
		#aabeeehhebh#
		.#aabeeeeeah#
		.#aabbbbbbah#
		.#aaaabbbbeh#
		..#aaabbbeh#
		..#bbbeheeh#
		..#abbeeeh#
		...#abbeh#
		....#####
	`);
};

const cuff = hero(6, 3, `
	....#####
	..##bbbee#
	.#abbbbeeh#
	.#abbbbeeh#
	#aaaaabbaeh#
	#ppp##aaaah#
	#svvvppp####
	#suuusspvvw#
	#suttttussc#
	#duttcttcsc#
	.#suuutttuc#
	.#dsuussutc#
	.#ddssuuttc#
	..#ddssuutc#
	..#psddsuuc#
	..#vppssstc#
	..#dvwpvvvl#
	...#sdddsu#
	....######
`);

const gauntlet = rival(7, 4, `
	.#...######
	#c#.#uuutc#
	#tc#suuuttc#
	#suc#ssuuttc#
	#ssucttsssut#
	.#dd#uehhhebc#
	.#d#besuubehh#
	.#beusssuuuuu#
	#bessssddsuut#
	#bessuddssutc#
	#esduuddsuucu#
	#bdsutdusutc#
	.#dutc#suutc#
	.#dutcdsuutc#
	..#sutdsuutc#
	..#suucssutc#
	..#becutssuc#
	..#sbeeehhee#
	...#ssaaabbh#
	....#uutuuc#
	.....######
`);

const fist = function (dye: typeof hero) {
	return dye(4, 5, `
		....#####
		..##heeeh#
		.#ehhhheeh#
		#sessbeeeh#
		#duutuebbh#
		#dssuustee#
		#dsstcuueh#
		#dssuutsu#
		.#ddsssu#
		..######
	`);
};

const palm = function (dye: typeof hero) {
	return dye(4, 9, `
		......##
		.....#eh#
		...#.#eh#
		..#h##eh#
		..#eh#eh#
		..#ee#eh#
		..#beeeh#
		.#sbbeeh#
		#sstueeeh#
		#dssutbeeh###
		#dssuuteeehhw#
		.#dsuucbehheh#
		..#####abbeh#
		.......#####
	`);
};

const cupped = function (dye: typeof hero) {
	return dye(3, 5, `
		......######
		....##ehhhhe##
		..##ehheebbeeh#
		.#ttbeeeeeh#beh#
		#sutcbeeeeh##eh#
		#ssutbeeeeeh####
		#dssutbbbehhe#
		.#dssutbb###eh#
		..#######...###
	`);
};

const greave = rival(7, 7, `
	....#########
	..##suutttccc#
	.#uuttccllctc#
	#dsutccccttuc#
	#ssdddbbbbbee#
	#udddbeeehhhe#
	#sd#eessuuute#
	#d#besustutc#
	.#beudssutu#
	.#eassdssuc#
	.##ssddsut#
	..#sddsut#
	...#dsut#
	....####
`);

const fallen = function (dye: typeof hero) {
	return dye(45, 20, `
		...................................########
		.................................##tttttttu###
		.............................####uuuttttttttcc##
		..........................###suuuuttttttcccttcc##
		.....................#####uuuutttttcccccutttttttc#
		..................###ssuuuttttcccuuuttttuuuuuuuutc#
		.......###########ssuuutttuutuuuuuttuuuuuuuuussuuuc#
		......#ccccuuutttuuuuttttuuuusssuuuussssssuuussuuuc#
		......#uutttccuuusssuuuuusssddssuuusssssuuussstuuc#
		.....#ssssssuuuussssssssssssssssssdddddssuusssstuc#
		....#sduuusssdddddddddsssdddsdddddsssddssuusstuc#
		....#dssd###################d##########dsussuutc#
		...#dsuuutttcccccccttttpvvw##sttttuuussssutttc#
		...#suttttttuuuuuutttucpvvw#suuuuuuutttutttuc#
		..#dusuuuussuuttcccuusdpvvw#ssddddsuuuutuuuuc#
		.#susssssssssssssuuuussdppv#dddssuuutuuuuusc#
		.#ssdddssdddsssssddsssssspv#duuuuuuuussssssc#
		#ssdddddddddddddddddssdddpv#dddddddddddsssu#
		#sssssss###################sssssssssssuuuu#
		########...................################
	`);
};

const cutouts = {
	left: {
		legs: lowerBody(hero), fallen: fallen(hero), chest: tunic, belt: sash, head: silver, shoulder,
		upper: bicep(hero), forearm: cuff, hand: fist(hero), palm: palm(hero), cupped: cupped(hero),
	},
	right: {
		legs: lowerBody(rival), fallen: fallen(rival), chest: armor, belt: girdle, head: mask, shoulder: pauldron,
		upper: bicep(rival), forearm: gauntlet, hand: fist(rival), palm: palm(rival), cupped: cupped(rival),
	},
};

type Side = keyof typeof cutouts;
type Arm = readonly [elbowX: number, elbowY: number, wristX: number, wristY: number];
interface Stance {
	readonly waist: number;
	readonly lean: number;
	readonly near: Arm;
	readonly far: Arm;
}

const { sin, round } = Math;
const stance = function (pose: Exclude<Pose, 'down'>, t: number, power: number): Stance {
	const breath = round(1.2 * sin(t * 5));
	const shake = round(sin(t * 24) * Math.min(1.6, power));
	switch (pose) {
		case 'ready':
			return { waist: -33 + breath, lean: 4, far: [18, -39, 26, -54 + breath], near: [-16, -34 + breath, 0, -43 + breath] };
		case 'charge':
			return { waist: -29 + breath, lean: 1, far: [21, -42, 27, -53 + breath], near: [-4, -29 + breath, 13, -34] };
		case 'beam':
			return { waist: -32 + shake, lean: 8 + shake, far: [21, -50, 30, -45], near: [13, -40 + shake, 30, -40] };
		case 'hit':
			return { waist: -31, lean: -14, far: [11, -39, 25, -33], near: [-35, -47, -47, -39] };
		case 'win':
			return { waist: -36 + breath, lean: 0, far: [17, -38, 20, -24], near: [-19, -67, -22, -83 + breath] };
	}
};

// The anchor and end joint are already on integer pixels. Rotate the original
// painted limb to meet both joints, leaving the width and the hand art intact.
const limb = function (ctx: Context, art: Stamp, [x, y]: Point, [endX, endY]: Point) {
	const dx = endX - x, dy = endY - y;
	const length = Math.hypot(dx, dy);
	ctx.save();
	ctx.transform(dy / length, -dx / length, dx / 13, dy / 13, x, y);
	art(ctx, 0, 0);
	ctx.restore();
};

const arm = function (ctx: Context, side: Side, pose: Pose, near: boolean, joint: Point, [ex, ey, x, y]: Arm) {
	const art = cutouts[side];
	limb(ctx, art.upper, joint, [ex, ey]);
	limb(ctx, art.forearm, [ex, ey], [x, y]);
	if (pose === 'beam' || pose === 'charge') {
		ctx.save();
		ctx.translate(x, y);
		if (near) ctx.scale(1, -1);
		const hand = pose === 'beam' ? art.palm : art.cupped;
		hand(ctx, 0, 0);
		ctx.restore();
	} else {
		art.hand(ctx, x, y);
	}
	if (near) art.shoulder(ctx, ...joint);
};

const ribbon = function (ctx: Context, x: number, y: number, t: number, wind: number) {
	// A travelling fold moves through the two tails, pinned at the knot.
	for (let i = 0; i < 51; i++) {
		const frac = i / 51;
		const fold = sin(t * 10 - i / 6);
		const flip = sin(t * 6 - i / 11);
		const top = y + round(frac * (fold * 6 + flip * 5 + 3 - wind * 9));
		const h = Math.min(8 + round(fold * 2), 51 - i);
		const u = x - i;
		if (i < 40) {
			const trail = y + round(frac * (17 + flip * 8 - wind * 11));
			const width = Math.min(4, 40 - i);
			ctx.fillStyle = common['#'];
			ctx.fillRect(u, trail, 1, width + 2);
			ctx.fillStyle = common.r;
			ctx.fillRect(u, trail + 1, 1, width);
			ctx.fillStyle = common.R;
			ctx.fillRect(u, trail + 1, 1, Math.min(2, width));
		}
		ctx.fillStyle = common['#'];
		ctx.fillRect(u, top, 1, h + 2);
		ctx.fillStyle = common.r;
		ctx.fillRect(u, top + 1, 1, h);
		ctx.fillStyle = fold < -0.4 ? common.R : common.f;
		ctx.fillRect(u, top + 1, 1, Math.max(1, h - 2));
		ctx.fillStyle = fold > 0.2 ? common.F : common.f;
		ctx.fillRect(u, top + 1, 1, 1);
	}
};

const prone = function (ctx: Context, side: Side) {
	const art = cutouts[side];
	arm(ctx, side, 'down', false, [14, -10], [29, -9, 44, -6]);
	art.fallen(ctx, 0, 0);
	ctx.save();
	ctx.translate(0, -16);
	ctx.rotate(Math.PI / 2);
	if (side === 'right') crest(ctx, -8, -32);
	art.chest(ctx, 0, 0);
	art.belt(ctx, 0, 0);
	art.head(ctx, -1, -23);
	if (side === 'left') scarf(ctx, 0, -21);
	ctx.restore();
	if (side === 'left') ribbon(ctx, 19, -22, 0, 0);
	arm(ctx, side, 'down', true, [14, -20], [3, -9, 17, -7]);
};

export const drawFighter = function (ctx: Context, side: Side, pose: Pose, time: number, power: number): void {
	const left = side === 'left';
	const art = cutouts[side];
	ctx.save();
	ctx.imageSmoothingEnabled = false;
	if (!left) ctx.scale(-1, 1);
	if (pose === 'down') {
		prone(ctx, side);
		ctx.restore();
		return;
	}
	const t = Math.floor(time * 16) / 16 + (left ? 0 : 0.5);
	const { waist, lean, near, far } = stance(pose, t, power);
	const neck = waist - 24;
	const shoulderX = round(lean * 0.7);
	const wind = pose === 'beam' ? Math.min(2, power) : pose === 'charge' ? 0.8 : 0;

	if (left) {
		ribbon(ctx, lean - 5, neck - 2, t, wind);
	} else {
		crest(ctx, lean - 10 - round(2 * wind + sin(t * 8)), neck - 10 + round(2 * sin(t * 14)));
	}
	arm(ctx, side, pose, false, [shoulderX + 9, waist - 18], far);
	ctx.save();
	ctx.scale(left ? 1 : 1.12, -waist / 33);
	art.legs(ctx, 0, 0);
	if (!left) {
		greave(ctx, 16, -19);
		ctx.translate(-18, -18);
		ctx.rotate(0.59);
		ctx.scale(0.84, 0.84);
		greave(ctx, 0, 0);
	}
	ctx.restore();

	ctx.save();
	ctx.transform(1, 0, -lean / 24, 1, 0, waist);
	art.chest(ctx, 0, 0);
	ctx.restore();
	art.belt(ctx, 0, waist);
	ctx.save();
	ctx.translate(lean + 1, neck);
	if (pose === 'hit') ctx.rotate(-0.56);
	if (pose === 'charge') ctx.rotate(0.14);
	art.head(ctx, 0, 0);
	ctx.restore();
	if (left) scarf(ctx, lean - 2, neck + 2);
	arm(ctx, side, pose, true, [shoulderX - 8, waist - 17], near);
	ctx.restore();
};

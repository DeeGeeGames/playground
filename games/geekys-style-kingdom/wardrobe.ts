import { gloss, place, shape } from './ink';

export type Dress = 'rose' | 'moon' | 'leaf' | 'pop';

type Paint = string | CanvasGradient;
const ink = '#482044';
const gold = '#ffc255';
const glint = '#fff8b9';
const pearl = '#fff9ec';

// The paths are fixed cels. Animate their joints, keeping the brushwork intact.
const painter = function(ctx: CanvasRenderingContext2D, time: number) {
	const path = function(d: string, fill: Paint, width = 0, stroke = ink) {
		shape(ctx, d, fill, width, stroke);
	};
	const line = function(d: string, color: string, width = 2) {
		path(d, '', width, color);
	};
	const spot = function(x: number, y: number, r: number, color: string) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(x, y, r, 0, 2 * Math.PI);
		ctx.fill();
	};
	const fade = function(top: number, bottom: number, a: string, b: string) {
		return gloss(ctx, top, bottom, a, b);
	};
	const sides = function(draw: () => void) {
		ctx.save();
		draw();
		ctx.restore();
		ctx.save();
		ctx.scale(-1, 1);
		draw();
		ctx.restore();
	};
	const detail = function(x: number, y: number, size: number, draw: () => void) {
		place(ctx, x, y, size);
		draw();
		ctx.restore();
	};
	const star = function(x: number, y: number, r: number, color = gold) {
		detail(x, y, r / 20, function() {
			path('M0-21L6-7 21-5 10 5 13 19 0 12 -13 19 -10 5 -21-5 -6-7Z', color, 3);
			path('M0-15L0 0 -14-4 -5-4Z M0 0L14-4 6 4 9 12Z', glint);
		});
	};
	const shine = function(x: number, y: number, size: number) {
		detail(x, y, size * (0.7 + 0.3 * Math.sin(time * 3 + x + y)), function() {
			path('M0-1Q.06-.09 .73 0Q.06 .09 0 1Q-.06 .09-.73 0Q-.06-.09 0-1', '#fff');
		});
	};
	const jewel = function(x: number, y: number, size: number, color: string) {
		detail(x, y, size, function() {
			path('M0-22Q11-14 15 0Q16 12 0 23Q-16 12-15 0Q-11-14 0-22Z', gold, 3);
			path('M0-15Q21 1 0 16Q-21 1 0-15Z', color, 2);
			path('M-7 0L0 12 6 3 0 5Z', '#ffffff88');
			spot(-2, -5, 3.4, '#fff');
			shine(9, 4, 11);
		});
	};
	const bloom = function(x: number, y: number, size: number) {
		detail(x, y, size, function() {
			path('M0-11C9-29 25-14 13-4C34 0 20 22 8 11C9 31-14 27-9 10C-28 20-28-7-13-5C-25-19-5-27 0-11Z', '#fff5c3', 3);
			path('M-7-12L0-3 10-11 4-1 15 4 4 5 0 15 -4 4 -15 4 -4-1Z', '#ff92a1');
			spot(0, 0, 7, '#a4383a');
			spot(0, 0, 5.5, gold);
			spot(-1, -2, 2.5, pearl);
		});
	};
	return { ctx, time, path, line, spot, fade, sides, detail, shine, jewel, bloom, star };
};
type Pen = ReturnType<typeof painter>;

const backing = function({ ctx, time, path, line, spot, fade, sides, shine, star }: Pen, dress: Dress) {
	const drift = Math.sin(time * 2);
	if (dress === 'moon') {
		ctx.rotate(.015 * drift);
		path('M-79 32Q0 57 79 32C103 214 149 320 207 394Q151 472 0 454Q-151 472-207 394C-149 320-103 214-79 32Z', fade(103, 442, '#211744', '#66208a'), 4);
		sides(function() {
			line('M84 78Q125 254 195 393Q177 420 129 433', gold, 4);
		});
		return;
	}
	sides(function() {
		if (dress === 'leaf') {
			ctx.scale(.97 + drift * .03, 1);
			path('M47 148Q103 124 157 171C197 205 182 247 151 240C112 231 108 172 47 148Z', fade(138, 242, '#4be8d6ce', '#ffeda6f2'), 4, '#265d63');
			path('M43 149C67 51 172 27 204-53C232 76 180 167 43 149Z', fade(-53, 149, '#fff6a6f4', '#4cd8eeb0'), 4, '#285470');
			path('M87 126Q187 95 199-18Q169 50 87 126Z M119 136Q180 122 193 46Q166 108 119 136Z', '#fffac593');
			line('M64 142Q179 102 204-53M119 112Q160 98 191 91M149 84L142 47M92 159Q150 181 163 235M128 182L160 175', '#298583', 2);
			line('M65 135Q95 82 152 42M134 130Q187 114 200 44M119 170Q164 182 172 209', glint, 3);
			spot(165, 123, 6, pearl);
			spot(178, 110, 3, pearl);
			spot(152, 212, 6, pearl);
			shine(188, 32, 18);
			shine(141, 98, 13);
		} else if (dress === 'rose') {
			ctx.rotate(.025 * drift);
			path('M39 160C154 204 151 315 209 368L154 351L133 400C89 352 129 221 39 160Z', fade(166, 395, '#ae103f', '#f63668'), 4);
			line('M42 172C144 213 142 285 191 354L155 342L132 383', gold, 4);
			path('M22 176C130 74 211 110 157 199Q132 230 22 176Z', '#fc4275', 4);
			path('M51 170Q169 113 151 162Q147 177 61 180', '#a71448');
			line('M111 127Q150 114 165 130', '#ffb9c2', 5);
		} else {
			ctx.rotate(.035 * drift);
			path('M48 156C128 168 140 264 207 274L165 291L182 326Q112 300 85 218Z', '#692a9a', 4);
			path('M61 167Q139 196 147 272L120 249L87 191Z', '#ee418f');
			line('M141 290L128 270M150 285L141 274', '#4ef5e4', 5);
			star(166, 272, 11);
		}
	});
};

const shoes = function({ path, line, sides, star, shine, bloom, fade, jewel }: Pen, dress: Dress) {
	const pop = dress === 'pop';
	const leaf = dress === 'leaf';
	const moon = dress === 'moon';
	const sock = pop ? '#41347a' : moon ? '#b0affe' : leaf ? '#f7ffdb' : pearl;
	const shade = pop ? '#251954' : moon ? '#806fce' : leaf ? '#a8dac1' : '#d6bcdf';
	const boot = moon ? '#42339e' : leaf ? '#0b8768' : '#db164f';
	const deep = moon ? '#1d164c' : leaf ? '#145253' : '#8a1248';
	const light = moon ? '#9683ff' : leaf ? '#48d992' : '#ff6b8b';
	sides(function() {
		path('M4 229L69 215C77 278 64 285 64 330C69 378 59 390 65 457L33 457Q34 433 26 385C18 353 29 338 16 302Z', sock, 4);
		path('M7 233L67 224L63 280L27 294L38 341Q28 367 41 416L34 416Q20 361 27 346L17 296Z', shade);
		if (pop) {
			line('M28 325L61 324M29 338L61 337', '#ff589c', 6);
			line('M37 300L43 353', '#aba0ff', 3);
			path('M24 350Q48 359 70 343L64 385L71 395L65 415L70 435L28 442L20 426L26 408L19 399Z', fade(350, 431, '#6cf4fb', '#1894d4'), 4);
			path('M24 392L37 400L66 392L47 405L63 410L63 423L27 432L35 410L24 400Z', '#1675b5');
			line('M23 364Q42 373 66 360M24 377Q44 386 65 373', pearl, 5);
			path('M24 419L51 430L67 414L77 449Q110 453 108 483Q84 501 26 490L21 473Z', '#ff3587', 4);
			path('M24 462L23 475L106 478L105 491L91 494L80 491L66 494L54 490L26 492Z', '#342455', 4);
			path('M24 466L63 469Q67 453 90 453Q108 457 108 480L23 480Z', pearl, 3);
			line('M62 429L49 448M71 439L58 456', pearl, 6);
			star(37, 444, 15);
			return;
		}
		path('M20 328Q45 316 69 323C65 365 82 376 68 438L73 451C83 454 104 467 98 484Q88 498 57 492L32 486L30 452Q38 434 26 386Z', fade(329, 490, light, boot), 4);
		path('M23 334L66 326L64 346L36 354L41 397L48 449L38 461L57 487L34 482L32 452Q40 437 28 385Z', deep);
		path('M33 477L57 486Q81 491 99 478L99 488Q87 499 56 493L46 488L34 490Z', deep, 3);
		line('M62 367Q66 392 61 422M89 471Q86 467 80 466', pearl, 4);
		line('M35 449L48 455L70 438M37 479Q71 499 96 482', gold, 4);
		if (leaf) {
			path('M21 358Q7 344 15 311Q36 314 41 335Q51 313 77 310Q79 338 64 348L39 365Z', '#51c76f', 3);
			line('M23 324L38 353Q52 331 70 322M38 357Q69 385 32 394Q30 412 55 420', '#e2ff85', 3);
			bloom(45, 354, .68);
			bloom(65, 445, .56);
		} else {
			path('M17 313Q40 321 71 309L70 332L46 349L20 337Z', pearl, 3);
			line('M21 332L45 342L67 329', gold, 4);
			jewel(46, 332, .64, boot);
			if (moon) star(53, 452, 12);
			else jewel(53, 452, .56, light);
		}
		shine(77, 465, 10);
	});
};

const roseSkirt = function({ path, line, spot, fade, sides, shine, jewel }: Pen) {
	path('M-49 172Q-96 183-169 256L-153 274Q-150 293-131 290Q-125 308-105 301Q-93 319-72 309Q-57 325-37 315Q-19 331 0 318Q19 331 37 315Q57 325 72 309Q93 319 105 301Q125 308 131 290Q150 293 153 274L169 256Q96 183 49 172Z', pearl, 4);
	path('M-54 156Q-123 175-176 252Q-150 283-111 270Q-94 301-55 288Q-29 314 0 296Q29 314 55 288Q94 301 111 270Q150 283 176 252Q123 175 54 156Z', fade(162, 300, '#fa2557', '#9f114d'), 4);
	sides(function() {
		path('M54 155Q121 169 161 223L138 226L163 247Q125 256 72 231Z', '#ec326a', 3);
		path('M32 154Q96 165 142 256Q127 282 90 277Q62 290 37 277Z', fade(164, 283, '#ff5685', '#f3245e'), 3);
		path('M44 179Q80 202 111 268Q88 259 61 267Z', '#c41a51');
		path('M97 202Q122 221 131 247L116 239L118 247Z', '#ffadb5');
		line('M137 248Q128 267 95 269M144 256L153 259', gold, 4);
		path('M28 159Q66 164 96 285Q57 309 19 275Z', '#ff7593', 3);
		path('M39 178L64 262L48 277L36 274Z', '#bf1b56');
		line('M61 283Q74 289 91 279', glint, 4);
		path('M-1 176Q36 195 57 155Q78 172 116 196C91 228 54 235-1 181Z', pearl, 3);
		path('M2 182Q54 212 107 198Q83 229 46 210Z', '#e0b9d4');
		line('M6 182Q89 234 110 197', gold, 3);
		spot(75, 224, 5, gold);
		spot(83, 231, 3, glint);
		shine(120, 253, 13);
	});
	path('M-19 169Q-48 223-54 278Q-5 326 54 278Q48 223 19 169Z', fade(164, 305, '#ec2258', '#ff6590'), 4);
	path('M-12 196L-31 269L-40 264Q-31 225-12 196M14 200Q35 241 32 273L19 268Z', '#ffb0ad');
	line('M-48 273Q0 314 48 273', gold, 5);
	jewel(0, 278, .76, '#f42762');
};

const moonSkirt = function({ path, line, spot, fade, sides, star, shine }: Pen) {
	path('M-50 161C-108 213-113 345-191 393Q-156 426-112 408Q-57 455 0 429Q57 455 112 408Q156 426 191 393C113 345 108 213 50 161Z', fade(160, 442, '#28245f', '#b481eb'), 4);
	sides(function() {
		path('M50 162Q66 264 105 401L78 392L58 428L42 422L15 179Z', '#513899');
		path('M17 198Q32 323 39 406L22 391Z', '#c5befd');
		line('M0 418Q54 441 111 397Q155 417 180 391M0 405Q59 426 110 383', glint, 4);
		path('M17 169Q40 255 108 382Q176 370 197 342Q162 309 137 256Q94 173 53 155Z', fade(171, 377, '#231860', '#49379d'), 4);
		path('M43 180Q81 281 139 357L178 347Q125 318 107 247L110 286Z', '#2e2263');
		path('M65 186Q120 247 119 276L103 260L88 255Z', '#735bc2');
		line('M28 184Q75 306 111 372Q156 367 186 342M38 185Q74 282 117 356Q144 356 173 338', gold, 3);
		line('M55 194Q136 276 188 333', '#ae9df7', 3);
		star(117, 368, 13);
		star(146, 329, 8, pearl);
		star(51, 371, 9);
		shine(129, 316, 16);
		shine(76, 249, 14);
		shine(88, 370, 12);
		for (let i = 0; i < 24; i++) {
			spot(57 + i * 3, 225 + i * 4 + Math.sin(i * 4) * 24, 1 + i % 2, '#fff8dc');
		}
	});
	path('M-43 164Q0 198 43 164L0 314Z', '#36246b', 3);
	line('M-32 174L0 290L32 174M0 314L0 411', gold, 2);
	star(0, 316, 18);
	star(0, 357, 10);
	star(0, 409, 14);
};

const leafSkirt = function({ path, line, fade, sides, shine, bloom, spot }: Pen) {
	path('M-50 156Q-151 231-145 335L-91 295L-76 346L0 293L76 346L91 295L145 335Q151 231 50 156Z', '#17575e', 4);
	path('M-42 163Q-80 180-117 271Q-98 291-64 277Q-42 306 0 294Q42 306 64 277Q98 291 117 271Q80 180 42 163Z', '#fff4b1', 4);
	sides(function() {
		path('M36 161C106 173 147 224 163 291C109 266 91 315 49 251Z', fade(169, 290, '#177e63', '#22c59e'), 4);
		path('M38 173C134 201 93 241 142 274Q99 244 57 259Z', '#137060');
		line('M63 190Q131 244 147 276M123 248L122 224M136 264L110 260', '#a0ffb4', 3);
		path('M6 165Q87 160 89 256Q95 298 117 318Q22 308 11 244Z', '#64ce6c', 4);
		path('M30 192Q75 228 72 285L39 261L62 292Q41 292 21 265Z', '#18855f');
		line('M36 190Q69 229 77 268Q84 297 101 308M76 267L80 242', '#e8f897', 4);
		path('M34 163Q94 142 144 221Q70 245 34 163Z', '#c5f46c', 3);
		line('M47 170L127 214M96 198L93 180M112 208L90 212', '#4aaf59', 3);
		bloom(89, 206, .65);
		shine(102, 231, 11);
	});
	path('M0 155Q-112 228 0 320Q112 228 0 155Z', fade(156, 320, '#309961', '#b6f868'), 4);
	path('M0 160Q-94 224 0 311Z', '#26ae6e');
	line('M0 168L0 307M-26 219L0 246L22 221M-26 247L0 274L26 247', glint, 3);
	spot(0, 293, 6, pearl);
};

const popSkirt = function({ path, line, fade, sides, star, shine }: Pen) {
	path('M-48 154L-124 259L-114 276L-70 288L-50 286L-4 296L38 291L84 292L118 273L131 265L49 154Z', '#ed2b8f', 4);
	path('M-54 159Q-98 192-150 254L-112 252L-113 260L-72 262L-68 270L-20 270L-21 277L21 277L20 270L68 270L72 262L113 260L112 252L150 254Q98 192 54 159Z', fade(159, 276, '#392674', '#8964ef'), 4);
	sides(function() {
		path('M14 165L49 266L24 264L36 260Z M31 162L95 257L72 256L80 250Z M48 166L130 249L110 248L116 244Z', '#30235c');
		path('M16 170L22 267L0 268L9 264Z M33 179L60 257L49 253Z', '#bda3ff');
		line('M0 249L21 249M33 243L69 243M82 237L114 235M123 235L129 235', '#60ffe7', 5);
	});
	path('M-48 160L-124 224L-94 221L-98 244L34 169Z', '#ff4ba4', 4);
	line('M-97 215L-47 182', '#ffb6d6', 5);
	star(-64, 205, 13);
	star(-32, 190, 9);
	shine(-74, 196, 10);
};

const roseBodice = function({ path, line, sides, shine, spot, jewel }: Pen) {
	sides(function() {
		path('M0 74Q41 73 64 87Q48 129 59 159L0 171Z', '#dc1f57');
		path('M3 91L43 81L31 124L36 159L0 167Z', '#ff7297');
		path('M33 88L54 107L46 112L43 140Z', '#951744');
		line('M36 95Q26 124 31 158M0 103L0 159', gold, 3);
		path('M-1 72Q31 45 24 12L64 25L57 65Z', '#fa4177', 3);
		line('M5 63Q35 42 33 22L53 29', pearl, 4);
		path('M6 67Q42 82 46 128L27 113L17 132Q20 95 6 67Z', '#e91f51', 3);
		path('M2 64Q58 21 58 64Q59 106 3 77Z', '#ff5580', 4);
		path('M13 70Q53 56 51 76Q47 87 13 72Z', '#ae1044');
		line('M29 55Q54 44 52 61', '#ffb6bd', 4);
	});
	path('M-57 145Q0 170 57 145L62 164L0 185L-62 164Z', gold, 4);
	line('M-53 152L0 172L53 152', glint, 3);
	jewel(0, 169, .88, '#f11766');
	path('M0 56C-22 34-45 68 0 94C45 68 22 34 0 56Z', gold, 4);
	path('M0 64C-16 44-25 70 0 85C25 70 16 44 0 64Z', '#db0847', 2);
	spot(-7, 65, 4, pearl);
	line('M3 78L11 70', '#ff8baf', 4);
	shine(17, 55, 15);
};

const moonBodice = function({ path, line, sides, star, shine, jewel }: Pen) {
	sides(function() {
		path('M0 72Q52 54 62 43Q73 74 41 110L35 148L0 177Z', '#735dc7');
		path('M0 84Q29 88 57 68L26 104L0 151Z', '#312065');
		line('M0 165Q35 137 45 98M7 139L21 96', gold, 3);
		path('M-1 78Q36 48 31 19L77 32Q44 50 39 68Q22 84-1 85Z', '#d3c3ff', 3);
		line('M4 78Q30 67 35 57L43 44', pearl, 4);
		star(33, 68, 9);
	});
	path('M-54 132Q0 164 54 132L60 163L0 184L-60 163Z', '#4c317d', 3);
	line('M-50 139L0 159L50 139M-56 159L0 178L56 159', gold, 4);
	jewel(0, 167, 1, '#67e9ed');
	star(0, 110, 10, pearl);
	path('M15 47A26 26 0 1 0 27 77A21 21 0 0 1 15 47Z', gold, 3);
	line('M-1 49Q-22 54-17 73', glint, 4);
	star(15, 59, 11, '#8efcff');
	shine(-13, 79, 13);
};

const leafBodice = function({ path, line, sides, bloom, jewel }: Pen) {
	sides(function() {
		path('M-1 150Q0 115 59 75L39 126L-1 162Z', '#7ed557', 2);
		path('M10 152L53 97L42 134L8 163Z', '#258561');
		line('M4 148L44 100M0 120L30 94', '#e8f591', 3);
		path('M-1 76Q28 49 27 14L60 28Q68 69-1 83Z', pearl, 3);
		path('M1 82Q24 48 69 45Q57 92 1 82Z', '#8add5b', 3);
		line('M9 78L53 55M31 66L48 67', '#398752', 2);
	});
	path('M-59 143L-53 131L55 146L62 166L-57 164Z', '#1f644e', 3);
	line('M-56 143Q26 161 53 154M-52 152L34 162', gold, 4);
	bloom(31, 154, .84);
	bloom(-36, 149, .59);
	jewel(0, 164, .84, '#0ed7a3');
	bloom(0, 73, 1.35);
};

const popBodice = function({ path, line, sides, star, shine, spot }: Pen) {
	sides(function() {
		path('M29 20L76 33L62 110L67 142L19 130L23 76Z', '#39e4eb', 4);
		path('M59 58L55 100L31 120L43 122L62 133L58 112L68 95Z', '#0c89b4');
		path('M5 83L29 12L67 17L41 42L52 52Z', '#ff3b98', 3);
		line('M16 66L34 23L49 23M30 94L46 84', pearl, 4);
		path('M16 129L62 126L65 145L13 144Z', '#7c42ba', 3);
		spot(25, 136, 3, gold);
	});
	path('M-14 65L12 65L1 85L16 85L-10 121L-3 95L-18 95Z', gold, 3);
	path('M-55 144L56 149L60 172L-60 163Z', '#fa2382', 4);
	line('M-54 153L-5 155M14 158L54 159', pearl, 3);
	star(0, 159, 20);
	star(37, 85, 14, '#ff3f7b');
	shine(-10, 149, 12);
};

const sleeves = function({ path, line, sides, fade, bloom, star, spot }: Pen, dress: Dress) {
	sides(function() {
		if (dress === 'rose') {
			path('M58 77C42 51 54 23 77 24C111 23 127 72 106 84Q84 95 58 77Z', fade(20, 91, '#ff8fb1', '#e7225b'), 4);
			path('M56 56Q69 71 65 46Q77 74 89 68L89 52Q104 75 110 52Q123 86 86 84L66 77Z', '#b1154c');
			path('M61 72Q79 64 108 81L105 96Q78 83 62 89Z', pearl, 3);
			line('M63 78Q85 72 106 87', gold, 4);
			line('M64 40Q71 26 86 34', pearl, 5);
			spot(96, 41, 3, pearl);
		} else if (dress === 'moon') {
			path('M57 36Q103 9 106 58L121 94L104 90L94 100L84 89L64 99L57 68Z', fade(28, 94, '#a994f5', '#544595'), 4);
			path('M56 36L105 14L102 39L119 43L110 59L84 50L61 72Z', '#493081', 4);
			line('M62 56L97 30L96 44L111 47M66 84L83 70L107 78', gold, 4);
			star(84, 57, 16);
		} else if (dress === 'leaf') {
			path('M60 76Q49 44 74 32Q109 21 120 86L103 78L96 97L75 78L64 91Z', '#38ae70', 4);
			path('M55 57C62 17 99 12 120 64Q90 52 85 74Q72 53 55 57Z', '#acf071', 4);
			line('M65 45Q85 28 109 55M86 43L86 62', '#3d9950', 3);
			bloom(65, 49, .64);
		} else {
			path('M60 41L94 26L116 66L105 90L61 74Z', '#16c5e6', 4);
			path('M55 38L99 18L112 30L94 42L108 46L93 55L69 49Z', '#ff57a7', 3);
			path('M61 63L114 79L108 97L59 82Z', '#653392', 4);
			line('M65 74L107 87M67 38L95 25', '#fff', 4);
		}
	});
};

const bodices = { rose: roseBodice, leaf: leafBodice, pop: popBodice, moon: moonBodice };
const skirts = { rose: roseSkirt, leaf: leafSkirt, pop: popSkirt, moon: moonSkirt };
const fabrics = { rose: pearl, leaf: '#1da981', pop: '#38277e', moon: '#342567' };

// Origin at the chin. Arms pass in front of the bodice, behind the sleeve caps.
export const drawDress = function(
	ctx: CanvasRenderingContext2D, dress: Dress, time: number,
	layer: 'back' | 'body' | 'sleeves', skin: string, shadow: string,
): void {
	ctx.save();
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	const pen = painter(ctx, time);
	if (layer === 'back') backing(pen, dress);
	else if (layer === 'sleeves') sleeves(pen, dress);
	else {
		shoes(pen, dress);
		ctx.save();
		ctx.translate(0, 160);
		ctx.rotate(.018 * Math.sin(time * 2 - .6));
		ctx.translate(0, -160);
		skirts[dress](pen);
		ctx.restore();
		pen.path('M-21-18L-21 14L-54 27L-39 59L0 66L39 59L54 27L21 14L21-18Z', skin, 4);
		pen.path('M-19-17L19-17L19 15L7 23L-19 12Z', shadow);
		pen.path('M-28 15Q0 47 28 15L80 31L76 73Q54 115 56 159L0 176L-56 159Q-54 115-76 73L-80 31Z', fabrics[dress], 4);
		bodices[dress](pen);
	}
	ctx.restore();
};

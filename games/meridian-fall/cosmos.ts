import {
	AdditiveBlending, BackSide, BufferGeometry, CubeCamera, DataTexture, DoubleSide, Float32BufferAttribute,
	Group, IcosahedronGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh,
	Object3D, Points, RepeatWrapping, RingGeometry, Scene, ShaderMaterial, SphereGeometry, Vector3,
	WebGLCubeRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from 'three';

// Positions are slopes on the sky, relative to the initial -Z view. The third
// coordinate gives a globe's radius as a fraction of its distance.
type Triple = readonly [number, number, number];
interface Sector {
	gas: number;
	dust: number;
	surface: number;
	air: number;
	world: Triple;
	moon: Triple;
	sun: Triple;
	tilt: number;
	rings?: number;
	terrain: 'sea' | 'stone' | 'bands' | 'lava';
	belt?: boolean;
}

const home: Sector = {
	gas: 0x128bb5, dust: 0x6383ff, surface: 0x488db0, air: 0x46bbff,
	world: [.56, .37, .203], moon: [.131, .23, .034], sun: [-.62, .35, -.75],
	tilt: -.28, rings: .12, terrain: 'sea',
};
const sectors: readonly Sector[] = [
	home,
	{
		gas: 0x2078c6, dust: 0xec8f44, surface: 0x427ac9, air: 0x89d9ff,
		world: [-.48,.21,.188], moon: [-.125,.12,.03], sun: [.52,.135,-.92],
		tilt: .32, rings: .27, terrain: 'bands',
	},
	{
		gas: 0xb94d2a, dust: 0x89345c, surface: 0xc36339, air: 0xfda461,
		world: [.54,-.24,.337], moon: [-.45,.135,.094], sun: [-.92,.28,-.65],
		tilt: -.37, terrain: 'stone', belt: true,
	},
	{
		gas: 0x209b86, dust: 0x3263c4, surface: 0x60b485, air: 0x5fe8dd,
		world: [.235,.32,.202], moon: [-.22,-.15,.042], sun: [-.8,.23,.32],
		tilt: .05, terrain: 'sea',
	},
	{
		gas: 0x8448c9, dust: 0xec6479, surface: 0x997d9e, air: 0xe794f7,
		world: [-.307,.07,.127], moon: [-.515,.203,.094], sun: [.58,.295,-1],
		tilt: .57, terrain: 'stone',
	},
	{
		gas: 0xbb7c3e, dust: 0x7d4e8d, surface: 0xbb7027, air: 0xffbd73,
		world: [.47,.1,.23], moon: [.04,.18,.038], sun: [-.72,.36,-.45],
		tilt: -.46, rings: .37, terrain: 'bands',
	},
	{
		gas: 0x365ddb, dust: 0x28b7d2, surface: 0x95c0cf, air: 0x8fbaff,
		world: [-.46,-.37,.354], moon: [.31,.22,.062], sun: [.187,.27,-1],
		tilt: -.24, terrain: 'stone', belt: true,
	},
	{
		gas: 0xb9223c, dust: 0xb05314, surface: 0x9f4833, air: 0xfa5536,
		world: [-.37,.131,.228], moon: [.44,.03,.051], sun: [.71,-.42,-.35],
		tilt: .43, terrain: 'lava', belt: true,
	},
	{
		gas: 0x4537b2, dust: 0x0fbbaa, surface: 0x405888, air: 0x60e8ff,
		world: [.148,.24,.153], moon: [-.46,-.17,.063], sun: [.177,.21,-1],
		tilt: -.51, rings: .164, terrain: 'stone',
	},
	{
		gas: 0x1495ca, dust: 0xf79d41, surface: 0x649b83, air: 0x57c7ff,
		world: [-.29,-.363,.328], moon: [.52,.18,.06], sun: [.69,.38,-.62],
		tilt: .17, terrain: 'sea',
	},
];

// Pack four independent scales into one tile. Domain warping, planet weather
// and terrain can then use mipmapped texture lookups even at grazing angles.
const makeNoise = function (random: () => number) {
	const size = 512;
	const data = new Uint8Array(size * size * 4);
	const smooth = function (x: number) { return x * x * (3 - 2 * x); };
	for (const [channel, count] of [8, 19, 47, 118].entries()) {
		const cells = Float32Array.from({ length: count * count }, random);
		const value = function (col: number, row: number) {
			return cells[(col % count) + (row % count) * count] ?? 0;
		};
		for (let y = 0; y < size; y++) {
			const v = count * y / size, row = Math.floor(v), dy = smooth(v - row);
			for (let x = 0; x < size; x++) {
				const u = count * x / size, col = Math.floor(u), dx = smooth(u - col);
				const top = MathUtils.lerp(value(col,row), value(col+1,row), dx);
				const bottom = MathUtils.lerp(value(col,row+1), value(col+1,row+1), dx);
				data[(x + y * size) * 4 + channel] = MathUtils.lerp(top,bottom,dy) * 255;
			}
		}
	}
	const map = new DataTexture(data, size, size);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.magFilter = LinearFilter;
	map.minFilter = LinearMipmapLinearFilter;
	map.generateMipmaps = map.needsUpdate = true;
	return map;
};

const vertexShader = `
	varying vec3 local, worldNormal, eye;
	void main() {
		local = position;
		worldNormal = mat3(modelMatrix) * normal;
		eye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
		gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
	}
`;

// The sky palette is authored in display space like the HUD. All these
// shaders are self-lit and independent of the tactical lighting rig.
const backdrop = `
	varying vec3 local, worldNormal, eye;
	uniform sampler2D field;
	uniform vec3 sun, air, axis;
	uniform float sector;
	float sampleField(vec2 uv) {
		return dot(texture2D(field, uv) - .5, vec4(.51, .277, .143, .07));
	}
`;

const skyShader = backdrop + `
	uniform vec3 gas, dust;
	void main() {
		vec3 d = normalize(local);
		// A twisted band around the unit sphere. Using direction rather than
		// spherical UVs keeps the pole and the view astern seamless.
		float y = d.y - d.x * .42 - d.z * .122;
		y += .32 * sin(sector * 1.9) * d.x + .106 * sin(3.8 * d.x + 1.37 * d.z + sector);
		vec2 p = vec2(d.x + d.z * .53, y * 1.4) + .131 * sector;
		vec2 curl = texture2D(field, p * .38).rg - .5;
		p += .17 * curl;
		vec2 ripple = texture2D(field, p * 1.76).gb - .5;
		p += ripple * .019;
		float fine = sampleField(p * 8.) + .38 * sampleField(p * 36.);
		float coarse = sampleField(p * 1.47) + fine * .47;
		float ridge = y + curl.x * .24 + curl.y * .085 + coarse * .143;
		float scatter = exp(-abs(ridge) * 5.8);
		float thread = exp(-abs(ridge - .066 * fine) * 27.);
		float density = max(0., .81 + 1.6 * coarse + .4 * curl.x);
		float veil = exp(-31. * abs(ridge + .044 + .082 * coarse - .049 * fine));
		float dye = smoothstep(-.12,.56, -.56 * d.x + .24*d.z + coarse + .22*sin(sector));
		vec3 rgb = vec3(.011,.019,.048);
		vec3 nebula = mix(gas, dust, dye);
		float mask = sector < .5 ? smoothstep(-.58,.26,d.x) : .92;
		rgb += nebula * (.035 + .028*coarse + .069 * scatter);
		rgb += (nebula * .83 + vec3(.006,.012,.081)) * density * mask
			* (.48 * scatter + .49 * thread) * (1. - .93 * veil);
		rgb += dust * max(0.,fine + .2) * .27 * exp(-5.*abs(ridge+.38));
		rgb += (nebula + .35) * mask * density * density * thread * .114;
		// Stellar corona including the eclipsed star in sector eight.
		float star = distance(d, sun);
		float flare = sector == 8. ? abs(star - .136) : star;
		vec3 flareColor = sector == 8. ? air : vec3(1.,.64,.38);
		float shine = .32 * exp(-7.*flare) + .59 * exp(-31.*flare) + 1.2*exp(-91.*flare);
		shine += .32 * exp(-384.*abs(d.y-sun.y)-7.*star);
		rgb += flareColor * shine + vec3(1.,.94,.86) * (1.-smoothstep(.009,.012,star));
		gl_FragColor = vec4(rgb,1.);
	}
`;

// The menu can move the planet when the viewport changes. Keep its airglow
// outside the baked sky so a resize never has to repaint the cube.
const haloShader = backdrop + `
	uniform samplerCube mist;
	uniform float radius;
	void main() {
		vec3 d = normalize(local);
		vec3 rgb = textureCube(mist,d).rgb;
		float edge = max(0., length(cross(d,axis)) / radius - 1.);
		float day = smoothstep(-.44,.72,dot(d-axis, sun)/max(.001,distance(d,axis)));
		rgb += air * (.17+.85*day) * (.49*exp(-59.*edge)+.22*exp(-9.*edge))
			* step(0.,dot(d,axis));
		gl_FragColor = vec4(rgb,1.);
	}
`;

const planetShader = backdrop + `
	uniform vec3 tint;
	uniform float terrain;
	void main() {
		vec3 p = normalize(local), n = normalize(worldNormal);
		float view = max(0.,dot(n,normalize(eye)));
		float light = dot(n,sun);
		vec2 uv = p.xy + vec2(.46,-.36) * p.z + .116 * sector;
		vec2 wind = texture2D(field, uv * .74).rg - .5;
		vec2 land = uv + .11*wind;
		float relief = sampleField(land * 1.48) + .48*sampleField(land*6.21) + wind.x*.63;
		float grit = sampleField(uv*26.);
		vec3 albedo = tint * (.63 + .92*relief + .28*grit);
		vec3 emission = vec3(0.);
		if (terrain == 0.) {
			// Sea, continental shelves and glints along the inhabited coast.
			float elevation = relief + grit*.15;
			float continent = smoothstep(.028,.053,elevation);
			vec3 sea = vec3(.026,.083,.238) + vec3(.01,.087,.115)*smoothstep(-.2,.031,elevation);
			float glint = max(0.,dot(reflect(-sun,n),normalize(eye)));
			sea += vec3(.49,.69,.95) * pow(glint,29.);
			albedo = mix(sea,albedo,continent);
			vec2 cloud = uv + wind * .185;
			float storm = sampleField(cloud*3.6) + .57*sampleField(cloud*11.) + .31*grit;
			float ice = smoothstep(.77,.898,abs(p.y)+relief*.13);
			float clouds = smoothstep(.023,.345,storm);
			albedo = mix(albedo,vec3(.85,.93,1.),max(ice,clouds));
			float city = texture2D(field,land*4.).a;
			emission = vec3(1.,.638,.241)*smoothstep(.69,.93,city) * (1.-clouds)
				* exp(-26.*abs(elevation-.072)) * (1.-smoothstep(-.16,.12,light));
		} else if (terrain == 1.) {
			float latitude = p.y + .021 * relief + .017*sin(p.x*8.+wind.x);
			vec2 jet = vec2(p.x+.13*p.z,latitude*8.);
			float storm = sampleField(jet) + sampleField(jet*2.93) * .51;
			float stripe = .19*sin(latitude*49.) + .071*sin(latitude*196.) + .67*storm;
			albedo = mix(tint*(.77+stripe),vec3(.91,.92,.94),smoothstep(-.16,.57,stripe));
		} else if (terrain == 2.) {
			float fault = abs(relief + grit*.11);
			emission = vec3(1.,.273,.05) * (exp(-fault*94.)+.176*exp(-fault*19.));
		}
		float day = smoothstep(-.31,.32,light);
		vec3 rgb = vec3(.009,.013,.038) + albedo * (.062 + .85 * sqrt(max(0.,light+.023)));
		rgb += emission;
		float rim = 1.-view;
		float haze = .048*day + (.18+.82*day) * (.53*pow(rim,2.6) + .8*pow(rim,12.));
		rgb += air * haze + vec3(.71,.86,1.) * day * pow(rim,16.);
		gl_FragColor = vec4(rgb,1.);
	}
`;

const ringShader = backdrop + `
	uniform mat4 modelMatrix;
	void main() {
		float r = length(local);
		vec3 offset = mat3(modelMatrix) * local / length(modelMatrix[0].xyz);
		float shadow = step(dot(offset,sun),0.) * (1. - smoothstep(.94,1.01,length(cross(offset,sun))));
		// Fade the fine strands as they turn edge-on to avoid a moiré pattern.
		float span = max(.001, fwidth(r));
		float ripple = texture2D(field,vec2(r*1.87,.17)).g;
		ripple += .23*sin(r*176.) * (1.-smoothstep(.007,.023,span));
		float strand = .5 + .44*sin(r*43.) * (1.-smoothstep(.024,.093,span));
		float alpha = (.08+.17*strand+.4*ripple) * smoothstep(1.13,1.31,r) * (1.-smoothstep(1.86,2.05,r));
		alpha *= smoothstep(.033-span,.033+span,abs(r-1.61));
		alpha *= smoothstep(.012-span,.012+span,abs(r-1.783));
		vec3 rgb = mix(air,vec3(.97,.854,.69),.38+.31*strand) * (1. - .88*shadow);
		gl_FragColor = vec4(rgb,alpha);
	}
`;

const makeStars = function (random: () => number) {
	const positions: number[] = [];
	const magnitudes: number[] = [];
	for (let i = 0; i < 19200; i++) {
		const y = random() * 2 - 1, angle = random() * Math.PI * 2;
		const r = Math.sqrt(1 - y*y);
		positions.push(r * Math.cos(angle), y, r * Math.sin(angle));
		magnitudes.push(random() ** 5, random());
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geometry.setAttribute('magnitude', new Float32BufferAttribute(magnitudes, 2));
	const stars = new Points(geometry, new ShaderMaterial({
		transparent: true, blending: AdditiveBlending, depthWrite: false,
		vertexShader: `
			attribute vec2 magnitude;
			varying vec3 tint;
			varying float size;
			void main() {
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
				float power = magnitude.x;
				size = 1.51 + power * 2. + 21. * smoothstep(.831,1.,power);
				gl_PointSize = size;
				tint = mix(vec3(.46,.75,1.),vec3(1.,.74,.49),pow(magnitude.y,3.))
					* (.28 + power * .94);
			}
		`,
		fragmentShader: `
			varying float size;
			varying vec3 tint;
			void main() {
				vec2 p = abs(gl_PointCoord-.5)*size;
				float r = length(p);
				float strength = smoothstep(3.,24.,size);
				float core = exp(-r*r*mix(1.66,.59,strength));
				float rays = exp(-min(p.x,p.y)*2.8-r*.26) * strength;
				float glow = strength * exp(-r*.379) * .39;
				gl_FragColor = vec4(tint,core+rays+glow);
			}
		`,
	}));
	stars.scale.setScalar(9230);
	stars.renderOrder = -2;
	return stars;
};

const makeDebris = function (random: () => number, sun: Vector3) {
	const rocks = new InstancedMesh(new IcosahedronGeometry(1, 1), new ShaderMaterial({
		uniforms: { sun: { value: sun } },
		vertexShader: `
			varying vec3 point;
			void main() {
				vec3 crag = position * (1. + .25*sin(21.*position.y+6.*position.z));
				vec4 pos = instanceMatrix * vec4(crag,1.);
				point = mat3(modelMatrix) * pos.xyz;
				gl_Position = projectionMatrix * modelViewMatrix * pos;
			}
		`,
		fragmentShader: `
			uniform vec3 sun;
			varying vec3 point;
			void main() {
				vec3 n = normalize(cross(dFdx(point),dFdy(point)));
				float light = max(0.,dot(n,sun));
				gl_FragColor = vec4(vec3(.026,.033,.062)+vec3(.37,.31,.29)*light,1.);
			}
		`,
	}), 187);
	const pose = new Object3D();
	for (let i = 0; i < rocks.count; i++) {
		const angle = Math.PI * 2 * random(), r = 3150 + 740 * random();
		pose.position.set(r * Math.cos(angle), (random() - .5) * 880, r * Math.sin(angle));
		pose.rotation.set(random()*6,random()*6,random()*6);
		const radius = 5 + random() ** 5 * 57;
		pose.scale.set(radius, radius * (.54 + random()*.48), radius * (.63 + random()));
		pose.updateMatrix();
		rocks.setMatrixAt(i, pose.matrix);
	}
	return rocks;
};

const pigment = function (rgb: number) {
	return new Vector3(rgb >> 16, (rgb >> 8) & 255, rgb & 255).divideScalar(255);
};

export const createCosmos = function (scene: Scene, renderer: WebGLRenderer) {
	let seed = 179;
	const random = function () {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	const root = new Group();
	const field = makeNoise(random);
	const sun = new Vector3(), axis = new Vector3();
	const shared = {
		field: { value: field }, sun: { value: sun }, axis: { value: axis },
		sector: { value: 0 }, air: { value: pigment(home.air) },
	};
	const sky = {
		...shared, radius: { value: home.world[2] }, gas: { value: pigment(home.gas) },
		dust: { value: pigment(home.dust) },
	};
	const surface = { ...shared, tint: { value: pigment(home.surface) }, terrain: { value: 0 } };
	const satellite = {
		...shared, tint: { value: pigment(0x8f8c94) }, air: { value: pigment(0x253042) },
		terrain: { value: 3 },
	};
	// Reuse a single render target across missions. Only sector changes
	// require generating the nebula. The stars stay at native resolution.
	const atlas = new WebGLCubeRenderTarget(768, { depthBuffer: false });
	const capture = new CubeCamera(1,10000,atlas);
	const source = new Scene();
	const sphere = new SphereGeometry(9590,32,16);
	const clouds = new ShaderMaterial({
		vertexShader, fragmentShader: skyShader, side: BackSide, uniforms: sky, depthWrite: false,
	});
	source.add(new Mesh(sphere, clouds));
	const vault = new Mesh(sphere, new ShaderMaterial({
		vertexShader, fragmentShader: haloShader, side: BackSide, depthWrite: false,
		uniforms: { ...sky, mist: { value: atlas.texture } },
	}));
	const globe = new Mesh(new SphereGeometry(1,112,72), new ShaderMaterial({
		vertexShader, fragmentShader: planetShader, uniforms: surface,
	}));
	const moon = new Mesh(new SphereGeometry(1,64,40), new ShaderMaterial({
		vertexShader, fragmentShader: planetShader, uniforms: satellite,
	}));
	const ring = new Mesh(new RingGeometry(1.13,2.05,192).rotateX(-Math.PI/2), new ShaderMaterial({
		vertexShader, fragmentShader: ringShader, uniforms: shared,
		side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
	}));
	ring.renderOrder = -1;
	const stars = makeStars(random);
	const rocks = makeDebris(random, sun);
	root.renderOrder = -10;
	root.add(vault, stars, globe, ring, moon, rocks);
	scene.add(root);

	let system = home;
	let baked: Sector | undefined;
	const restore = function () { baked = undefined; };
	renderer.domElement.addEventListener('webglcontextrestored', restore);
	const align = function (xScale: number) {
		const [x, y, radius] = system.world;
		const [mx, my, mr] = system.moon;
		axis.set(x * xScale,y,-1).normalize();
		globe.position.copy(axis).multiplyScalar(5760);
		globe.scale.setScalar(radius * 5760);
		ring.position.copy(globe.position);
		ring.scale.copy(globe.scale);
		moon.position.set(mx * xScale,my,-1).setLength(4180);
		moon.scale.setScalar(mr * 4180);
	};
	const setSector = function (sector: number) {
		system = sectors[sector] ?? home;
		shared.sector.value = sector;
		shared.air.value.copy(pigment(system.air));
		sun.set(...system.sun).normalize();
		sky.radius.value = system.world[2];
		sky.gas.value.copy(pigment(system.gas));
		sky.dust.value.copy(pigment(system.dust));
		surface.tint.value.copy(pigment(system.surface));
		surface.terrain.value = { sea: 0, bands: 1, lava: 2, stone: 3 }[system.terrain];
		ring.visible = system.rings !== undefined;
		ring.rotation.set(system.rings ?? 0, 0, system.tilt, 'ZXY');
		globe.rotation.copy(ring.rotation);
		moon.rotation.z = -system.tilt;
		stars.rotation.y = sector * .85;
		rocks.visible = system.belt ?? false;
		rocks.rotation.z = system.tilt;
		align(1);
	};
	setSector(0);
	return {
		setSector,
		update(camera: PerspectiveCamera, time: number) {
			if (baked !== system) {
				capture.update(renderer, source);
				baked = system;
			}
			root.position.copy(camera.position);
			if (system === home) align(Math.min(1, camera.aspect / 1.64));
			globe.rotation.y = time * .005;
			moon.rotation.y = time * .009;
			rocks.rotation.y = time * .002;
		},
		dispose() {
			renderer.domElement.removeEventListener('webglcontextrestored', restore);
			root.removeFromParent();
			for (const part of [vault,stars,globe,ring,moon,rocks]) {
				part.material.dispose();
				part.geometry.dispose();
			}
			rocks.dispose();
			clouds.dispose();
			atlas.dispose();
			field.dispose();
		},
	};
};

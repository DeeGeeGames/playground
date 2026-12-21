import {
	AdditiveBlending, BackSide, BufferGeometry, Color, CubeCamera, DataTexture, DoubleSide, Float32BufferAttribute,
	Group, LinearFilter, LinearMipmapLinearFilter, Mesh, Points, RepeatWrapping, RingGeometry,
	Scene, ShaderMaterial, SphereGeometry, WebGLCubeRenderTarget, type WebGLRenderer,
} from 'three';
import type { Sector } from './sectors';
import type { Site } from './model';

// Bake the brush texture once. The four channels hold progressively finer,
// seamless octaves. Clouds and striations use different combinations of them.
const brushMap = function (random: () => number) {
	const size = 512;
	const data = new Uint8Array(size * size * 4);
	const ease = function (t: number) { return t*t*(3 - 2*t); };
	for (const [channel, cells] of [8, 16, 42, 108].entries()) {
		const lattice = Float32Array.from({length: cells * cells}, random);
		const at = function (x: number, y: number) {
			return lattice[(y % cells) * cells + x % cells] ?? 0;
		};
		for (let y = 0; y < size; y++) {
			const v = y * cells / size, j = Math.floor(v), b = ease(v - j);
			for (let x = 0; x < size; x++) {
				const u = x * cells / size, i = Math.floor(u), a = ease(u - i);
				const top = at(i,j)*(1-a) + at(i+1,j)*a;
				const base = at(i,j+1)*(1-a) + at(i+1,j+1)*a;
				data[(y*size+x)*4+channel] = (top*(1-b)+base*b)*255;
			}
		}
	}
	const tex = new DataTexture(data, size, size);
	tex.wrapS = tex.wrapT = RepeatWrapping;
	tex.magFilter = LinearFilter;
	tex.minFilter = LinearMipmapLinearFilter;
	tex.generateMipmaps = true;
	tex.needsUpdate = true;
	return tex;
};

const vertexShader = `
	varying vec3 local, normalWorld, toEye;
	void main() {
		vec4 world = modelMatrix * vec4(position, 1.);
		local = position;
		normalWorld = mat3(modelMatrix) * normal;
		toEye = cameraPosition - world.xyz;
		gl_Position = projectionMatrix * viewMatrix * world;
	}
`;
const light = `
	varying vec3 local, normalWorld, toEye;
	const vec3 sun = normalize(vec3(.56,.16,-1.));
	uniform sampler2D brush;
	float noiseAt(vec2 p) {
		return dot(texture2D(brush,p)-.5,vec4(.48,.28,.16,.08));
	}
	float cut(float edge, float x) {
		float feather = max(.0001, fwidth(x)*.6);
		return smoothstep(edge-feather,edge+feather,x);
	}
`;

const skyShader = light + `
	uniform float climate;
	void main() {
		vec3 d = normalize(local);
		// Warp the dust lane on the unit sphere to avoid a seam behind the ship.
		float arm = d.y - .22*d.x + .12*d.z + .11*sin(3.*d.x+d.z);
		vec2 p = vec2(d.x + d.z*.61, arm*1.57);
		float curl = noiseAt(d.zy*.55+p*.26);
		p.y += .24*curl;
		vec2 turbulent = texture2D(brush, p*.76).rg-.5;
		p += .066*turbulent;
		float grain = noiseAt(p*4.2) + .42*noiseAt(p*14.);
		float billow = noiseAt(p*1.18) + .46*grain;
		float cloud = exp(-4.5*abs(arm+.34*curl))*(.78+billow);
		float dust = smoothstep(.17,.78,cloud);
		float west = smoothstep(-.92,.15, d.x-.55*d.z);
		float hot = smoothstep(-.05,.92,dot(d,sun));
		vec3 top = mix(vec3(.029,.075,.15),vec3(.085,.048,.166),west);
		vec3 rgb = top + vec3(.028,.055,.096)*(.54+curl)*max(0.,1.-abs(d.y));
		vec3 haze = mix(vec3(.01,.4,.45),vec3(.39,.11,.31),west);
		haze = mix(haze,vec3(.76,.245,.135), hot*.76);
		rgb += (dust*.46+cloud*.58) * haze;
		float edge = arm + .25*curl + .087*billow;
		rgb += mix(vec3(.09,.25,.37),vec3(.39,.22,.105),hot) * exp(-20.*abs(edge)) * (.72+grain);
		// Rifts across the bright core and a high-altitude cirrus counterstroke.
		float veil = abs(edge-.033 + .055*grain + .08*billow);
		rgb *= 1. - .65*exp(-23.*veil-.9*abs(d.x));
		rgb += vec3(.18,.14,.25)*smoothstep(.13,.63,billow+.13)*exp(-3.*abs(arm+.44));
		float radius = distance(sun,d);
		vec3 fire = vec3(1.,.58,.21);
		rgb += fire*(.33*exp(-4.2*radius) + .79*exp(-17.*radius));
		rgb += vec3(1.,.87,.53)*.35*exp(-42.*radius);
		rgb += fire*.23*exp(-220.*abs(d.y-sun.y)-5.*radius);
		if (climate < 2.) rgb = mix(rgb,vec3(1.,.99,.82),1.-cut(.034,radius));
		if (climate == 1.) {
			// Vertical curtains of polar light cross the ice belt on both sides.
			float longitude = d.x+.57*d.z;
			float fold = .085*sin(9.*longitude + 2.*d.z) + .17*noiseAt(vec2(longitude*1.6,.27));
			float ray = noiseAt(vec2(longitude*3.,d.y*.05))+.5*noiseAt(vec2(longitude*11.,.3));
			float arc = d.y + .055 + fold;
			rgb = rgb.bgr * vec3(.42,.79,1.45) + vec3(.003,.03,.095);
			rgb += vec3(.06,.82,.64)*exp(-abs(arc)*(arc>0.?7.:50.))*(.6+ray);
			rgb += vec3(.36,.18,.86)*exp(-20.*abs(arc-.19))*(.64+ray);
			rgb += vec3(.25,.64,1.) * exp(-9.*abs(d.y+.31));
		}
		if (climate == 2.) {
			// A black sun with a ragged white-hot limb and a gravitational arc.
			float r = length(d - normalize(vec3(.32,.05,-1.)));
			float blaze = abs(r-.163);
			float ring = abs(d.y+.065*d.x-.05);
			rgb = rgb*vec3(1.35,.38,.8) + vec3(.085,.008,.048);
			rgb += vec3(1.,.23,.04)*exp(-blaze*6.)*(.8+billow*1.4);
			rgb += vec3(1.,.61,.18)*(exp(-blaze*70.)*1.5+exp(-ring*120.-r*2.));
			rgb += vec3(.92,.74,.33)*exp(-abs(r-.162)*350.);
			rgb = mix(vec3(.041,.012,.083)+vec3(.44,.018,.02)*exp(-blaze*29.),rgb,cut(.157,r));
		}
		gl_FragColor = vec4(rgb,1.);
	}
`;

const stars = function (random: () => number, sector: Sector) {
	const positions: number[] = [];
	const brightness: number[] = [];
	for (let i=0; i<12500; i++) {
		const y = 2*random()-1, a = random()*2*Math.PI;
		const r = Math.sqrt(1-y*y);
		const x = r*Math.cos(a), z = r*Math.sin(a);
		if (sector === 'Cinder Crown' && Math.hypot(x-.304,y-.048,z+.951)<.16) continue;
		positions.push(x, y, z);
		brightness.push(random() ** 4);
	}
	const batch = new BufferGeometry();
	batch.setAttribute('position',new Float32BufferAttribute(positions,3));
	batch.setAttribute('power',new Float32BufferAttribute(brightness,1));
	return new Points(batch, new ShaderMaterial({
		transparent: true, depthWrite: false, blending: AdditiveBlending,
		vertexShader: `
			attribute float power;
			varying float size;
			varying vec3 tint;
			void main() {
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position*42000.,1.);
				size = 1.4 + power * 2. + smoothstep(.90,1.,power)*11.;
				tint = mix(vec3(.59,.8,1.),vec3(1.,.81,.52),.5+position.x*.5) * (.34+power*.71);
				gl_PointSize = size;
			}
		`,
		fragmentShader: `
			varying float size;
			varying vec3 tint;
			void main() {
				vec2 v = abs(gl_PointCoord-.5) * size;
				float r = length(v);
				float core = exp(-r*r*1.36);
				float rays = max(0.,1.-min(v.x,v.y)*2.)*max(0.,1.-r*2./size);
				gl_FragColor = vec4(tint,core+rays*.68);
			}
		`,
	}));
};

const planetShader = light + `
	uniform vec3 dye;
	uniform float region;
	void main() {
		vec3 p = normalize(local);
		vec3 n = normalize(normalWorld);
		float facing = max(0.,dot(n,normalize(toEye)));
		float day = dot(sun,n);
		vec2 uv = p.xy + p.z*vec2(.32,.56);
		float eddy = noiseAt(uv*.72+region) + .36*noiseAt(p.zy*1.85);
		float wind = p.y + .045*eddy + .014*sin(p.x*7.+eddy*7.);
		vec2 windMap = vec2(p.x+p.z*.42,wind*6.);
		float turbulence = noiseAt(windMap) + .47*noiseAt(windMap*3.3);
		float bands = .61*sin(wind*25.+region*11.) + .19*sin(wind*101.) + turbulence * 1.8;
		vec3 ivory = vec3(1.,.82,.54);
		vec3 surface = dye*(.53 + .19*cut(-.5,bands) + .24*cut(.05,bands));
		surface = mix(surface,ivory,.38*cut(.72,bands)+.29*cut(1.15,bands));
		if (region > .5) {
			float shelf = .56*eddy + .43*noiseAt(uv*2.9) + .09*noiseAt(uv*9.);
			vec3 sea = vec3(.012,.064,.14);
			surface = mix(sea,dye,cut(-.03,shelf));
			surface = mix(surface,ivory,cut(.18,shelf)*.56);
			surface = mix(surface,vec3(.79,.91,1.),.81*cut(.88,abs(wind)+.26*eddy));
			surface = mix(surface,vec3(.83,.96,1.),.62*cut(.33,turbulence+eddy*.6));
		}
		vec3 night = vec3(.011,.014,.053) + surface * vec3(.065,.043,.09);
		vec3 outColor = mix(night,surface*.31+vec3(.051,.018,.05),cut(-.08,day));
		outColor = mix(outColor,surface*.71,cut(.15,day));
		outColor = mix(outColor,surface*.96+ivory*.06,cut(.61,day));
		float rim = pow(1.-facing,3.);
		vec3 sky = mix(vec3(.16,.18,.47),vec3(.97,.78,.45),smoothstep(-.38,.62,day));
		outColor += sky*(.27*rim + .82*pow(rim,6.));
		gl_FragColor = vec4(outColor,1.);
		#include <colorspace_fragment>
	}
`;

const ringShader = light + `
	uniform mat4 modelMatrix;
	uniform vec3 dye;
	void main() {
		float r = length(local);
		float stop = sin(r*59.)*.6+.22*sin(r*247.)+.15*sin(r*401.);
		float alpha = .3+.23*stop+.21*cut(-.2,stop);
		alpha += .19*cut(1.45,r);
		alpha *= 1.-cut(1.37,r)+cut(1.424,r);
		alpha *= 1.-cut(1.676,r)+cut(1.704,r);
		vec3 light = mix(dye,vec3(1.,.84,.66),.33+stop*.22);
		vec3 pos = (mat3(modelMatrix)*local)/length(modelMatrix[0].xyz);
		if(dot(pos,sun)<0. && length(cross(pos,sun))<1.) light *= vec3(.11,.15,.29);
		gl_FragColor = vec4(light,alpha);
		#include <colorspace_fragment>
	}
`;

export const createSky = function (group: Group, sites: readonly Site[], random: () => number, renderer: WebGLRenderer, sector: Sector) {
	const brush = { value: brushMap(random) };
	const sky = new Group();
	// The nebula never moves relative to the star field. Paint it into six
	// faces once, leaving the stars sharp at the display's own resolution.
	const atlas = new WebGLCubeRenderTarget(768, { depthBuffer: false });
	const source = new Scene();
	const ink = new ShaderMaterial({
		side: BackSide, uniforms: { brush, climate: { value: sector === 'Rim' ? 0 : sector === 'Frostline' ? 1 : 2 } }, vertexShader, fragmentShader: skyShader, depthWrite: false,
	});
	const shape = new SphereGeometry(46000,24,16);
	source.add(new Mesh(shape,ink));
	new CubeCamera(1,80000,atlas).update(renderer,source);
	ink.dispose();
	const dome = new Mesh(shape, new ShaderMaterial({
		side: BackSide, uniforms: { nebula: { value: atlas.texture } }, vertexShader, depthWrite: false,
		fragmentShader: `
			uniform samplerCube nebula;
			varying vec3 local;
			void main() { gl_FragColor = textureCube(nebula,local); }
		`,
	}));
	dome.renderOrder = -1;
	const lights = stars(random, sector);
	lights.frustumCulled = false;
	sky.add(dome,lights);
	group.add(sky);

	const worlds = sites.filter(s => s.kind === 'planet').map(function (site, i) {
		const radius = sector === 'Frostline' ? 4370 : sector === 'Cinder Crown' ? 3600 : i ? 2250 : 3180;
		const system = new Group();
		// Also leave room below the lowest flight deck for the chase camera.
		system.position.set(site.x,-radius-1240,site.z);
		system.rotation.z = i === 0 ? .43 : -.19;
		const dye = { value: new Color(site.color) };
		const globe = new Mesh(new SphereGeometry(1,84,52), new ShaderMaterial({
			uniforms: { brush, dye, region: { value: sector === 'Rim' ? i : 1 } }, vertexShader, fragmentShader: planetShader,
		}));
		globe.scale.setScalar(radius);
		system.add(globe);
		if (i !== 1 && sector !== 'Frostline') {
			const ring = new Mesh(new RingGeometry(1.18,1.76,144).rotateX(-Math.PI/2), new ShaderMaterial({
				uniforms: { dye }, vertexShader, fragmentShader: ringShader, transparent: true, depthWrite: false, side: DoubleSide,
			}));
			ring.scale.setScalar(radius);
			system.add(ring);
		}
		group.add(system);
		return globe;
	});
	return {
		update(x: number, y: number, z: number, time: number) {
			sky.position.set(x,y,z);
			for (const world of worlds) world.rotation.y = time*.0013;
		},
		dispose() {
			brush.value.dispose();
			atlas.dispose();
		},
	};
};

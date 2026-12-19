import { Color, ShaderMaterial, Vector2 } from 'three';

// World-locked swells under a broken column of reflected sunlight. Colors
// are specified in display space, matching the painted backdrops.
const fragmentShader = `
varying vec2 sea;
varying float rainScale;
uniform float t;
uniform float limit;
uniform vec2 eye;
uniform vec3 deep;
uniform vec3 shelf;
uniform vec3 sky;
uniform vec3 sun;
uniform float wind;
uniform bool shower;

vec3 grain(vec2 p) {
	vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
	h += dot(h, h.yzx + 33.33);
	return fract((h.xxy + h.yzz) * h.zyx);
}

// Evaluate all four corners together before interpolating the height.
float noise(vec2 p) {
	vec2 f = fract(p);
	f = f*f*(3.0-2.0*f);
	vec4 corners = floor(p).xyxy + vec4(0.,0.,1.,1.);
	vec4 hash = fract(corners.xzxz*.1031 + corners.yyww*.13787);
	hash *= hash + 31.32;
	hash = fract(hash * (hash + 1.83));
	return mix(mix(hash.x,hash.y,f.x),mix(hash.z,hash.w,f.x),f.y);
}

// Tapered, slightly curved highlights and the darker face below each crest.
vec3 stroke(vec2 uv, float time) {
	uv.x += floor(uv.y) * .492;
	vec3 r = grain(floor(uv));
	vec2 q = fract(uv) - .5;
	q.x += (r.x-.5)*.125;
	q.y += (r.y-.5)*.354 + q.x*((r.z-.5)*.21-(r.y-.5)*q.x*.76);
	float phase = abs(fract(time + r.z) - .5) * 2.;
	float tip = abs(q.x) * (1.33 + 1.14*r.z) + q.x*(r.x-.5)*.25;
	float blade = abs(q.y) * (2.12+1.7*r.x) + tip + q.y*.46;
	float wake = abs(q.y-.067) * 2.42 + tip;
	float bed = clamp((.52 - blade)*6.,0.,1.);
	float gleam = clamp((.377 - blade)*6.,0.,1.) * max(0.,1.9*phase-.9);
	return vec3(bed, gleam, clamp((.502 - wake)*4.,0.,1.));
}

// A drop changes its landing point only after the previous ring has faded.
float rain(vec2 uv) {
	vec3 r = grain(floor(uv));
	float cycle = t*.59+r.x;
	vec2 d = fract(uv) - .5 + (fract(r.yz + floor(cycle)*vec2(.33,.69)) - .5) * .64;
	d.y *= 1.26;
	float age = fract(cycle)*3.;
	float ring = abs(length(d)-.146*age);
	return (1.-smoothstep(.004,.021,ring)) * (1.-smoothstep(.17,1.,age));
}

void main() {
	vec2 view = sea-eye;
	vec2 p = vec2(sea.x, sea.y + sea.x * (.065+.16*wind));
	float time = t*(.33+.2*wind);
	float depth = noise(sea * .049 - vec2(.023,.011)*t);
	float swell = noise(p*vec2(.11,.26) + vec2(.092,-.37)*time);
	vec2 w = p + vec2(swell*.82,swell*(.79+.49*wind)-time*.67);
	float facets = noise(w*vec2(.305,1.27));
	vec3 brush = stroke((w+vec2(.131,.102)*facets)*vec2(.226,.944),time*.57);
	vec3 ripple = stroke((w+vec2(-time,.179*facets))*vec2(.58,2.26),time*.91);

	float band = .62*swell + .38*facets;
	vec3 c = mix(deep,shelf,smoothstep(.06,.95,.695*depth+.305*band-.003*view.y));
	c *= .89+.089*smoothstep(.33,.36,band)+.075*smoothstep(.53,.56,band);
	float ridges = smoothstep(.37,.78,facets);
	c *= 1.-.122*brush.z-.084*ripple.z;
	c = mix(c,sky,.052*facets+.082*smoothstep(.55,.56,facets)+(.185*brush.x+.162*ripple.x)*(.26+ridges));

	// Sweep the reflection across the surface as the camera follows the tug.
	float ray = (view.x+(shower ? -15. : 10.-wind*20.))*.148 + (swell-.5)*.5 + .018*view.y;
	float glow = 1./(1.+ray*ray*3.4);
	c = mix(c,sun,glow*(.056+.091*facets+.29*brush.x+.174*ripple.x+.14*wind*ridges));
	float sparkle = (brush.y+ripple.y)*smoothstep(.46,.81,facets+.18*glow);
	c = mix(c,sun,min(1.,(.44+1.3*glow)*sparkle));
	if(shower) c = mix(c,sky,rain(sea*rainScale)*.49);

	float edge = length(sea)-limit;
	c = mix(c,deep*.36,smoothstep(.0,1.8,edge)*.79);
	if(abs(edge)<.11 && fract(atan(sea.x,sea.y)*limit*.54)>.26) c=mix(c,vec3(1.,.84,.46),.78);
	gl_FragColor=vec4(c,1.);
}
`;

const colors = [
	['#04385f', '#049998', '#87e1d6', '#fff3c5'],
	['#161e42', '#7f4764', '#f88a62', '#ffcd6f'],
	['#051538', '#1b547a', '#61aec7', '#96e5ff'],
	['#043756', '#0c9c99', '#87ddca', '#fff7bf'],
];

export const ocean = function () {
	const uniforms = {
		t: { value: 0 }, limit: { value: 999 }, eye: { value: new Vector2() },
		wind: { value: 0 }, shower: { value: false },
		deep: { value: new Color() }, shelf: { value: new Color() },
		sky: { value: new Color() }, sun: { value: new Color() },
	};
	const material = new ShaderMaterial({
		uniforms,
		vertexShader: `
			varying vec2 sea;
			varying float rainScale;
			void main(){
				// Keep raindrops small in the close-up at the dock.
				rainScale = clamp(3.55*projectionMatrix[0][0],.238,.61);
				vec4 world=modelMatrix*vec4(position,1.);
				sea=world.xz;
				gl_Position=projectionMatrix*viewMatrix*world;
			}`,
		fragmentShader,
	});
	let last = -1;
	return {
		material,
		update(time: number, x: number, y: number, region: number, limit: number) {
			uniforms.t.value = time;
			uniforms.eye.value.set(x, y);
			uniforms.limit.value = limit;
			if (last === region) return;
			last = region;
			uniforms.wind.value = region === 1 ? 1 : region === 2 ? -0.66 : 0;
			uniforms.shower.value = region === 2;
			const palette = colors[region];
			if (palette) {
				[uniforms.deep, uniforms.shelf, uniforms.sky, uniforms.sun].forEach((u, i) => {
					u.value.set(palette[i] ?? '#ffffff').convertLinearToSRGB();
				});
			}
		},
	};
};

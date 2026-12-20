import * as THREE from 'three';

// Three layers of scalloped cumulus, sampled as a slowly moving panorama.
export const makeSky = function(random: () => number) {
	const canvas = document.createElement('canvas');
	canvas.width = 4096;
	canvas.height = 1024;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing canvas context');
	const sky = ctx.createLinearGradient(0, 0, 0, 1024);
	sky.addColorStop(0, '#123665');
	sky.addColorStop(0.52, '#007eaf');
	sky.addColorStop(0.80, '#099cbd');
	sky.addColorStop(0.92, '#7dd8de');
	sky.addColorStop(1, '#ffd7aa');
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, 4096, 1024);
	for (let i = 0; i < 170; i++) {
		const x = random() * 4096, y = 400 + random() * 560;
		ctx.fillStyle = '#f8ffeb38';
		ctx.beginPath();
		ctx.ellipse(x, y, 20 + random() * 180, random() * 4, 0, 0, Math.PI * 2);
		ctx.fill();
	}
	for (let i = 0; i < 33; i++) {
		const x = random() * 4096, y = 640 + random() * 365;
		const size = 24 + random() ** 2 * 130;
		const tufts = Array.from({ length: 36 }, function() {
			const t = random() * 2 - 1;
			const r = (0.06 + random() * 0.28) * size;
			return { dx: t * size * 1.4, dy: (1 - Math.abs(t)) * random() * size * 0.63, r };
		});
		for (const offset of [-4096, 0, 4096]) {
			if (x + offset < -400 || x + offset > 4496) continue;
			for (const [layer, shade] of ['#fff9df', '#d6ece2', '#b4dcdc'].entries()) {
				ctx.fillStyle = shade;
				ctx.beginPath();
				for (const { dx, dy, r } of tufts) {
					const cx = x + dx + offset + layer * r * 0.25;
					const cy = y - dy * (1 - layer * 0.36);
					const ry = r * (1 - layer * 0.35);
					ctx.moveTo(cx, cy);
					ctx.ellipse(cx, cy, r * 1.4, ry, 0, 0, Math.PI * 2);
				}
				ctx.fill();
			}
		}
	}
	const map = new THREE.CanvasTexture(canvas);
	map.wrapS = THREE.RepeatWrapping;
	const drift = { value: 0 };
	const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
		side: THREE.BackSide, depthWrite: false,
		uniforms: { clouds: { value: map }, drift },
		vertexShader: `
			varying vec3 ray;
			varying vec2 coord;
			void main() {
				coord = uv;
				ray = position;
				gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
			}`,
		fragmentShader: `
			varying vec3 ray;
			varying vec2 coord;
			uniform sampler2D clouds;
			uniform float drift;
			void main() {
				vec3 view = normalize(ray);
				vec2 lookup = vec2(coord.x + drift, 2. * coord.y - 1.);
				vec3 sky = texture2D(clouds, lookup).rgb;
				sky = mix(vec3(1., .84, .67), sky, smoothstep(.0, .15, view.y));
				float d = distance(view, normalize(vec3(-.54, .39, -.78)));
				sky += vec3(1., .59, .16) * (.45 * exp(-5. * d) + .42 * exp(-15. * d));
				sky = mix(sky, vec3(1., 1., .92), 1. - smoothstep(.065, .068, d));
				gl_FragColor = vec4(sky, 1.);
			}`,
	}));
	skyMesh.frustumCulled = false;
	skyMesh.renderOrder = 10;
	return {
		mesh: skyMesh,
		advance(dt: number) {
			drift.value += dt * 0.0007;
		},
		dispose() { map.dispose(); },
	};
};

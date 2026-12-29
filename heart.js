

const HEART_SOURCE_SCALE = 2.0;

function field(x, y, z) {
  const a = x * x + 2.25 * y * y + z * z - 1;
  return a * a * a - x * x * z * z * z - 0.1125 * y * y * z * z * z;
}
function gradient(x, y, z) {
  const a = x * x + 2.25 * y * y + z * z - 1;
  return new THREE.Vector3(
    6 * x * a * a - 2 * x * z * z * z,
    6 * 2.25 * y * a * a - 0.225 * y * z * z * z,
    6 * z * a * a - 3 * x * x * z * z - 0.3375 * y * y * z * z
  );
}
function radiusFor(dir) {
  let hi = 0.5;
  while (field(dir.x * hi, dir.y * hi, dir.z * hi) < 0 && hi < 6) hi *= 1.6;
  let lo = 0;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) * 0.5;
    if (field(dir.x * mid, dir.y * mid, dir.z * mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}
function heartSpaceToWorld(v) { return new THREE.Vector3(v.x, v.z, -v.y); }

function sampleHeartSurface(dir) {
  const r = radiusFor(dir);
  const p = dir.clone().multiplyScalar(r);
  const n = gradient(p.x, p.y, p.z).normalize();
  return { point: heartSpaceToWorld(p), normal: heartSpaceToWorld(n).normalize() };
}

function buildHeartGeometry(thetaSteps = 64, phiSteps = 112) {
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  const deep = new THREE.Color('#7a0b22');
  const mid = new THREE.Color('#d82458');
  const light = new THREE.Color('#ff7aa6');
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); };
  for (let i = 0; i <= thetaSteps; i++) {
    const theta = (i / thetaSteps) * Math.PI;
    for (let j = 0; j <= phiSteps; j++) {
      const phi = (j / phiSteps) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta));
      const r = radiusFor(dir);
      const p = dir.clone().multiplyScalar(r);
      const n = gradient(p.x, p.y, p.z).normalize();
      const wPoint = heartSpaceToWorld(p);
      const wNormal = heartSpaceToWorld(n).normalize();
      positions.push(wPoint.x, wPoint.y, wPoint.z);
      normals.push(wNormal.x, wNormal.y, wNormal.z);
      const t = clamp01((wPoint.y + 1.05) / 2.1);
      const c = deep.clone().lerp(mid, smooth(t * 1.15)).lerp(light, smooth((t - 0.55) * 2.2));
      colors.push(c.r, c.g, c.b);
      uvs.push(j / phiSteps, i / thetaSteps);
    }
  }
  const stride = phiSteps + 1;
  for (let i = 0; i < thetaSteps; i++) {
    for (let j = 0; j < phiSteps; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function sampleHeart(dir) {
  let hi = 0.5;
  const fieldFn = field;
  while (fieldFn(dir.x * hi, dir.y * hi, dir.z * hi) < 0 && hi < 6) hi *= 1.6;
  let lo = 0;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) * 0.5;
    if (fieldFn(dir.x * mid, dir.y * mid, dir.z * mid) < 0) lo = mid;
    else hi = mid;
  }
  const r = (lo + hi) * 0.5;
  const p = dir.clone().multiplyScalar(r);
  const grad = (x, y, z) => {
    const a = x * x + 2.25 * y * y + z * z - 1;
    return new THREE.Vector3(6 * x * a * a - 2 * x * z * z * z, 6 * 2.25 * y * a * a - 0.225 * y * z * z * z, 6 * z * a * a - 3 * x * x * z * z - 0.3375 * y * y * z * z);
  };
  const n = grad(p.x, p.y, p.z).normalize();
  return { point: new THREE.Vector3(p.x, p.z, -p.y), normal: new THREE.Vector3(n.x, n.z, -n.y).normalize() };
}

class HeartScene {
  constructor(renderer) {
    this.group = new THREE.Group();
    this.pulseGroup = new THREE.Group();
    this.group.add(this.pulseGroup);

    const geo = buildHeartGeometry();
    this.material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      emissive: new THREE.Color('#3a0413'),
      emissiveIntensity: 0.6,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0,
      depthWrite: true,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.pulseGroup.add(this.mesh);

    this.shellMaterials = [];
    this.shellMeshes = [];
    const shellColors = ['#ff4d8d', '#ffb36b'];
    const scales = [1.035, 1.10];
    const powers = [2.4, 3.2];
    for (let i = 0; i < 2; i++) {
      const shellGeo = geo.clone();
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(shellColors[i]) },
          uIntensity: { value: i === 0 ? 1.1 : 0.6 },
          uOpacity: { value: 0 },
          uPower: { value: powers[i] },
        },
        vertexShader: `varying vec3 vNormal; varying vec3 vView; void main(){ vNormal=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vView=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uIntensity; uniform float uOpacity; uniform float uPower; varying vec3 vNormal; varying vec3 vView; void main(){ float f=clamp(dot(normalize(vNormal),normalize(vView)),0.0,1.0); float rim=pow(1.0-f,uPower); vec3 col=uColor*rim*uIntensity; gl_FragColor=vec4(col,rim*uOpacity); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      });
      this.shellMaterials.push(mat);
      const shell = new THREE.Mesh(shellGeo, mat);
      shell.scale.setScalar(scales[i]);
      this.pulseGroup.add(shell);
      this.shellMeshes.push(shell);
    }

    this.light = new THREE.PointLight(new THREE.Color('#ff4f8b'), 0, 12, 2);
    this.light.position.set(0, 0, 0);
    this.pulseGroup.add(this.light);
  }

  beatScale(time, t1, t2) {
    const weight = smoothstep(0.3, 1.0, t1) * (1 - smoothstep(0.2, 0.8, t2));
    const period = 0.95;
    const x = (time % period) / period;
    const g = (c, w) => Math.exp(-Math.pow((x - c) / w, 2));
    const wave = g(0.10, 0.055) + 0.6 * g(0.30, 0.065);
    return 1 + 0.035 * weight * wave;
  }

  update(state) {
    const { t1, t2, time } = state;
    const appear = smoothstep(0.35, 1.0, t1);
    const fadeOut = 1 - smoothstep(0.25, 0.82, t2);
    const opacity = appear * fadeOut;
    const shrink = smoothstep(0.0, 0.88, t2);
    const scaleBase = 0.82 + 0.18 * appear;
    const scaleShrink = lerp(1, 0.22, shrink);
    const pulse = this.beatScale(time, t1, t2);

    this.pulseGroup.visible = opacity > 0.001;
    this.mesh.visible = opacity > 0.001;
    this.material.opacity = opacity;
    this.material.depthWrite = opacity > 0.55;
    this.pulseGroup.scale.setScalar(HEART_SOURCE_SCALE * scaleBase * scaleShrink * pulse);

    const warm = smoothstep(0.5, 1.0, t2);
    this.material.emissiveIntensity = lerp(0.6, 1.6, warm);
    this.material.emissive.lerpColors(new THREE.Color('#3a0413'), new THREE.Color('#ff7a3c'), warm);

    const shellOpacity = opacity * (0.65 + 0.15 * (1 - shrink));
    for (let i = 0; i < this.shellMaterials.length; i++) {
      this.shellMaterials[i].uniforms.uOpacity.value = shellOpacity;
      this.shellMeshes[i].visible = opacity > 0.001;
    }
    this.shellMaterials[0].uniforms.uColor.value.lerpColors(new THREE.Color('#ff4d8d'), new THREE.Color('#ffb36b'), warm);

    this.light.intensity = lerp(0, 18, appear * fadeOut) + warm * 6;
    this.light.color.lerpColors(new THREE.Color('#ff4f8b'), new THREE.Color('#ffb36b'), warm);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    for (const m of this.shellMaterials) m.dispose();
    for (const s of this.shellMeshes) s.geometry.dispose();
  }
}

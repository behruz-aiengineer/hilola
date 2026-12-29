

const PETAL_LAYERS = [
  { name:'outer', count:8, length:2.75, halfWidth:0.95, cup:0.62, curve:0.34, tiltClosed:0.12, tiltOpen:1.42, azimuthOffset:0.0, openStart:0.06, openEnd:0.82, colors:{base:'#5e071a',mid:'#b3123d',tip:'#ff7098'} },
  { name:'middle', count:7, length:2.35, halfWidth:0.82, cup:0.62, curve:0.36, tiltClosed:0.04, tiltOpen:1.14, azimuthOffset:0.42, openStart:0.14, openEnd:0.88, colors:{base:'#520616',mid:'#a50f36',tip:'#ff8aac'} },
  { name:'inner', count:6, length:1.85, halfWidth:0.66, cup:0.65, curve:0.38, tiltClosed:-0.06, tiltOpen:0.84, azimuthOffset:0.15, openStart:0.22, openEnd:0.93, colors:{base:'#4a0513',mid:'#c21a45',tip:'#ffa7c4'} },
  { name:'core', count:5, length:1.25, halfWidth:0.46, cup:0.68, curve:0.42, tiltClosed:-0.22, tiltOpen:0.52, azimuthOffset:0.55, openStart:0.30, openEnd:0.97, colors:{base:'#43040f',mid:'#d92b5a',tip:'#ffc2d6'} },
];

function petalPoint(spec, u, v, out) {
  const w = spec.halfWidth * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.8))), 0.7);
  const x = v * w;
  const y = u * spec.length;
  const z = -spec.cup * v * v * w - spec.curve * spec.length * Math.pow(u, 2.2);
  if (out) { out.set(x,y,z); return out; }
  return new THREE.Vector3(x,y,z);
}
function petalNormal(spec, u, v) {
  const du = 0.0015, dv = 0.0015;
  const p00 = petalPoint(spec, u, v);
  const pu = petalPoint(spec, Math.min(1,u+du), v);
  const pv = petalPoint(spec, u, Math.min(1,v+dv));
  const duVec = pu.clone().sub(p00);
  const dvVec = pv.clone().sub(p00);
  const n = duVec.cross(dvVec);
  if (n.lengthSq() < 1e-12) return new THREE.Vector3(0,0,1);
  return n.normalize();
}
function petalFrame(spec, u, v) {
  const position = petalPoint(spec, u, v);
  const normal = petalNormal(spec, u, v);
  const du = 0.002;
  const along = petalPoint(spec, Math.min(1,u+du), v).sub(petalPoint(spec, Math.max(0,u-du), v)).normalize();
  const across = petalPoint(spec, u, Math.min(1,v+du)).sub(petalPoint(spec, u, Math.max(-1,v-du))).normalize();
  const n = normal.clone();
  const a = across.clone().sub(n.clone().multiplyScalar(across.dot(n))).normalize();
  const b = n.clone().cross(a).normalize();
  return { position, normal: n, across: a, along: b };
}
function buildPetalGeometry(spec, nu = 22, nv = 10) {
  const base = new THREE.Color(spec.colors.base);
  const mid = new THREE.Color(spec.colors.mid);
  const tip = new THREE.Color(spec.colors.tip);
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  const p0 = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      petalPoint(spec, u, v, p0);
      positions.push(p0.x, p0.y, p0.z);
      const n = petalNormal(spec, u, v);
      normals.push(n.x, n.y, n.z);
      const c = base.clone().lerp(mid, Math.min(1, u / 0.55));
      c.lerp(tip, Math.max(0, (u - 0.5) / 0.5));
      const edgeDark = 1 - 0.12 * (1 - Math.abs(v));
      c.multiplyScalar(edgeDark);
      colors.push(c.r, c.g, c.b);
      uvs.push(u, (v + 1) * 0.5);
    }
  }
  const stride = nv + 1;
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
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

class FlowerScene {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.petals = [];
    const rand = seededRandom(90210);
    for (const layer of PETAL_LAYERS) {
      const geo = buildPetalGeometry(layer);
      const mat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.08,
        clearcoat: 0.7,
        clearcoatRoughness: 0.3,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#3d0413'),
        emissiveIntensity: 0.32,
        transparent: false,
        envMapIntensity: 0.85,
      });
      for (let i = 0; i < layer.count; i++) {
        const azimuth = (i / layer.count) * Math.PI * 2 + layer.azimuthOffset;
        const azGroup = new THREE.Group();
        const tiltGroup = new THREE.Group();
        azGroup.add(tiltGroup);
        const mesh = new THREE.Mesh(geo, mat);
        tiltGroup.add(mesh);
        const seed = rand() * 1000;
        const sizeMul = 0.94 + rand() * 0.12;
        const tiltClosed = layer.tiltClosed + (rand() - 0.5) * 0.12;
        const tiltOpen = layer.tiltOpen + (rand() - 0.5) * 0.18;
        const runtime = { layer, azimuthGroup: azGroup, tiltGroup, mesh, material: mat, seed, sizeMul, openStart: layer.openStart, openEnd: layer.openEnd, tiltClosed, tiltOpen, azimuth };
        this.petals.push(runtime);
        azGroup.rotation.y = azimuth;
        tiltGroup.rotation.x = tiltClosed;
        mesh.scale.setScalar(sizeMul);
        this.group.add(azGroup);
      }
    }

    // center sphere
    const sphereGeo = new THREE.SphereGeometry(0.34, 32, 24);
    this.centerMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffd58a'),
      emissive: new THREE.Color('#ff7a2f'),
      emissiveIntensity: 1.7,
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: 0,
    });
    this.centerSphere = new THREE.Mesh(sphereGeo, this.centerMaterial);
    this.centerSphere.scale.setScalar(0.05);
    this.group.add(this.centerSphere);

    // glow sprite
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128; glowCanvas.height = 128;
    const ctx = glowCanvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 230, 190, 1)');
    grad.addColorStop(0.35, 'rgba(255, 140, 180, 0.6)');
    grad.addColorStop(1, 'rgba(255, 92, 138, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.encoding = THREE.sRGBEncoding;
    this.glowMaterial = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color('#ffb3cc'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.glowSprite = new THREE.Sprite(this.glowMaterial);
    this.glowSprite.scale.set(2.6, 2.6, 1);
    this.group.add(this.glowSprite);

    // stamens
    this.stamenCount = 30;
    this.filamentGeom = new THREE.CylinderGeometry(0.006, 0.011, 1, 5);
    this.tipGeom = new THREE.SphereGeometry(0.032, 8, 6);
    const filamentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffd27a'), emissive: new THREE.Color('#ff9d3c'), emissiveIntensity: 1.4, roughness: 0.5, metalness: 0.15, transparent: true, opacity: 0 });
    const tipMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffb3cc'), emissive: new THREE.Color('#ff5c8a'), emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0 });
    this.stamenFilaments = new THREE.InstancedMesh(this.filamentGeom, filamentMat, this.stamenCount);
    this.stamenTips = new THREE.InstancedMesh(this.tipGeom, tipMat, this.stamenCount);
    this.stamenFilaments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.stamenTips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.stamenFilaments);
    this.group.add(this.stamenTips);

    const r = seededRandom(777);
    this.stamenSeeds = []; this.filamentLengths = []; this.filamentTilts = []; this.filamentAzimuths = [];
    for (let i = 0; i < this.stamenCount; i++) {
      this.stamenSeeds.push(r() * 1000);
      this.filamentLengths.push(0.55 + r() * 0.4);
      this.filamentTilts.push(0.5 + r() * 0.65);
      this.filamentAzimuths.push((i / this.stamenCount) * Math.PI * 2 + (r() - 0.5) * 0.4);
    }

    this.centerLight = new THREE.PointLight(new THREE.Color('#ffb36b'), 0, 10, 2);
    this.centerLight.position.set(0, 0.2, 0);
    this.group.add(this.centerLight);
  }

  update(t2, time) {
    const appear = smoothstep(0.0, 1.0, t2);
    this.group.visible = t2 > 0.001;
    for (const p of this.petals) {
      const open = smoothstep(p.openStart, p.openEnd, t2);
      const openEased = easeInOutCubic(open);
      const tilt = lerp(p.tiltClosed, p.tiltOpen, openEased);
      const sway = 0.035 * openEased * Math.sin(time * 0.7 + p.seed * 0.01);
      p.tiltGroup.rotation.x = tilt + sway;
      p.azimuthGroup.rotation.y = p.azimuth + 0.02 * openEased * Math.sin(time * 0.5 + p.seed * 0.02);
      p.mesh.rotation.z = 0.03 * openEased * Math.sin(time * 0.6 + p.seed * 0.03);
      const size = lerp(0.12, 1, easeInOutCubic(open)) * p.sizeMul;
      p.mesh.scale.setScalar(size);
      p.material.emissiveIntensity = lerp(0.18, 0.34, openEased);
    }
    const centerScale = lerp(0.05, 1, easeInOutCubic(smoothstep(0.15, 0.6, t2)));
    this.centerSphere.scale.setScalar(centerScale);
    this.centerMaterial.opacity = smoothstep(0.15, 0.55, t2);
    this.centerMaterial.emissiveIntensity = lerp(0.6, 1.8, appear);
    this.glowMaterial.opacity = smoothstep(0.12, 0.5, t2) * 0.85;
    const glowScale = lerp(1.6, 2.6, appear);
    this.glowSprite.scale.set(glowScale, glowScale, 1);

    const filamentMat = this.stamenFilaments.material;
    const tipMat = this.stamenTips.material;
    filamentMat.opacity = smoothstep(0.2, 0.6, t2);
    tipMat.opacity = smoothstep(0.25, 0.65, t2);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    for (let i = 0; i < this.stamenCount; i++) {
      const open = smoothstep(0.2, 0.9, t2);
      const len = this.filamentLengths[i] * lerp(0.15, 1, open);
      const tilt = this.filamentTilts[i] * lerp(0.2, 1, easeInOutCubic(open));
      const az = this.filamentAzimuths[i];
      pos.set(Math.sin(az) * 0.22, 0.05, Math.cos(az) * 0.22);
      q.setFromEuler(new THREE.Euler(tilt, az, 0, 'YXZ'));
      m.compose(pos, q, new THREE.Vector3(0.85, len, 0.85));
      this.stamenFilaments.setMatrixAt(i, m);
      const tipPos = pos.clone().add(new THREE.Vector3(Math.sin(az) * Math.sin(tilt) * len, Math.cos(tilt) * len, Math.cos(az) * Math.sin(tilt) * len));
      m.compose(tipPos, q, new THREE.Vector3(1, 1, 1));
      this.stamenTips.setMatrixAt(i, m);
    }
    this.stamenFilaments.instanceMatrix.needsUpdate = true;
    this.stamenTips.instanceMatrix.needsUpdate = true;
    this.centerLight.intensity = lerp(0, 9, smoothstep(0.2, 0.7, t2));
  }

  getWordTarget(rng, mode, outPos, outQuat) {
    if (mode === 'petal') {
      const r = rng();
      const layerIdx = r < 0.35 ? 0 : r < 0.65 ? 1 : r < 0.85 ? 2 : 3;
      const layer = PETAL_LAYERS[layerIdx];
      const petalIndex = Math.floor(rng() * layer.count);
      const azimuth = (petalIndex / layer.count) * Math.PI * 2 + layer.azimuthOffset;
      const tilt = layer.tiltOpen;
      const u = 0.32 + rng() * 0.55;
      const v = (rng() * 2 - 1) * 0.55;
      const frame = petalFrame(layer, u, v);
      const m = new THREE.Matrix4().makeRotationY(azimuth).multiply(new THREE.Matrix4().makeRotationX(tilt));
      const pos = frame.position.clone().applyMatrix4(m);
      const n = frame.normal.clone().applyMatrix4(m).normalize();
      pos.add(n.clone().multiplyScalar(0.035));
      outPos.copy(pos);
      const across = frame.across.clone().applyMatrix4(m).normalize();
      const along = frame.along.clone().applyMatrix4(m).normalize();
      const mb = new THREE.Matrix4().makeBasis(across, along, n);
      outQuat.setFromRotationMatrix(mb);
      const petalFullWidth = layer.halfWidth * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.7) * 2;
      const height = Math.max(0.18, Math.min(0.4, petalFullWidth * 0.38));
      return { height };
    }
    if (mode === 'orbit') {
      const angle = rng() * Math.PI * 2;
      const radius = 3.3 + rng() * 1.0;
      const y = -1.4 + rng() * 3.0;
      outPos.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const n = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const x = new THREE.Vector3().crossVectors(up, n).normalize();
      const yy = n.clone().cross(x).normalize();
      const mb = new THREE.Matrix4().makeBasis(x, yy, n);
      outQuat.setFromRotationMatrix(mb);
      return { height: 0.34 + rng() * 0.08 };
    }
    const angle = rng() * Math.PI * 2;
    const radius = 0.9 + rng() * 0.9;
    const y = 0.5 + rng() * 0.9;
    outPos.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const n = radial.clone().multiplyScalar(0.65).add(new THREE.Vector3(0, 0.75, 0)).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, n).normalize();
    const yy = n.clone().cross(x).normalize();
    const mb = new THREE.Matrix4().makeBasis(x, yy, n);
    outQuat.setFromRotationMatrix(mb);
    return { height: 0.3 + rng() * 0.08 };
  }

  dispose() {
    const geos = new Set();
    for (const p of this.petals) { p.material.dispose(); geos.add(p.mesh.geometry); }
    for (const g of geos) g.dispose();
    this.centerSphere.geometry.dispose();
    this.centerMaterial.dispose();
    this.glowMaterial.map && this.glowMaterial.map.dispose();
    this.glowMaterial.dispose();
    this.filamentGeom.dispose();
    this.tipGeom.dispose();
    this.stamenFilaments.material.dispose();
    this.stamenTips.material.dispose();
  }
}






async function loadTranslations() { return TRANSLATIONS; }
function setTranslations(data) { TRANSLATIONS = data || TRANSLATIONS; }

class WordUniverse {
  constructor(scene, quality, flowerScene) {
    this.scene = scene;
    this.quality = quality;
    this.flowerScene = flowerScene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.words = [];
    this.scatterPositions = [];
    this.heartPositions = [];
    this.flowerTargets = [];
    this._rng = seededRandom(12345);
    this._build();
  }

  _build() {
    const data = TRANSLATIONS || [];
    const multiplier = this.quality.wordMultiplier || 1;
    const maxWords = Math.min(data.length, Math.round(data.length * multiplier));
    // pick subset evenly
    const step = data.length / maxWords;
    const chosen = [];
    for (let i = 0; i < maxWords; i++) chosen.push(data[Math.floor(i * step)]);

    const heartDirs = [];
    // precompute heart sample directions
    for (let i = 0; i < chosen.length; i++) {
      const r1 = this._rng(), r2 = this._rng(), r3 = this._rng();
      const theta = r1 * Math.PI;
      const phi = r2 * Math.PI * 2;
      const dir = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta));
      heartDirs.push(dir);
    }

    for (let i = 0; i < chosen.length; i++) {
      const entry = chosen[i];
      const phrase = renderPhraseCanvas(entry.text, entry.native, entry.script, entry.dir, 0.85);
      const tex = createTextTexture(phrase);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const geo = new THREE.PlaneGeometry(phrase.canvas.width / 120, phrase.canvas.height / 120);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.entry = entry;

      // scatter pos
      const r = this._rng();
      const r2 = this._rng();
      const r3 = this._rng();
      const radius = 4 + r * 8;
      const theta = r2 * Math.PI * 2;
      const phi = Math.acos(2 * r3 - 1);
      const scatter = new THREE.Vector3(radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi) * 0.6, radius * Math.sin(phi) * Math.sin(theta));

      // heart pos
      const hs = sampleHeart(heartDirs[i]);
      const heartPos = hs.point.clone().multiplyScalar(1.05);
      const heartQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), hs.normal);

      // flower target computed lazily later; placeholder
      const flowerPos = new THREE.Vector3();
      const flowerQuat = new THREE.Quaternion();
      const flowerHeight = 0.3;

      const word = {
        mesh, entry,
        scatterPos: scatter,
        heartPos, heartQuat,
        flowerPos, flowerQuat, flowerHeight,
        currentPos: scatter.clone(),
        currentQuat: new THREE.Quaternion(),
        currentScale: 1,
        targetScale: 1,
        seed: this._rng() * 1000,
      };
      word.currentQuat.copy(heartQuat); // placeholder
      this.words.push(word);
      this.group.add(mesh);
      mesh.position.copy(scatter);
    }

    // compute flower targets now that flower scene exists
    this._computeFlowerTargets();
  }

  _computeFlowerTargets() {
    const rng = seededRandom(4242);
    for (const w of this.words) {
      const modeRoll = rng();
      const mode = modeRoll < 0.55 ? 'petal' : modeRoll < 0.82 ? 'orbit' : 'center';
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      let height = 0.3;
      if (mode === 'petal') {
        const res = this.flowerScene.getWordTarget(rng, 'petal', pos, quat);
        height = res.height;
      } else if (mode === 'orbit') {
        const res = this.flowerScene.getWordTarget(rng, 'orbit', pos, quat);
        height = res.height;
      } else {
        const res = this.flowerScene.getWordTarget(rng, 'center', pos, quat);
        height = res.height;
      }
      w.flowerPos.copy(pos);
      w.flowerQuat.copy(quat);
      w.flowerHeight = height;
    }
  }

  update(state) {
    const { t1, t2, time, progress } = state;
    const scatterToHeart = smoothstep(0.0, 1.0, t1);
    const heartToFlower = smoothstep(0.0, 1.0, t2);
    // blend scatter -> heart -> flower
    for (let i = 0; i < this.words.length; i++) {
      const w = this.words[i];
      const mesh = w.mesh;
      // base target position: scatter -> heart -> flower
      let pos = w.scatterPos.clone();
      if (scatterToHeart > 0) {
        pos.lerp(w.heartPos, scatterToHeart);
      }
      if (heartToFlower > 0) {
        pos.lerp(w.flowerPos, heartToFlower);
      }
      // orbit drift in flower stage
      const drift = (1 - heartToFlower) * 0 + heartToFlower * 0.0;
      mesh.position.copy(pos);

      // rotation
      const q = w.heartQuat.clone().slerp(w.heartQuat, 0);
      // scatter: face camera-ish; heart: normal; flower: petal normal
      let targetQuat = w.heartQuat.clone();
      if (scatterToHeart < 1) {
        // face outward from origin in scatter
        const n = w.scatterPos.clone().normalize();
        const up = new THREE.Vector3(0,1,0);
        const x = new THREE.Vector3().crossVectors(up, n).normalize();
        const yy = n.clone().cross(x).normalize();
        const mb = new THREE.Matrix4().makeBasis(x, yy, n);
        const scatterQuat = new THREE.Quaternion().setFromRotationMatrix(mb);
        targetQuat = scatterQuat.clone().slerp(w.heartQuat, scatterToHeart);
      }
      targetQuat = targetQuat.slerp(w.flowerQuat, heartToFlower);
      mesh.quaternion.slerp(targetQuat, 0.12);

      // scale
      const baseScale = lerp(1.0, 0.75, scatterToHeart) * lerp(1, 0.85, heartToFlower);
      // height-based plane scale: width proportional to height*aspect; use height
      const phraseAspect = w.mesh.geometry.parameters.width / w.mesh.geometry.parameters.height;
      const h = lerp(0.28, 0.22, scatterToHeart) * lerp(1, w.flowerHeight / 0.28, heartToFlower);
      const width = h * phraseAspect;
      mesh.scale.set(width, h, 1);

      // opacity
      mesh.material.opacity = Math.min(1, 0.5 + 0.4 * (1 - heartToFlower * 0.4));

      // gentle float
      const floatAmp = lerp(0.18, 0.04, scatterToHeart) * (1 - heartToFlower * 0.6);
      mesh.position.y += Math.sin(time * 0.8 + w.seed) * floatAmp * 0.05;
    }
    // group rotation
    this.group.rotation.y = time * (0.08 + 0.05 * (1 - t1));
  }

  dispose() {
    for (const w of this.words) {
      w.mesh.geometry.dispose();
      w.mesh.material.map && w.mesh.material.map.dispose();
      w.mesh.material.dispose();
    }
  }
}







class SceneManager {
  constructor(container, quality) {
    this.container = container;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: quality.msaa > 1, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(quality.pixelRatio);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0205, 0.028);

    this.camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 300);
    this.camera.position.set(0, 0.5, 9.2);

    // lights
    const amb = new THREE.AmbientLight(new THREE.Color('#3a1220'), 0.5);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(new THREE.Color('#ffd0e0'), 0.9);
    dir.position.set(3, 5, 4);
    this.scene.add(dir);
    const fill = new THREE.DirectionalLight(new THREE.Color('#ff7aa6'), 0.35);
    fill.position.set(-4, -2, -3);
    this.scene.add(fill);
    const rim = new THREE.PointLight(new THREE.Color('#ffb36b'), 1.2, 20, 2);
    rim.position.set(0, -3, -6);
    this.scene.add(rim);

    // env map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(1, 32, 16);
    const envMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4d8d'), side: THREE.BackSide });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    const envLight = new THREE.PointLight(new THREE.Color('#ff7aa6'), 5, 10);
    envLight.position.set(0, 0, 0);
    envScene.add(envLight);
    this.envMap = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    envGeo.dispose(); envMat.dispose();
    this.scene.environment = this.envMap;

    this.composer = new THREE.EffectComposer(this.renderer);
    this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
    const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), quality.bloomStrength, quality.bloomRadius, 0.78);
    bloom.renderToScreen = true;
    this.composer.addPass(bloom);
    this.bloomPass = bloom;

    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  render() { this.composer.render(); }
  dispose() {
    window.removeEventListener('resize', this._resize);
    this.renderer.dispose();
    this.composer.dispose();
    if (this.envMap) this.envMap.dispose();
  }
}

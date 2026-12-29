









class Experience {
  constructor() {
    this.container = document.getElementById('scene-wrap');
    this.quality = detectQuality();
    this.reducedMotion = this.quality.reducedMotion;
    this.sceneManager = new SceneManager(this.container, this.quality);
    this.scene = this.sceneManager.scene;

    this.backdrop = new Backdrop();
    this.scene.add(this.backdrop.mesh);

    this.stars = new StarField(this.quality.starCount, this.quality.bokehCount);
    this.scene.add(this.stars.group);

    this.heart = new HeartScene(this.sceneManager.renderer);
    this.scene.add(this.heart.group);

    this.flower = new FlowerScene();
    this.scene.add(this.flower.group);

    this.interaction = new InteractionController({ reducedMotion: this.reducedMotion, sensitivity: 0.0016, friction: 0.000001 });
    window.__setProgress = (v) => { this.interaction.target = Math.min(1, Math.max(0, v)); };

    this.words = null;

    this.ui = {
      loader: document.getElementById('loader'),
      fallback: document.getElementById('fallback'),
      progress: document.getElementById('progress'),
      stage: document.getElementById('stage'),
      caption: document.getElementById('final-caption'),
      hint: document.getElementById('hint'),
    };

    this.clock = new THREE.Clock();
    this.running = true;
    this._loop = this.loop.bind(this);

    this._init().then(() => {
      this.ui.loader.classList.add('hidden');
      requestAnimationFrame(this._loop);
    }).catch((err) => {
      console.error(err);
      this.showFallback();
    });
  }

  async _init() {
    const data = await loadTranslations();
    setTranslations(data);
    this.words = new WordUniverse(this.scene, this.quality, this.flower);
    this._checkWebGL();
  }

  _checkWebGL() {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) this.showFallback();
  }

  showFallback() {
    this.ui.fallback.hidden = false;
    this.running = false;
  }

  loop() {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;
    const progress = this.interaction.update(dt);
    const stages = computeStages(progress);
    const state = { ...stages, time };

    // update interaction target? already
    this.backdrop.update(time);
    this.stars.update(time);
    this.heart.update(state);
    this.flower.update(stages.t2, time);
    if (this.words) this.words.update(state);

    // shared rotation of whole scene? rotate core group implicitly via individual groups already
    // camera subtle parallax
    if (this.quality.enableParallax) {
      const px = (progress - 0.5) * 0.6;
      this.sceneManager.camera.position.x = THREE.MathUtils.damp(this.sceneManager.camera.position.x, px, 4, dt);
      this.sceneManager.camera.position.z = 9.2 - progress * 1.2;
      this.sceneManager.camera.lookAt(0, 0, 0);
    }

    this.sceneManager.render();

    // UI
    this.ui.progress.style.width = (progress * 100) + '%';
    const idx = stageIndex(progress);
    this.ui.stage.textContent = stageLabel(idx);
    if (progress > 0.92) this.ui.caption.classList.add('visible');
    else this.ui.caption.classList.remove('visible');
    if (progress > 0.05) this.ui.hint.classList.add('hidden');
    else this.ui.hint.classList.remove('hidden');

    requestAnimationFrame(this._loop);
  }

  dispose() {
    this.running = false;
    this.interaction.dispose();
    this.sceneManager.dispose();
    this.stars.dispose();
    this.backdrop.dispose();
    this.heart.dispose();
    this.flower.dispose();
    if (this.words) this.words.dispose();
  }
}

const app = new Experience();

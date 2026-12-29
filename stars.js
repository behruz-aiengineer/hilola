
class StarField {
  constructor(count, bokehCount) {
    this.group = new THREE.Group();
    const starGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const palette = [new THREE.Color('#ffffff'), new THREE.Color('#ffd6e6'), new THREE.Color('#a8d8ff'), new THREE.Color('#ffe6b3')];
    const r = (seed) => {
      let s = seed >>> 0; s += 0x6d2b79f5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const rr = r(i * 3 + 1);
      const rr2 = r(i * 7 + 2);
      const rr3 = r(i * 11 + 3);
      const radius = 30 + rr * 60;
      const theta = rr2 * Math.PI * 2;
      const phi = Math.acos(2 * rr3 - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      const col = palette[Math.floor(rr * palette.length)];
      const tint = 0.7 + rr2 * 0.3;
      colors[i * 3] = col.r * tint;
      colors[i * 3 + 1] = col.g * tint;
      colors[i * 3 + 2] = col.b * tint;
      sizes[i] = 0.6 + rr3 * 1.8;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const starMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vColor; uniform float uTime; uniform float uPixelRatio; void main(){ vColor=color; vec4 mv=modelViewMatrix*vec4(position,1.0); float twinkle=0.85+0.15*sin(uTime*1.7+position.x*0.3+position.y*0.2); gl_PointSize=size*uPixelRatio*(300.0/-mv.z)*twinkle; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vColor; void main(){ vec2 uv=gl_PointCoord-vec2(0.5); float d=length(uv); if(d>0.5) discard; float a=smoothstep(0.5,0.0,d); gl_FragColor=vec4(vColor,a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.group.add(this.starPoints);

    const bokehGeo = new THREE.BufferGeometry();
    const bp = new Float32Array(bokehCount * 3);
    const bc = new Float32Array(bokehCount * 3);
    const bs = new Float32Array(bokehCount);
    for (let i = 0; i < bokehCount; i++) {
      const rr = r(i * 13 + 5);
      const rr2 = r(i * 17 + 6);
      const rr3 = r(i * 19 + 7);
      const radius = 12 + rr * 28;
      const theta = rr2 * Math.PI * 2;
      const phi = Math.acos(2 * rr3 - 1);
      bp[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      bp[i * 3 + 1] = radius * Math.cos(phi) * 0.6;
      bp[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      const c = new THREE.Color().setHSL(0.9 + rr * 0.15, 0.6, 0.5 + rr2 * 0.2);
      bc[i * 3] = c.r; bc[i * 3 + 1] = c.g; bc[i * 3 + 2] = c.b;
      bs[i] = 0.9 + rr3 * 1.6;
    }
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    bokehGeo.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    bokehGeo.setAttribute('size', new THREE.BufferAttribute(bs, 1));
    const bokehMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vColor; uniform float uTime; uniform float uPixelRatio; void main(){ vColor=color; vec4 mv=modelViewMatrix*vec4(position,1.0); float drift=sin(uTime*0.3+position.x*0.1)*0.15; gl_PointSize=size*uPixelRatio*(400.0/-mv.z); gl_Position=projectionMatrix*(mv+vec4(drift,0.0,0.0,0.0)); }`,
      fragmentShader: `varying vec3 vColor; void main(){ vec2 uv=gl_PointCoord-vec2(0.5); float d=length(uv); if(d>0.5) discard; float a=smoothstep(0.5,0.1,d)*0.45; gl_FragColor=vec4(vColor,a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    this.group.add(this.bokehPoints);
    this.materials = [starMat, bokehMat];
  }

  update(time) {
    for (const m of this.materials) m.uniforms.uTime.value = time;
    this.group.rotation.y = time * 0.012;
  }

  dispose() {
    this.starPoints.geometry.dispose();
    this.bokehPoints.geometry.dispose();
    for (const m of this.materials) m.dispose();
  }
}

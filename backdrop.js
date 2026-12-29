
class Backdrop {
  constructor() {
    const geo = new THREE.SphereGeometry(120, 32, 24);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColorTop: { value: new THREE.Color('#1a0208') }, uColorBot: { value: new THREE.Color('#050003') } },
      vertexShader: `varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vPos; uniform float uTime; uniform vec3 uColorTop; uniform vec3 uColorBot; void main(){ float h=normalize(vPos).y*0.5+0.5; vec3 col=mix(uColorBot,uColorTop,h); float tw=0.02*sin(uTime*0.5+vPos.x*0.05); col+=tw; gl_FragColor=vec4(col,1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
  }
  update(time) { this.material.uniforms.uTime.value = time; }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

// Renderer, scene, camera and the dusk lighting rig. Everything renders locally with the vendored three.js.

export function createRenderer() {
  const THREE = globalThis.THREE;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.id = 'game-canvas';
  document.getElementById('app').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x2b2052, 70, 300);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 700);

  // Cool dusk ambience from above, warm amber light low on the horizon, a violet fill from the other side.
  const hemi = new THREE.HemisphereLight(0xa98ce0, 0x5b4a7a, 1.75);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight(0xffcf8f, 2.3);
  moonLight.position.set(-120, 90, -180);
  scene.add(moonLight);
  const fill = new THREE.DirectionalLight(0x7f63c4, 0.55);
  fill.position.set(90, 40, 120);
  scene.add(fill);

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, lights: { hemi, moonLight, fill }, resize };
}

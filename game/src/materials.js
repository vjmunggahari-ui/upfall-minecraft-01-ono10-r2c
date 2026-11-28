// Materials: flat-shaded vertex-coloured voxels. Emissive blocks are drawn unlit so amber and glow-shrooms
// keep glowing through the dusk; water is a translucent teal.

export function createMaterials() {
  const THREE = globalThis.THREE;
  return {
    opaque: new THREE.MeshLambertMaterial({ vertexColors: true }),
    emissive: new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }),
    water: new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };
}

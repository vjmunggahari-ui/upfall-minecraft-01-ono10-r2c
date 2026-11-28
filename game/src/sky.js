// Sky: indigo-to-violet gradient, a huge low amber moon, drifting violet clouds, stars that come out as
// the Dusk drains, the shimmering Still Line, up-waterfalls and ambient motes. All procedural, no textures
// are loaded from anywhere.

import { LINE, UNDERSIDE } from './world.js';

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function moonTexture() {
  const THREE = globalThis.THREE;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const halo = g.createRadialGradient(128, 128, 54, 128, 128, 128);
  halo.addColorStop(0, 'rgba(255, 196, 107, 0.5)');
  halo.addColorStop(0.55, 'rgba(255, 172, 96, 0.16)');
  halo.addColorStop(1, 'rgba(255, 150, 80, 0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 256, 256);
  const disc = g.createRadialGradient(120, 118, 8, 128, 128, 58);
  disc.addColorStop(0, '#ffe0ad');
  disc.addColorStop(0.75, '#ffc46b');
  disc.addColorStop(1, '#e9a252');
  g.fillStyle = disc;
  g.beginPath();
  g.arc(128, 128, 56, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(128, 128, 56, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = 'rgba(206, 150, 92, 0.30)';
  for (const [x, y, r] of [
    [108, 112, 16],
    [150, 140, 12],
    [122, 156, 9],
    [140, 106, 7],
  ]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloudTexture() {
  const THREE = globalThis.THREE;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  const R = mulberry32(91);
  for (let i = 0; i < 22; i++) {
    const x = 52 + R() * 152;
    const y = 46 + R() * 38;
    const r = 12 + R() * 22;
    const grad = g.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, 'rgba(122, 100, 178, 0.30)');
    grad.addColorStop(1, 'rgba(110, 88, 168, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const lineVert = `
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const lineFrag = `
  uniform float uTime;
  uniform float uDust;
  varying vec3 vWorld;
  void main() {
    vec2 p = vWorld.xz;
    float d = length(p - vec2(48.0, 48.0));
    float fade = smoothstep(135.0, 40.0, d);
    float rings = 0.5 + 0.5 * sin(d * 0.28 - uTime * 0.5 + sin(p.x * 0.06) * 1.4 + sin(p.y * 0.05) * 1.2);
    float breathe = 0.7 + 0.3 * sin(uTime * 0.38 + d * 0.04);
    float a = (0.05 + 0.12 * rings * rings * breathe) * fade;
    vec3 col = mix(vec3(0.46, 0.86, 0.94), vec3(0.84, 0.76, 1.0), rings);
    gl_FragColor = vec4(col, a * (0.85 + 0.3 * uDust));
  }
`;

export class Sky {
  constructor(scene, seed = 7) {
    const THREE = globalThis.THREE;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'sky';
    scene.add(this.group);
    this.R = mulberry32(seed ^ 0x51ed);

    // dome
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uDust: { value: 0 } },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uDust;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 low = vec3(0.145, 0.098, 0.235);
          vec3 mid = vec3(0.235, 0.161, 0.376);
          vec3 high = vec3(0.078, 0.055, 0.180);
          vec3 col = mix(low, mid, smoothstep(0.34, 0.56, h));
          col = mix(col, high, smoothstep(0.55, 0.95, h));
          // warm dusk band where the moon sits
          float moonDir = max(0.0, dot(normalize(vDir), normalize(vec3(-0.52, 0.16, -0.84))));
          col += vec3(0.34, 0.17, 0.06) * pow(moonDir, 5.0);
          col *= 1.0 - 0.22 * uDust;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(430, 32, 20), domeMat);
    dome.frustumCulled = false;
    this.dome = dome;
    this.domeMat = domeMat;
    this.group.add(dome);

    // moon
    const moon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: moonTexture(),
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    moon.position.set(-240, 86, -300);
    moon.scale.setScalar(190);
    this.group.add(moon);
    this.moon = moon;

    // stars
    const starN = 780;
    const starPos = new Float32Array(starN * 3);
    for (let i = 0; i < starN; i++) {
      const R = this.R;
      const u = R() * Math.PI * 2;
      const v = 0.12 + R() * 0.86;
      const r = 410;
      const y = Math.sin(v * Math.PI * 0.5);
      const c = Math.cos(v * Math.PI * 0.5);
      starPos[i * 3] = Math.cos(u) * c * r;
      starPos[i * 3 + 1] = y * r;
      starPos[i * 3 + 2] = Math.sin(u) * c * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xfff2d8,
      size: 2.1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      sizeAttenuation: false,
    });
    const stars = new THREE.Points(sg, this.starMat);
    stars.frustumCulled = false;
    this.group.add(stars);

    // clouds
    this.clouds = [];
    const cloudTex = cloudTexture();
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        fog: false,
        color: 0x7a5fae,
      });
      const s = new THREE.Sprite(mat);
      const R = this.R;
      s.position.set(-260 + R() * 620, 42 + R() * 40, -260 + R() * 620);
      const sc = 34 + R() * 26;
      s.scale.set(sc, sc * 0.34, 1);
      s.userData.speed = 0.35 + R() * 0.7;
      this.group.add(s);
      this.clouds.push(s);
    }

    // Still Line: two soft shimmering sheets, no hard edge.
    this.lineMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uDust: { value: 0 } },
      vertexShader: lineVert,
      fragmentShader: lineFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const lineGeo = new THREE.PlaneGeometry(300, 300, 1, 1);
    const line = new THREE.Mesh(lineGeo, this.lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(48, LINE, 48);
    line.frustumCulled = false;
    this.group.add(line);
    this.line = line;
    const line2 = new THREE.Mesh(lineGeo, this.lineMat);
    line2.rotation.x = -Math.PI / 2;
    line2.position.set(48, LINE + 0.9, 48);
    line2.frustumCulled = false;
    this.group.add(line2);

    // The horizon band of the Still Line: a glowing ring you can see from either side.
    const ringMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          float sh = 0.55 + 0.45 * sin(vUv.x * 150.0 + uTime * 1.3);
          float sh2 = 0.5 + 0.5 * sin(vUv.x * 37.0 - uTime * 0.7);
          vec3 col = mix(vec3(0.46, 0.88, 0.96), vec3(0.92, 0.82, 1.0), sh2);
          gl_FragColor = vec4(col, (0.16 + 0.22 * sh) * edge * (0.75 + 0.25 * sh2));
        }
      `,
    });
    const ringGeo = new THREE.CylinderGeometry(66, 66, 13.0, 128, 1, true);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(48, LINE, 48);
    ring.frustumCulled = false;
    this.group.add(ring);
    this.ringMat = ringMat;

    // glitter along the Still Line itself
    const ln = 260;
    const lp = new Float32Array(ln * 3);
    this.lineMoteSeed = [];
    for (let i = 0; i < ln; i++) {
      const a = this.R() * Math.PI * 2;
      const r = Math.sqrt(this.R()) * 78;
      this.lineMoteSeed.push({ a, r, ph: this.R() * 6.28, y: LINE + (this.R() - 0.5) * 1.6 });
      lp[i * 3] = 48 + Math.cos(a) * r;
      lp[i * 3 + 1] = LINE;
      lp[i * 3 + 2] = 48 + Math.sin(a) * r;
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    const lm = new THREE.PointsMaterial({
      color: 0xcaf6ff,
      size: 0.22,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.lineMotes = new THREE.Points(lg, lm);
    this.lineMotes.frustumCulled = false;
    this.group.add(this.lineMotes);

    // up-waterfalls: teal particles climbing from the island rim into the sky, with a soft rising ribbon
    this.falls = [];
    const ribbon = document.createElement('canvas');
    ribbon.width = 48;
    ribbon.height = 256;
    const rg = ribbon.getContext('2d');
    const rgrad = rg.createLinearGradient(0, 256, 0, 0);
    rgrad.addColorStop(0, 'rgba(120, 244, 226, 0.55)');
    rgrad.addColorStop(0.35, 'rgba(90, 220, 205, 0.28)');
    rgrad.addColorStop(1, 'rgba(70, 190, 190, 0)');
    rg.fillStyle = rgrad;
    rg.fillRect(0, 0, 48, 256);
    for (let i = 0; i < 22; i++) {
      rg.fillStyle = `rgba(190, 255, 245, ${0.05 + Math.random() * 0.13})`;
      rg.fillRect(Math.random() * 44, Math.random() * 256, 1 + Math.random() * 2.2, 12 + Math.random() * 60);
    }
    const ribbonTex = new THREE.CanvasTexture(ribbon);
    ribbonTex.colorSpace = THREE.SRGBColorSpace;
    const spots = [
      [24, 40, 96],
      [71, 55, 104],
      [40, 72, 98],
      [61, 25, 100],
      [33, 57, 94],
      [56, 71, 96],
    ];
    for (const [x, z, top] of spots) {
      const n = 130;
      const pos = new Float32Array(n * 3);
      const data = [];
      for (let i = 0; i < n; i++) {
        data.push({
          x: x + (this.R() - 0.5) * 2.4,
          y: UNDERSIDE - 2 + this.R() * 40,
          z: z + (this.R() - 0.5) * 2.4,
          v: 5 + this.R() * 7,
          ph: this.R() * Math.PI * 2,
        });
        pos[i * 3] = data[i].x;
        pos[i * 3 + 1] = data[i].y;
        pos[i * 3 + 2] = data[i].z;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({
        color: 0x7ff0e0,
        size: 0.36,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false;
      this.group.add(pts);
      const ribbonMat = new THREE.MeshBasicMaterial({
        map: ribbonTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: true,
      });
      const rib = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 46), ribbonMat);
      rib.position.set(x, UNDERSIDE + 14, z);
      rib.rotation.y = this.R() * Math.PI;
      this.group.add(rib);
      this.falls.push({ pts, data, top, pos, rib });
    }

    // ambient motes that follow the player a little
    const mn = 220;
    this.motePos = new Float32Array(mn * 3);
    this.moteData = [];
    for (let i = 0; i < mn; i++) {
      this.moteData.push({
        x: this.R() * 90,
        y: 20 + this.R() * 45,
        z: this.R() * 90,
        ph: this.R() * 6.28,
        sp: 0.2 + this.R() * 0.5,
      });
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    const mm = new THREE.PointsMaterial({
      color: 0xffd9a0,
      size: 0.14,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(mg, mm);
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  update(dt, time, dust) {
    this.domeMat.uniforms.uDust.value = dust;
    this.starMat.opacity = Math.min(0.95, Math.pow(dust, 1.6) * 1.1 + 0.05);
    this.lineMat.uniforms.uTime.value = time;
    this.ringMat.uniforms.uTime.value = time;
    const larr = this.lineMotes.geometry.attributes.position.array;
    for (let i = 0; i < this.lineMoteSeed.length; i++) {
      const m = this.lineMoteSeed[i];
      const a = m.a + time * 0.02;
      larr[i * 3] = 48 + Math.cos(a) * m.r;
      larr[i * 3 + 1] = m.y + Math.sin(time * 0.8 + m.ph) * 0.35;
      larr[i * 3 + 2] = 48 + Math.sin(a) * m.r;
    }
    this.lineMotes.geometry.attributes.position.needsUpdate = true;
    this.lineMat.uniforms.uDust.value = dust;

    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt * 1.6;
      if (c.position.x > 210) c.position.x = -110;
    }
    for (const f of this.falls) {
      const arr = f.pts.geometry.attributes.position.array;
      for (let i = 0; i < f.data.length; i++) {
        const d = f.data[i];
        d.y += d.v * dt;
        if (d.y > f.top + 18) {
          d.y = UNDERSIDE - 2;
          d.x += (this.R() - 0.5) * 0.1;
          d.z += (this.R() - 0.5) * 0.1;
        }
        arr[i * 3] = d.x + Math.sin(time * 0.9 + d.ph) * 0.35;
        arr[i * 3 + 1] = d.y;
        arr[i * 3 + 2] = d.z + Math.cos(time * 0.8 + d.ph) * 0.35;
      }
      f.pts.geometry.attributes.position.needsUpdate = true;
    }
    const arr = this.motes.geometry.attributes.position.array;
    for (let i = 0; i < this.moteData.length; i++) {
      const d = this.moteData[i];
      arr[i * 3] = d.x + Math.sin(time * d.sp * 0.7 + d.ph) * 2;
      arr[i * 3 + 1] = d.y + Math.sin(time * d.sp * 0.4 + d.ph * 2) * 1.5;
      arr[i * 3 + 2] = d.z + Math.cos(time * d.sp * 0.55 + d.ph) * 2;
    }
    this.motes.geometry.attributes.position.needsUpdate = true;
  }
}

// Voxel mesher: one 16x16x16 section at a time, only the faces that meet air, with per-vertex ambient
// occlusion and a little per-face colour noise. Emissive and water blocks go to their own buffers so they
// can use their own materials.

import { B, BLOCKS, idOpaque } from './blocks.js';
import { jitter } from './noise.js';

const AXES = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// For each of the six faces: the outward normal, the two in-plane axes (u x v === n, so corners wind
// outward), a base offset on the normal axis, a face shade and the colour group name.
export const FACES = [];
for (let a = 0; a < 3; a++) {
  for (const s of [1, -1]) {
    let u = AXES[(a + 1) % 3];
    let v = AXES[(a + 2) % 3];
    if (s < 0) {
      const t = u;
      u = v;
      v = t;
    }
    FACES.push({
      a,
      s,
      u,
      v,
      n: [AXES[a][0] * s, AXES[a][1] * s, AXES[a][2] * s],
      base: s > 0 ? 1 : 0,
      shade: a === 1 ? (s > 0 ? 1.0 : 0.74) : a === 0 ? 0.86 : 0.94,
      group: a === 1 ? (s > 0 ? 'top' : 'bottom') : 'side',
    });
  }
}

const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

const empty = () => ({ pos: [], norm: [], col: [], idx: [] });

function pushQuad(buf, ox, oy, oz, face, color, shade, ao) {
  const { pos, norm, col, idx } = buf;
  const base = pos.length / 3;
  for (let i = 0; i < 4; i++) {
    const [iu, iv] = CORNERS[i];
    const x = ox + face.base * face.n[0] + iu * face.u[0] + iv * face.v[0];
    const y = oy + face.base * face.n[1] + iu * face.u[1] + iv * face.v[1];
    const z = oz + face.base * face.n[2] + iu * face.u[2] + iv * face.v[2];
    pos.push(x, y, z);
    norm.push(face.n[0], face.n[1], face.n[2]);
    const k = shade * (ao ? ao[i] : 1);
    col.push(color[0] * k, color[1] * k, color[2] * k);
  }
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function pushBox(buf, x, y, z, sx, sy, sz, color, shade = 1) {
  const cx = x + sx / 2;
  const cy = y + sy / 2;
  const cz = z + sz / 2;
  const dims = [sx, sy, sz];
  for (const face of FACES) {
    const base = buf.pos.length / 3;
    for (let i = 0; i < 4; i++) {
      const [iu, iv] = CORNERS[i];
      const px = cx + (face.base * dims[0] * face.n[0]) / 2 + (iu * dims[0] * face.u[0]) / 2 + (iv * dims[0] * face.v[0]) / 2;
      const py = cy + (face.base * dims[1] * face.n[1]) / 2 + (iu * dims[1] * face.u[1]) / 2 + (iv * dims[1] * face.v[1]) / 2;
      const pz = cz + (face.base * dims[2] * face.n[2]) / 2 + (iu * dims[2] * face.u[2]) / 2 + (iv * dims[2] * face.v[2]) / 2;
      buf.pos.push(px, py, pz);
      buf.norm.push(face.n[0], face.n[1], face.n[2]);
      const k = shade * face.shade;
      buf.col.push(color[0] * k, color[1] * k, color[2] * k);
    }
    buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function aoAt(world, x, y, z, face, iu, iv) {
  const nx = x + face.n[0];
  const ny = y + face.n[1];
  const nz = z + face.n[2];
  const du = iu ? 1 : -1;
  const dv = iv ? 1 : -1;
  let o = 0;
  if (world.opaqueAt(nx + face.u[0] * du, ny + face.u[1] * du, nz + face.u[2] * du)) o++;
  if (world.opaqueAt(nx + face.v[0] * dv, ny + face.v[1] * dv, nz + face.v[2] * dv)) o++;
  if (world.opaqueAt(nx + face.u[0] * du + face.v[0] * dv, ny + face.u[1] * du + face.v[1] * dv, nz + face.u[2] * du + face.v[2] * dv)) o++;
  return 1 - o * 0.12;
}

/**
 * Mesh one section. Returns buffers for the opaque, emissive and water materials; a buffer with no
 * triangles is returned empty and the caller skips it.
 */
export function meshSection(world, cx, cy, cz, seed = 0) {
  const opaque = empty();
  const emissive = empty();
  const water = empty();
  const x0 = cx * 16;
  const y0 = cy * 16;
  const z0 = cz * 16;

  for (let y = y0; y < y0 + 16; y++) {
    for (let z = z0; z < z0 + 16; z++) {
      for (let x = x0; x < x0 + 16; x++) {
        const id = world.get(x, y, z);
        if (id === B.AIR) continue;
        const def = BLOCKS[id];

        if (id === B.WATER) {
          for (const face of FACES) {
            const nb = world.get(x + face.n[0], y + face.n[1], z + face.n[2]);
            if (nb === B.WATER || idOpaque(nb)) continue;
            pushQuad(water, x, y, z, face, def.col[face.group], face.shade * 0.92, null);
          }
          continue;
        }

        if (id === B.LADDER) {
          // A ladder on the east/west wall: two rails and four rungs, thin in x.
          const wallX = world.opaqueAt(x - 1, y, z) || world.opaqueAt(x + 1, y, z);
          const rail = def.col.side;
          const c = [rail[0], rail[1], rail[2]];
          if (wallX) {
            pushBox(opaque, x + 0.38, y, z + 0.1, 0.24, 1, 0.09, c, 0.95);
            pushBox(opaque, x + 0.38, y, z + 0.81, 0.24, 1, 0.09, c, 0.95);
            for (let r = 0; r < 4; r++) pushBox(opaque, x + 0.44, y + r * 0.25 + 0.05, z + 0.12, 0.12, 0.055, 0.76, c, 1.05);
          } else {
            pushBox(opaque, x + 0.1, y, z + 0.38, 0.09, 1, 0.24, c, 0.95);
            pushBox(opaque, x + 0.81, y, z + 0.38, 0.09, 1, 0.24, c, 0.95);
            for (let r = 0; r < 4; r++) pushBox(opaque, x + 0.12, y + r * 0.25 + 0.05, z + 0.44, 0.76, 0.055, 0.12, c, 1.05);
          }
          continue;
        }

        if (id === B.SHROOM) {
          const c = def.col.side;
          const tint = [c[0] * 1.35, c[1] * 1.35, c[2] * 1.35];
          pushBox(emissive, x + 0.25, y + 0.12, z + 0.25, 0.5, 0.16, 0.5, tint, 1);
          pushBox(emissive, x + 0.4, y + 0.05, z + 0.4, 0.2, 0.12, 0.2, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], 1);
          continue;
        }

        const target = def.emissive ? emissive : opaque;
        const ao = [1, 1, 1, 1];
        for (const face of FACES) {
          const nb = world.get(x + face.n[0], y + face.n[1], z + face.n[2]);
          if (idOpaque(nb)) continue;
          const base = def.col[face.group];
          const j = 1 + jitter(x, y, z, face.a * 2 + (face.s > 0 ? 1 : 0), seed) * 0.045;
          if (!def.emissive) {
            for (let i = 0; i < 4; i++) {
              ao[i] = aoAt(world, x, y, z, face, CORNERS[i][0], CORNERS[i][1]);
            }
          }
          pushQuad(target, x, y, z, face, base, face.shade * j, def.emissive ? null : ao);
        }
      }
    }
  }
  return { opaque, emissive, water };
}

export function hasGeometry(buf) {
  return buf.idx.length > 0;
}

export function toGeometry(buf) {
  const THREE = globalThis.THREE;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  g.setIndex(buf.idx);
  g.computeBoundingSphere();
  return g;
}

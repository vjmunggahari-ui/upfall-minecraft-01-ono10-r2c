// The world: 96 x 96 voxels from the void up past the Undertop, generated from a seed, meshed in 16^3
// sections. Ground beneath y=48, the Undertop hanging from y=56, and the Still Line shimmering between.

import { B, BLOCKS, idOpaque, idSolid } from './blocks.js';
import { meshSection, hasGeometry, toGeometry } from './mesher.js';
import { mulberry32, noise2, lerp, smoothstep } from './noise.js';
import { createMaterials } from './materials.js';

export const WX = 96;
export const WZ = 96;
export const MINY = -24;
export const MAXY = 96;
export const SY = MAXY - MINY;
export const LINE = 48;
export const UNDERSIDE = 56;

const CS = 16;

export const BEACON = { x: 48, z: 34 };
export const SPAWN = { x: 48, z: 40.5 };
export const MINE = { x: 70, z: 74 };
export const SPIRE = { x: 58, z: 44 };
export const TREE = { x: 48, z: 48 };
export const SKYHEART = { x: 56, z: 46 };

export function terrainH(x, z, seed) {
  const a = noise2(x * 0.05, z * 0.05, seed + 11);
  const b = noise2(x * 0.12, z * 0.12, seed + 23);
  const c = noise2(x * 0.31, z * 0.31, seed + 37);
  return Math.round(24 + a * 6 + b * 3.2 + c * 1.6);
}

export class World {
  constructor(seed) {
    const THREE = globalThis.THREE;
    this.seed = seed >>> 0;
    this.data = new Uint8Array(WX * WZ * SY);
    this.group = new THREE.Group();
    this.group.name = 'world';
    this.materials = createMaterials();
    this.chunks = new Map();
    this.hmap = new Int16Array(WX * WZ);
    this.dirty = new Set();
    this.gen();
    this.buildAll();
  }

  // ---------------------------------------------------------------- voxels

  inside(x, y, z) {
    return x >= 0 && x < WX && z >= 0 && z < WZ && y >= MINY && y < MAXY;
  }

  get(x, y, z) {
    if (x < 0 || x >= WX || z < 0 || z >= WZ || y < MINY || y >= MAXY) return 0;
    return this.data[((y - MINY) * WZ + z) * WX + x];
  }

  raw(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[((y - MINY) * WZ + z) * WX + x] = id;
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[((y - MINY) * WZ + z) * WX + x] = id;
    this.touch(x, y, z);
  }

  solidAt(x, y, z) {
    return idSolid(this.get(x, y, z));
  }

  opaqueAt(x, y, z) {
    return idOpaque(this.get(x, y, z));
  }

  topAt(x, z) {
    return this.hmap[z * WX + x] ?? 0;
  }

  // ---------------------------------------------------------------- generation

  gen() {
    const seed = this.seed;
    const R = mulberry32(seed ^ 0x9e3779b9);

    // Ground: rolling dusk hills, copper soil, slate beneath, voidrock at the roots.
    for (let x = 0; x < WX; x++) {
      for (let z = 0; z < WZ; z++) {
        let h = terrainH(x, z, seed);
        const d = Math.hypot(x - BEACON.x, z - BEACON.z + 3);
        if (d < 13) h = Math.round(lerp(27, h, smoothstep(4, 13, d)));
        this.hmap[z * WX + x] = h;
        for (let y = -22; y <= h; y++) {
          let b = B.SLATE;
          if (y <= -20) b = B.VOIDROCK;
          else if (y >= h - 2) b = B.COPPERDIRT;
          if (y === h) b = B.DUSKGRASS;
          this.raw(x, y, z, b);
        }
      }
    }

    // A teal lake in the south-west.
    const lake = { x: 26, z: 68, r: 11, wy: 24 };
    for (let x = lake.x - lake.r - 3; x <= lake.x + lake.r + 3; x++) {
      for (let z = lake.z - lake.r - 3; z <= lake.z + lake.r + 3; z++) {
        if (x < 1 || z < 1 || x >= WX - 1 || z >= WZ - 1) continue;
        const d = Math.hypot(x - lake.x, z - lake.z);
        if (d > lake.r + 2.5) continue;
        const floor = Math.round(19 + (d / lake.r) * 4);
        const old = this.get(x, 2, z);
        for (let y = floor; y <= this.topAt(x, z); y++) this.raw(x, y, z, B.AIR);
        for (let y = Math.max(-1, floor - 3); y <= floor; y++) this.raw(x, y, z, y === floor ? B.COPPERDIRT : B.SLATE);
        if (d < lake.r) {
          for (let y = floor + 1; y <= lake.wy; y++) this.raw(x, y, z, B.WATER);
          this.hmap[z * WX + x] = lake.wy;
        } else {
          for (let y = lake.wy + 1; y <= lake.wy + 1; y++) if (this.get(x, y, z) === B.AIR) this.raw(x, y, z, B.DUSKGRASS);
          this.hmap[z * WX + x] = lake.wy + 1;
        }
        void old;
      }
    }

    // Amber crystal clusters seeded through the rock, thicker deep down.
    for (let i = 0; i < 46; i++) {
      const x = 3 + Math.floor(R() * (WX - 6));
      const z = 3 + Math.floor(R() * (WZ - 6));
      const h = this.topAt(x, z);
      const cy = i < 14 ? 1 + Math.floor(R() * 7) : 5 + Math.floor(R() * Math.max(3, h - 14));
      const r = 1 + R() * 1.7;
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++)
          for (let dz = -2; dz <= 2; dz++) {
            if (dx * dx + dy * dy + dz * dz > r * r) continue;
            const cur = this.get(x + dx, cy + dy, z + dz);
            if (cur === B.SLATE || cur === B.COPPERDIRT) this.raw(x + dx, cy + dy, z + dz, B.AMBER);
          }
    }

    // Glow-shrooms and slate boulders on the surface.
    for (let i = 0; i < 120; i++) {
      const x = 3 + Math.floor(R() * (WX - 6));
      const z = 3 + Math.floor(R() * (WZ - 6));
      if (Math.hypot(x - BEACON.x, z - BEACON.z) < 12) continue;
      const h = this.topAt(x, z);
      if (this.get(x, h, z) !== B.DUSKGRASS || this.get(x, h + 1, z) !== B.AIR) continue;
      if (R() < 0.62) {
        this.raw(x, h + 1, z, B.SHROOM);
        if (R() < 0.45 && this.get(x + 1, h + 1, z) === B.AIR) this.raw(x + 1, h + 1, z, B.SHROOM);
        if (R() < 0.3 && this.get(x, h + 1, z + 1) === B.AIR) this.raw(x, h + 1, z + 1, B.SHROOM);
      } else {
        const rr = 1 + Math.floor(R() * 2);
        for (let dx = -rr; dx <= rr; dx++)
          for (let dy = 0; dy <= rr; dy++)
            for (let dz = -rr; dz <= rr; dz++) {
              if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
              if (this.get(x + dx, h + dy, z + dz) === B.AIR) this.raw(x + dx, h + dy, z + dz, B.SLATE);
            }
      }
    }

    // The deep mine: a 2x2 shaft with a ladder, and a crystal chamber at the bottom.
    this.genMine(R);

    // The Dusk Spire: a ruined spiral stair that carries you most of the way to the Still Line.
    this.genSpire();

    // The Undertop and its hanging features.
    this.genUndertop(R);
    this.genDownTree(R);
    this.genSkyheart();

    // The Beacon plaza.
    this.genBeacon();
  }

  genMine(R) {
    const mx = MINE.x;
    const mz = MINE.z;
    const hs = this.topAt(mx, mz);
    // rimmed entrance
    for (let dx = -2; dx <= 3; dx++)
      for (let dz = -2; dz <= 3; dz++) {
        if (this.get(mx + dx, hs, mz + dz) === B.DUSKGRASS && (dx < 0 || dx > 1 || dz < 0 || dz > 1)) continue;
      }
    for (let y = -15; y <= hs; y++) {
      for (let dx = 0; dx <= 1; dx++) for (let dz = 0; dz <= 1; dz++) this.raw(mx + dx, y, mz + dz, B.AIR);
      this.raw(mx, y, mz, B.LADDER);
    }
    // landing ring at the surface
    for (let dx = -2; dx <= 3; dx++)
      for (let dz = -2; dz <= 3; dz++)
        if (this.get(mx + dx, hs - 1, mz + dz) === B.AIR) this.raw(mx + dx, hs - 1, mz + dz, B.SLATE);

    // chamber
    const cy = -13;
    for (let dx = -7; dx <= 7; dx++)
      for (let dy = -5; dy <= 5; dy++)
        for (let dz = -7; dz <= 7; dz++) {
          if ((dx * dx) / 49 + (dy * dy) / 25 + (dz * dz) / 49 > 1) continue;
          this.raw(mx + dx, cy + dy, mz + dz, B.AIR);
        }
    for (let dx = -8; dx <= 8; dx++)
      for (let dz = -8; dz <= 8; dz++) {
        const y = cy - 6;
        if (this.get(mx + dx, y, mz + dz) === B.AIR) this.raw(mx + dx, y, mz + dz, B.SLATE);
        if (this.get(mx + dx, y - 1, mz + dz) === B.AIR) this.raw(mx + dx, y - 1, mz + dz, B.SLATE);
      }
    // amber veins in the chamber walls
    for (let i = 0; i < 30; i++) {
      const dx = Math.floor(R() * 13) - 6;
      const dy = Math.floor(R() * 9) - 4;
      const dz = Math.floor(R() * 13) - 6;
      const x = mx + dx;
      const y = cy + dy;
      const z = mz + dz;
      if (this.get(x, y, z) === B.AIR) continue;
      this.raw(x, y, z, B.AMBER);
      if (R() < 0.5 && this.get(x + 1, y, z) !== B.AIR) this.raw(x + 1, y, z, B.AMBER);
    }
    // shard pedestal
    for (let y = -18; y <= -16; y++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.raw(mx + dx, y, mz + dz, B.AMBER);
    this.raw(mx, -15, mz, B.SHROOM);
    this.raw(mx + 3, -17, mz + 2, B.SHROOM);
    this.raw(mx - 3, -17, mz - 2, B.SHROOM);
    this.shardSpots = [
      { x: mx + 0.5, y: -14.4, z: mz + 0.5, name: 'Deep Mine' },
    ];
  }

  genSpire() {
    const sx = SPIRE.x;
    const sz = SPIRE.z;
    const sh = this.topAt(sx, sz);
    for (let y = sh - 2; y <= 46; y++) {
      for (let dx = -2; dx <= 2; dx++)
        for (let dz = -2; dz <= 2; dz++) if (dx * dx + dz * dz <= 5) this.raw(sx + dx, y, sz + dz, B.SLATE);
    }
    const steps = 104;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = t * Math.PI * 2 * 3.4 - 0.6;
      const yy = Math.round(sh + 1 + t * (46 - sh - 1));
      const rr = 5.4 - t * 1.7;
      for (let w = 0; w < 2; w++) {
        const r2 = rr + w * 0.95;
        const px = Math.round(sx + Math.cos(ang) * r2);
        const pz = Math.round(sz + Math.sin(ang) * r2);
        if (this.get(px, yy, pz) === B.AIR) this.raw(px, yy, pz, B.SLATE);
      }
    }
    // a couple of amber lights on the climb
    for (let i = 0; i < 5; i++) {
      const t = 0.1 + i * 0.18;
      const ang = t * Math.PI * 2 * 3.4 - 0.6;
      const yy = Math.round(sh + 1 + t * (46 - sh - 1));
      const px = Math.round(sx + Math.cos(ang) * (5.4 - t * 1.7));
      const pz = Math.round(sz + Math.sin(ang) * (5.4 - t * 1.7));
      if (this.get(px, yy + 1, pz) === B.AIR) this.raw(px, yy + 1, pz, B.AMBER);
    }
  }

  genUndertop(R) {
    for (let x = 22; x <= 74; x++) {
      for (let z = 22; z <= 74; z++) {
        const dx = (x - TREE.x) / 23.5;
        const dz = (z - TREE.z) / 23.5;
        const q = Math.pow(Math.abs(dx), 2.7) + Math.pow(Math.abs(dz), 2.7);
        const edge = 0.1 * (noise2(x * 0.3, z * 0.3, this.seed + 5) - 0.5) * 2;
        if (q > 1 + edge) continue;
        const thick = 3 + Math.round(9 * noise2(x * 0.075, z * 0.075, this.seed + 61)) + Math.round(2 * noise2(x * 0.3, z * 0.3, this.seed + 67));
        const peak = Math.max(0, 1 - Math.hypot(x - SKYHEART.x, z - SKYHEART.z) / 13);
        const top = UNDERSIDE + thick + Math.round(peak * 18);
        for (let y = UNDERSIDE; y <= top; y++) this.raw(x, y, z, y === top ? B.DOWNLEAF : B.SKYSTONE);
        if (R() < 0.1 && this.get(x, UNDERSIDE - 1, z) === B.AIR) this.raw(x, UNDERSIDE - 1, z, B.DOWNLEAF);
        if (R() < 0.012 && this.get(x, UNDERSIDE - 1, z) === B.AIR) this.raw(x, UNDERSIDE - 1, z, B.SHROOM);
      }
    }
    // hanging crystal outcrops under the rim
    for (let i = 0; i < 22; i++) {
      const ang = R() * Math.PI * 2;
      const rr = 18 + R() * 5;
      const x = Math.round(TREE.x + Math.cos(ang) * rr);
      const z = Math.round(TREE.z + Math.sin(ang) * rr);
      if (this.get(x, UNDERSIDE - 1, z) !== B.AIR) continue;
      const len = 1 + Math.floor(R() * 3);
      for (let k = 1; k <= len; k++) this.raw(x, UNDERSIDE - k, z, B.AMBER);
    }
    // a few loose stones floating just below
    for (let i = 0; i < 10; i++) {
      const x = 26 + Math.floor(R() * 44);
      const z = 26 + Math.floor(R() * 44);
      const y = 48 + Math.floor(R() * 5);
      if (this.get(x, y, z) !== B.AIR) continue;
      this.raw(x, y, z, B.SKYSTONE);
      if (R() < 0.4) this.raw(x, y - 1, z, B.SKYSTONE);
    }
  }

  genDownTree(R) {
    const tx = TREE.x;
    const tz = TREE.z;
    // trunk: solid downwood from just under the island to a tapering root
    for (let y = 35; y <= UNDERSIDE; y++) {
      const r = y >= 50 ? 4.1 : lerp(3.2, 1.4, (50 - y) / 15);
      for (let dx = -5; dx <= 5; dx++)
        for (let dz = -5; dz <= 5; dz++) {
          if (dx * dx + dz * dz > r * r) continue;
          const hollow = y >= 51 && y <= UNDERSIDE - 1 && dx * dx + dz * dz <= 2.15 * 2.15;
          if (hollow) {
            this.raw(tx + dx, y, tz + dz, B.AIR);
          } else {
            this.raw(tx + dx, y, tz + dz, B.DOWNWOOD);
          }
        }
    }
    // hollow entrance on the south side, head height for an inverted walker
    for (let y = 53; y <= 55; y++)
      for (let z = tz + 2; z <= tz + 5; z++)
        for (let x = tx - 1; x <= tx + 1; x++) if (this.get(x, y, z) === B.DOWNWOOD) this.raw(x, y, z, B.AIR);
    // a few roots and the inverted crown
    for (let i = 0; i < 26; i++) {
      const ang = R() * Math.PI * 2;
      const y = 38 + Math.floor(R() * 10);
      const rr = 3 + R() * 3;
      const x = Math.round(tx + Math.cos(ang) * rr);
      const z = Math.round(tz + Math.sin(ang) * rr);
      if (this.get(x, y, z) === B.AIR) this.raw(x, y, z, B.DOWNWOOD);
    }
    const blobs = [
      [0, 44, 0, 8.5],
      [0, 38, 0, 9.5],
      [7, 42, -4, 6],
      [-6, 41, 5, 6],
      [3, 36, 7, 5],
      [-4, 36, -6, 5],
      [0, 33, 0, 4],
    ];
    for (const [ox, oy, oz, rr] of blobs) {
      for (let dx = -Math.ceil(rr); dx <= Math.ceil(rr); dx++)
        for (let dy = -Math.ceil(rr); dy <= Math.ceil(rr); dy++)
          for (let dz = -Math.ceil(rr); dz <= Math.ceil(rr); dz++) {
            const d = Math.hypot(dx, dy * 1.25, dz);
            if (d > rr + (noise2((tx + dx) * 0.4, (tz + dz) * 0.4, this.seed + 3) - 0.5) * 2) continue;
            const x = tx + ox + dx;
            const y = oy + dy;
            const z = tz + oz + dz;
            if (this.get(x, y, z) === B.AIR) this.raw(x, y, z, B.DOWNLEAF);
          }
    }
    this.shardSpots = this.shardSpots || [];
    this.shardSpots.push({ x: tx + 0.5, y: 54.3, z: tz + 0.5, name: 'Down-Tree Hollow' });
  }

  genSkyheart() {
    const sx = SKYHEART.x;
    const sz = SKYHEART.z;
    // hollow the grotto out of the island's underside (ceiling stays at y=56)
    for (let x = sx - 4; x <= sx + 4; x++)
      for (let z = sz - 4; z <= sz + 4; z++)
        for (let y = 52; y <= UNDERSIDE - 1; y++) {
          if (((x - sx) * (x - sx)) / 16 + ((z - sz) * (z - sz)) / 16 > 1) continue;
          this.raw(x, y, z, B.AIR);
        }
    // mouth facing south
    for (let y = 53; y <= 55; y++)
      for (let z = sz - 6; z <= sz - 4; z++)
        for (let x = sx - 2; x <= sx + 2; x++) if (this.get(x, y, z) !== B.VOIDROCK) this.raw(x, y, z, B.AIR);
    // amber crystal lining the cave mouth
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2;
      const x = Math.round(sx + Math.cos(ang) * 4.2);
      const z = Math.round(sz + Math.sin(ang) * 4.2);
      for (let y = 53; y <= 55; y++) {
        if (this.get(x, y, z) === B.SKYSTONE) this.raw(x, y, z, B.AMBER);
      }
    }
    this.raw(sx - 3, 55, sz + 1, B.SHROOM);
    this.raw(sx + 3, 55, sz - 1, B.SHROOM);
    this.shardSpots = this.shardSpots || [];
    this.shardSpots.push({ x: sx + 0.5, y: 54.3, z: sz + 0.5, name: 'Skyheart' });
  }

  genBeacon() {
    const bx = BEACON.x;
    const bz = BEACON.z;
    const by = this.topAt(bx, bz);
    for (let dx = -3; dx <= 3; dx++)
      for (let dz = -3; dz <= 3; dz++) {
        this.raw(bx + dx, by, bz + dz, B.BEACON);
        for (let y = by + 1; y <= by + 8; y++) this.raw(bx + dx, y, bz + dz, B.AIR);
      }
    for (const [dx, dz] of [
      [-3, -3],
      [3, -3],
      [-3, 3],
      [3, 3],
    ]) {
      for (let y = by + 1; y <= by + 4; y++) this.raw(bx + dx, y, bz + dz, B.BEACON);
      this.raw(bx + dx, by + 5, bz + dz, B.AMBER);
    }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.raw(bx + dx, by + 1, bz + dz, B.BEACON);
    this.raw(bx, by + 2, bz, B.BEACON);
    this.beaconY = by + 3.1;
  }

  // ---------------------------------------------------------------- meshing

  buildAll() {
    const sx = Math.ceil(WX / CS);
    const sy = Math.ceil(SY / CS);
    const sz = Math.ceil(WZ / CS);
    for (let cy = 0; cy < sy; cy++)
      for (let cz = 0; cz < sz; cz++)
        for (let cx = 0; cx < sx; cx++) {
          if (!this.sectionHasBlocks(cx, cy, cz)) continue;
          this.buildSection(cx, cy, cz);
        }
  }

  sectionHasBlocks(cx, cy, cz) {
    const x0 = cx * CS;
    const y0 = cy * CS + MINY;
    const z0 = cz * CS;
    for (let y = y0; y < y0 + CS; y++)
      for (let z = z0; z < z0 + CS; z++) for (let x = x0; x < x0 + CS; x++) if (this.get(x, y, z) !== 0) return true;
    return false;
  }

  buildSection(cx, cy, cz) {
    const key = `${cx},${cy},${cz}`;
    const old = this.chunks.get(key);
    if (old) {
      for (const m of old) {
        this.group.remove(m);
        m.geometry.dispose();
      }
      this.chunks.delete(key);
    }
    const bufs = meshSection(this, cx, cy, cz + 0, this.seed);
    const made = [];
    const add = (buf, mat, name) => {
      if (!hasGeometry(buf)) return;
      const THREE = globalThis.THREE;
      const mesh = new THREE.Mesh(toGeometry(buf), mat);
      mesh.name = name;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
      made.push(mesh);
    };
    add(bufs.opaque, this.materials.opaque, 'opaque');
    add(bufs.emissive, this.materials.emissive, 'emissive');
    add(bufs.water, this.materials.water, 'water');
    if (made.length) this.chunks.set(key, made);
  }

  touch(x, y, z) {
    const keys = new Set();
    const base = [Math.floor(x / CS), Math.floor((y - MINY) / CS), Math.floor(z / CS)];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const cx = base[0] + dx;
          const cy = base[1] + dy;
          const cz = base[2] + dz;
          if (cx < 0 || cy < 0 || cz < 0) continue;
          if (cx * CS >= WX || cz * CS >= WZ || cy * CS + MINY >= MAXY) continue;
          keys.add(`${cx},${cy},${cz}`);
        }
    for (const k of keys) {
      const [a, b, c] = k.split(',').map(Number);
      if (this.sectionHasBlocks(a, b, c)) this.buildSection(a, b, c);
      else {
        const old = this.chunks.get(k);
        if (old) {
          for (const m of old) {
            this.group.remove(m);
            m.geometry.dispose();
          }
          this.chunks.delete(k);
        }
      }
    }
  }

  dispose() {
    for (const meshes of this.chunks.values()) {
      for (const m of meshes) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    }
    this.chunks.clear();
    this.materials.opaque.dispose();
    this.materials.emissive.dispose();
    this.materials.water.dispose();
  }
}

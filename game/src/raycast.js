// Voxel ray march (Amanatides & Woo) for mining and placing, against every block the player can touch.

import { B } from './blocks.js';

const targetable = (id) => id !== B.AIR && id !== B.WATER;

export function raycast(world, ox, oy, oz, dx, dy, dz, maxDist = 6.5) {
  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / (dx || 1e-9));
  const tdy = Math.abs(1 / (dy || 1e-9));
  const tdz = Math.abs(1 / (dz || 1e-9));
  let tmx = ((dx > 0 ? x + 1 - ox : ox - x) || 1e-9) * tdx;
  let tmy = ((dy > 0 ? y + 1 - oy : oy - y) || 1e-9) * tdy;
  let tmz = ((dz > 0 ? z + 1 - oz : oz - z) || 1e-9) * tdz;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  for (let i = 0; i < 220; i++) {
    const id = world.get(x, y, z);
    if (targetable(id)) return { x, y, z, nx, ny, nz, id, dist: t };
    if (tmx < tmy && tmx < tmz) {
      x += stepX;
      t = tmx;
      tmx += tdx;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tmy < tmz) {
      y += stepY;
      t = tmy;
      tmy += tdy;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tmz;
      tmz += tdz;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDist) break;
    if (!world.inside(x, y, z)) break;
  }
  return null;
}

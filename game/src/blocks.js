// UPFALL block registry. Every block is original to this game: flat-shaded voxels in the dusk palette,
// no textures, no borrowed names.

export const B = {
  AIR: 0,
  DUSKGRASS: 1,
  COPPERDIRT: 2,
  SLATE: 3,
  AMBER: 4,
  WATER: 5,
  DOWNWOOD: 6,
  DOWNLEAF: 7,
  SKYSTONE: 8,
  BEACON: 9,
  SHROOM: 10,
  LADDER: 11,
  VOIDROCK: 12,
};

/** sRGB byte channel to linear float, the space three.js vertex colours live in. */
export const lin = (hex) => {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  const f = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return [f(r), f(g), f(b)];
};

/**
 * name      shown in the hotbar
 * top/side/bottom  sRGB hex per face group
 * solid     blocks the player
 * opaque    hides the face behind it
 * emissive  drawn unlit, so it glows through the dusk
 * climb     ladders
 */
export const BLOCKS = [
  null,
  { name: 'Duskgrass', top: 0x5e8a6b, side: 0x476c56, bottom: 0x9a6640, solid: true, opaque: true },
  { name: 'Copperdirt', top: 0xb87a4a, side: 0xa66a3f, bottom: 0x8f5c37, solid: true, opaque: true },
  { name: 'Slate', top: 0x6a6385, side: 0x5a5470, bottom: 0x4a4460, solid: true, opaque: true },
  { name: 'Ambercrystal', top: 0xffd98a, side: 0xffb347, bottom: 0xe09a33, solid: true, opaque: true, emissive: true },
  { name: 'Tealwater', top: 0x2ec4b6, side: 0x27a89c, bottom: 0x1f8f86, solid: false, opaque: false },
  { name: 'Downwood', top: 0x9d6480, side: 0x8a5670, bottom: 0x734859, solid: true, opaque: true },
  { name: 'Downleaf', top: 0x458f72, side: 0x357a60, bottom: 0x2a6550, solid: true, opaque: true },
  { name: 'Skystone', top: 0x7a7194, side: 0x6c6486, bottom: 0x575072, solid: true, opaque: true },
  { name: 'Beaconstone', top: 0x9c93b4, side: 0x8a819f, bottom: 0x746c87, solid: true, opaque: true },
  { name: 'Glowshroom', top: 0x9cf0d2, side: 0x7ce0c3, bottom: 0x5fc7ac, solid: false, opaque: false, emissive: true },
  { name: 'Ladder', top: 0xc79a63, side: 0xb98754, bottom: 0x9a6f43, solid: false, opaque: false },
  { name: 'Voidrock', top: 0x2e2740, side: 0x241e35, bottom: 0x1b1628, solid: true, opaque: true },
];

// Pre-compute linear face colours once.
for (const b of BLOCKS) {
  if (!b) continue;
  b.col = { top: lin(b.top), side: lin(b.side), bottom: lin(b.bottom) };
}

export const idSolid = (id) => id !== 0 && BLOCKS[id].solid === true;
export const idOpaque = (id) => id !== 0 && BLOCKS[id].opaque === true;
export const idEmissive = (id) => id !== 0 && BLOCKS[id].emissive === true;
export const idClimb = (id) => id === B.LADDER;

/** Hotbar order: the six blocks the player can place. */
export const PALETTE = [B.DUSKGRASS, B.COPPERDIRT, B.SLATE, B.AMBER, B.DOWNWOOD, B.BEACON];

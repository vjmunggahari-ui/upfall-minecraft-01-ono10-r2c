// First-person player: a box body that walks on floors or ceilings, climbs ladders, swims a little, and
// announces when it crosses the Still Line so gravity can turn over.

import { LINE } from './world.js';
import { B } from './blocks.js';

const HALF = 0.32;
const HEIGHT = 1.8;
const EYE = 1.62;

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 48, y: 40, z: 40 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.grav = 1; // +1 pulls down, -1 pulls up
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.onGround = false;
    this.onLadder = false;
    this.inWater = false;
    this.flipEvent = null;
    this.jumpQueued = false;
    this.walkPhase = 0;
    this.sprinting = false;
    this.justLanded = 0;
  }

  spawnAt(x, z) {
    const top = this.world.topAt(Math.floor(x), Math.floor(z));
    this.pos.x = x;
    this.pos.y = top + 1;
    this.pos.z = z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.grav = 1;
    this.roll = 0;
    this.yaw = Math.PI;
    this.pitch = 0.06;
    this.onGround = true;
    this.onLadder = false;
    this.inWater = false;
    this.flipEvent = null;
  }

  bodyMinY(y = this.pos.y) {
    return this.grav > 0 ? y : y - HEIGHT;
  }

  bodyMaxY(y = this.pos.y) {
    return this.grav > 0 ? y + HEIGHT : y;
  }

  centerY() {
    return this.pos.y + this.grav * (HEIGHT / 2);
  }

  eyeY() {
    return this.pos.y + this.grav * EYE;
  }

  eye(out) {
    out.x = this.pos.x;
    out.y = this.eyeY();
    out.z = this.pos.z;
    return out;
  }

  lookDir(out) {
    const cp = Math.cos(this.pitch);
    out.x = -Math.sin(this.yaw) * cp;
    out.y = Math.sin(this.pitch);
    out.z = -Math.cos(this.yaw) * cp;
    return out;
  }

  solidCell(x, y, z) {
    return this.world.solidAt(Math.floor(x), Math.floor(y), Math.floor(z));
  }

  collidesAt(px, py, pz) {
    const minX = Math.floor(px - HALF);
    const maxX = Math.floor(px + HALF);
    const minZ = Math.floor(pz - HALF);
    const maxZ = Math.floor(pz + HALF);
    const minY = Math.floor(this.bodyMinY(py) + 0.001);
    const maxY = Math.floor(this.bodyMaxY(py) - 0.001);
    for (let y = minY; y <= maxY; y++)
      for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) if (this.world.solidAt(x, y, z)) return true;
    return false;
  }

  overlaps(id) {
    const minX = Math.floor(this.pos.x - HALF);
    const maxX = Math.floor(this.pos.x + HALF);
    const minZ = Math.floor(this.pos.z - HALF);
    const maxZ = Math.floor(this.pos.z + HALF);
    const minY = Math.floor(this.bodyMinY() + 0.001);
    const maxY = Math.floor(this.bodyMaxY() - 0.001);
    for (let y = minY; y <= maxY; y++)
      for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) if (this.world.get(x, y, z) === id) return true;
    return false;
  }

  touchingLadder() {
    return this.overlaps(B.LADDER);
  }

  update(dt, input) {
    const steps = Math.max(1, Math.min(6, Math.ceil(dt / 0.009)));
    const h = dt / steps;
    this.flipEvent = null;
    this.justLanded = Math.max(0, this.justLanded - dt);
    for (let i = 0; i < steps; i++) this.step(h, input);

    const target = this.grav < 0 ? Math.PI : 0;
    const k = Math.min(1, dt * 7);
    this.roll += (target - this.roll) * k;
    if (Math.abs(target - this.roll) < 0.002) this.roll = target;

    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += speed * dt * 1.7;
  }

  step(dt, input) {
    const sprint = input.sprint && !this.inWater;
    this.sprinting = sprint;
    this.inWater = this.overlaps(B.WATER);
    this.onLadder = this.touchingLadder();

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    let ix = 0;
    let iz = 0;
    if (input.forward) {
      ix += fx;
      iz += fz;
    }
    if (input.back) {
      ix -= fx;
      iz -= fz;
    }
    if (input.right) {
      ix += rx;
      iz += rz;
    }
    if (input.left) {
      ix -= rx;
      iz -= rz;
    }
    const len = Math.hypot(ix, iz);
    if (len > 0.0001) {
      ix /= len;
      iz /= len;
    }

    let speed = sprint ? 7.0 : 4.4;
    if (this.inWater) speed *= 0.6;
    if (this.onLadder) speed *= 0.7;

    const accel = this.onGround ? 42 : this.inWater ? 16 : 14;
    const tx = ix * speed;
    const tz = iz * speed;
    this.vel.x += (tx - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (tz - this.vel.z) * Math.min(1, accel * dt);

    if (this.onLadder) {
      const climb = (input.forward ? 3.2 : 0) + (input.back ? -3.2 : 0);
      this.vel.y = climb;
      if (input.jump) this.vel.y = 4.4;
    } else if (this.inWater) {
      this.vel.y += -this.grav * 12 * dt;
      this.vel.y *= 1 - Math.min(1, 2.4 * dt);
      if (input.jump) this.vel.y = -this.grav * 4.4;
      this.vel.y = Math.max(-9, Math.min(9, this.vel.y));
    } else {
      this.vel.y -= this.grav * 26 * dt;
      this.vel.y = Math.max(-34, Math.min(34, this.vel.y));
    }

    if (this.jumpQueued) {
      this.jumpQueued = false;
      if (this.onGround && !this.onLadder) {
        this.vel.y = -this.grav * 8.6;
        this.onGround = false;
      }
    }

    const prevCenter = this.centerY();

    this.moveAxis('x', this.vel.x * dt);
    this.moveAxis('z', this.vel.z * dt);
    const hitY = this.moveAxis('y', this.vel.y * dt);
    if (hitY) {
      if (this.vel.y > 0 && this.grav < 0) {
        this.onGround = true;
        if (this.vel.y > 3) this.justLanded = 0.25;
      }
      if (this.vel.y < 0 && this.grav > 0) {
        this.onGround = true;
        if (this.vel.y < -6) this.justLanded = 0.25;
      }
      this.vel.y = 0;
    }
    this.onGround = this.collidesAt(this.pos.x, this.pos.y - this.grav * 0.06, this.pos.z) || this.onGround;
    if (!this.collidesAt(this.pos.x, this.pos.y - this.grav * 0.06, this.pos.z)) this.onGround = false;

    const curCenter = this.centerY();
    if (prevCenter < LINE && curCenter >= LINE && this.grav > 0) this.flip('up');
    else if (prevCenter > LINE && curCenter < LINE && this.grav < 0) this.flip('down');

    // keep the body inside the world's horizontal bounds; the void handles the rest
    if (this.pos.x < -8) this.pos.x = -8;
    if (this.pos.x > 104) this.pos.x = 104;
    if (this.pos.z < -8) this.pos.z = -8;
    if (this.pos.z > 104) this.pos.z = 104;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return false;
    const p = this.pos;
    p[axis] += amount;
    if (this.collidesAt(p.x, p.y, p.z)) {
      p[axis] -= amount;
      return true;
    }
    return false;
  }

  flip(dir) {
    if (dir === 'up' && this.grav > 0) {
      this.grav = -1;
      this.flipEvent = 'up';
      this.onGround = false;
      this.unstick(1);
    } else if (dir === 'down' && this.grav < 0) {
      this.grav = 1;
      this.flipEvent = 'down';
      this.onGround = false;
      this.unstick(-1);
    }
  }

  /** After the body turns over, nudge it out of any block it now overlaps. */
  unstick() {
    if (!this.collidesAt(this.pos.x, this.pos.y, this.pos.z)) return;
    const y0 = this.pos.y;
    for (let i = 1; i <= 14; i++) {
      this.pos.y = y0 + i * 0.28;
      if (!this.collidesAt(this.pos.x, this.pos.y, this.pos.z)) return;
      this.pos.y = y0 - i * 0.28;
      if (!this.collidesAt(this.pos.x, this.pos.y, this.pos.z)) return;
    }
    this.pos.y = y0;
  }

  /** F: a deliberate flip when the Still Line is close. Returns 'up' | 'down' | null. */
  flipAssist() {
    const c = this.centerY();
    if (Math.abs(c - LINE) > 9.5) return null;
    if (this.grav > 0) {
      this.grav = -1;
      this.vel.y = Math.max(this.vel.y, 6.5);
      this.flipEvent = 'up';
      this.onGround = false;
      this.unstick();
      return 'up';
    }
    this.grav = 1;
    this.vel.y = Math.min(this.vel.y, -1.5);
    this.flipEvent = 'down';
    this.onGround = false;
    this.unstick();
    return 'down';
  }

  respawn(x, z) {
    this.spawnAt(x, z);
  }
}

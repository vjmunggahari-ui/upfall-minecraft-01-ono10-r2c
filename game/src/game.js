// UPFALL: the whole game. Mine, build, cross the Still Line, collect three Sky Shards, light the Beacon
// before the Dusk runs out.

import { B, BLOCKS, PALETTE } from './blocks.js';
import { World, WX, WZ, LINE, UNDERSIDE, BEACON, SPAWN, MINY, MAXY } from './world.js';
import { Sky } from './sky.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { Player } from './player.js';
import { raycast } from './raycast.js';

const DUSK_SECONDS = 300;

const tmpEye = { x: 0, y: 0, z: 0 };
const tmpDir = { x: 0, y: 0, z: 1 };

export class Game {
  constructor({ renderer, scene, camera, seed = 7, shot = null }) {
    const THREE = globalThis.THREE;
    this.THREE = THREE;
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.seed = seed >>> 0;
    this.shot = shot;
    this.state = 'title';
    this.sound = new Sound();
    this.hud = new Hud();
    this.sky = new Sky(scene, this.seed);
    this.input = { forward: false, back: false, left: false, right: false, jump: false, sprint: false };
    this.selected = 0;
    this.mined = 0;
    this.shardsHeld = 0;
    this.timeLeft = DUSK_SECONDS;
    this.time = 0;
    this.winTimer = -1;
    this.hintTimer = 0;
    this.locked = false;
    this.pickResult = null;
    this.mouseSens = 0.0022;
    this.frozen = false;

    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.qYawPitch = new THREE.Quaternion();
    this.qRoll = new THREE.Quaternion();
    this.zAxis = new THREE.Vector3(0, 0, 1);

    this.newWorld();
    this.buildHelpers();
    this.bindInput();

    if (this.shot) {
      this.hud.hideScreens();
      this.hud.showHud(true);
      this.state = 'play';
      this.frozen = true;
      this.setupShot(this.shot);
    } else {
      this.hud.screen('title');
    }
    this.clock = new THREE.Clock();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    if (typeof window !== 'undefined') {
      window.__upfall = this;
      window.__ready = true;
    }
  }

  // ---------------------------------------------------------------- world

  newWorld() {
    const THREE = this.THREE;
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    this.world = new World(this.seed);
    this.scene.add(this.world.group);
    if (this.player) this.player.world = this.world;
    else this.player = new Player(this.world);
    this.clearEntities();
    this.createShards();
    this.createBeacon();
    this.player.spawnAt(SPAWN.x, SPAWN.z);
    this.timeLeft = DUSK_SECONDS;
    this.mined = 0;
    this.shardsHeld = 0;
    this.placedShards = 0;
    this.beaconLit = false;
    this.hud.setShards(0);
    this.hud.setSelected(this.selected);
    this.hud.setTime(this.timeLeft);
    this.beaconLightState = 0.4;
  }

  clearEntities() {
    const THREE = this.THREE;
    for (const s of this.shards || []) {
      this.scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    this.shards = [];
    if (this.beam) {
      this.scene.remove(this.beam);
      this.beam.geometry.dispose();
      this.beam.material.dispose();
      this.beam = null;
    }
    void THREE;
  }

  createShards() {
    const THREE = this.THREE;
    const spots = this.world.shardSpots || [];
    this.shards = spots.slice(0, 3).map((s, i) => {
      const geo = new THREE.OctahedronGeometry(0.36, 0);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd88a, fog: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(s.x, s.y, s.z);
      mesh.scale.set(1, 1.55, 1);
      this.scene.add(mesh);
      const light = new THREE.PointLight(0xffb347, 1.5, 8, 2);
      light.position.copy(mesh.position);
      this.scene.add(light);
      return { spot: s, mesh, light, taken: false, index: i };
    });
  }

  createBeacon() {
    const THREE = this.THREE;
    const by = this.world.topAt(BEACON.x, BEACON.z);
    this.beaconY = by + 3.15;
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.34, 1),
      new THREE.MeshBasicMaterial({ color: 0xffc46b, fog: false }),
    );
    core.position.set(BEACON.x + 0.5, this.beaconY, BEACON.z + 0.5);
    this.scene.add(core);
    this.beaconCore = core;
    const light = new THREE.PointLight(0xffb347, 1.1, 34, 2);
    light.position.copy(core.position);
    this.scene.add(light);
    this.beaconLight = light;
  }

  disposeBeacon() {
    if (this.beaconCore) {
      this.scene.remove(this.beaconCore);
      this.beaconCore.geometry.dispose();
      this.beaconCore.material.dispose();
      this.beaconCore = null;
    }
    if (this.beaconLight) {
      this.scene.remove(this.beaconLight);
      this.beaconLight = null;
    }
  }

  buildHelpers() {
    const THREE = this.THREE;
    // targeting box
    const box = new THREE.BoxGeometry(1.005, 1.005, 1.005);
    const edges = new THREE.EdgesGeometry(box);
    const mat = new THREE.LineBasicMaterial({ color: 0xfff0cf, transparent: true, opacity: 0.55, depthTest: true });
    this.targetBox = new THREE.LineSegments(edges, mat);
    this.targetBox.visible = false;
    this.scene.add(this.targetBox);
    box.dispose();

    // block-break particles
    this.particleCount = 140;
    this.pPos = new Float32Array(this.particleCount * 3);
    this.pCol = new Float32Array(this.particleCount * 3);
    this.pVel = new Float32Array(this.particleCount * 3);
    this.pLife = new Float32Array(this.particleCount);
    for (let i = 0; i < this.particleCount; i++) this.pPos[i * 3 + 1] = -999;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    const pm = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.particles = new THREE.Points(pg, pm);
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
    this.pNext = 0;
  }

  // ---------------------------------------------------------------- input

  bindInput() {
    const canvas = this.renderer.domElement;
    this.onKeyDown = (e) => {
      const k = e.code;
      if (k === 'KeyM') {
        this.sound.init();
        this.sound.setMuted(!this.sound.muted);
        return;
      }
      if (this.state === 'title') {
        if (k === 'Enter' || k === 'NumpadEnter') {
          this.start();
          e.preventDefault();
        }
        return;
      }
      if ((this.state === 'win' || this.state === 'lose') && k === 'KeyR') {
        this.restart();
        return;
      }
      if (this.state === 'pause') {
        if (k === 'Escape') this.resume();
        if (k === 'KeyR') this.restart();
        return;
      }
      if (this.state !== 'play') return;
      switch (k) {
        case 'KeyW':
        case 'ArrowUp':
          this.input.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.input.back = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.input.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.input.right = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.input.sprint = true;
          break;
        case 'Space':
          this.input.jump = true;
          this.player.jumpQueued = true;
          e.preventDefault();
          break;
        case 'KeyR':
          this.restart();
          break;
        case 'KeyE':
          this.interact();
          break;
        case 'KeyF': {
          const dir = this.player.flipAssist();
          if (dir) {
            this.sound.init();
            this.sound.flip();
            this.flipFlash = 0.5;
          } else this.flashHint('Get closer to the Still Line to flip.', 2.2);
          break;
        }
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5':
        case 'Digit6':
          this.select(Number(k.slice(5)) - 1);
          break;
        case 'Escape':
          this.pause();
          break;
        default:
          break;
      }
    };
    this.onKeyUp = (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.input.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.input.back = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.input.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.input.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.input.sprint = false;
          break;
        case 'Space':
          this.input.jump = false;
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'play') return;
      if (!this.locked) {
        canvas.requestPointerLock?.();
        return;
      }
      if (e.button === 0) this.mine();
      else if (e.button === 2) this.place();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && this.state === 'play') this.pause();
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || this.state !== 'play') return;
      this.player.yaw -= e.movementX * this.mouseSens;
      this.player.pitch -= e.movementY * this.mouseSens;
      this.player.pitch = Math.max(-1.52, Math.min(1.52, this.player.pitch));
    });

    const resume = document.getElementById('resume');
    if (resume) resume.addEventListener('click', () => this.resume());
    const restart = document.getElementById('restart');
    if (restart) restart.addEventListener('click', () => this.restart());
    const howto = document.getElementById('howto');
    if (howto) howto.addEventListener('click', () => this.hud.toggleHowTo());
    const winAgain = document.getElementById('win-again');
    if (winAgain) winAgain.addEventListener('click', () => this.restart());
    const loseAgain = document.getElementById('lose-again');
    if (loseAgain) loseAgain.addEventListener('click', () => this.restart());
    const title = document.getElementById('title');
    if (title) title.addEventListener('click', () => { if (this.state === 'title') this.start(); });
  }

  select(i) {
    if (i < 0 || i >= PALETTE.length) return;
    this.selected = i;
    this.hud.setSelected(i);
  }

  // ---------------------------------------------------------------- states

  start() {
    this.sound.init();
    this.hud.hideScreens();
    this.hud.showHud(true);
    this.hud.toggleHowTo(false);
    this.state = 'play';
    this.frozen = false;
    this.timeLeft = DUSK_SECONDS;
    this.player.spawnAt(SPAWN.x, SPAWN.z);
    this.renderer.domElement.requestPointerLock?.();
    this.flashHint('Build your way to the Still Line.');
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.hud.screen('pause');
    this.hud.showHud(true);
    if (document.pointerLockElement) document.exitPointerLock();
    this.input.forward = this.input.back = this.input.left = this.input.right = false;
  }

  resume() {
    if (this.state !== 'pause') return;
    this.state = 'play';
    this.hud.hideScreens();
    this.hud.toggleHowTo(false);
    this.renderer.domElement.requestPointerLock?.();
  }

  restart() {
    this.disposeBeacon();
    this.newWorld();
    this.state = 'play';
    this.frozen = false;
    this.hud.hideScreens();
    this.hud.showHud(true);
    this.hud.toggleHowTo(false);
    this.hud.setHint('');
    this.input.forward = this.input.back = this.input.left = this.input.right = false;
    this.renderer.domElement.requestPointerLock?.();
  }

  win() {
    if (this.state !== 'play') return;
    this.state = 'win';
    this.beaconLit = true;
    this.frozen = true;
    this.sound.beacon();
    this.sound.win();
    this.hud.setShards(3);
    this.hud.setHint('');
    for (const s of this.shards) s.light && (s.light.intensity = 0);
    this.winTimer = 1.2;
    if (this.shot) this.winTimer = -1;
  }

  lose(kind) {
    if (this.state !== 'play' || this.shot) return;
    this.state = 'lose';
    this.frozen = true;
    this.sound.lose();
    if (kind === 'void') this.sound.voidFall();
    this.hud.lose(kind);
    this.hud.screen('lose');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  flashHint(text, seconds = 2.5) {
    this.hud.setHint(text);
    this.hintTimer = seconds;
  }

  // ---------------------------------------------------------------- actions

  pick() {
    this.player.eye(tmpEye);
    this.player.lookDir(tmpDir);
    return raycast(this.world, tmpEye.x, tmpEye.y, tmpEye.z, tmpDir.x, tmpDir.y, tmpDir.z, 6.5);
  }

  mine() {
    const hit = this.pick();
    if (!hit) return;
    if (hit.id === B.VOIDROCK || hit.id === B.BEACON) {
      this.flashHint('That stone will not break.');
      return;
    }
    const def = BLOCKS[hit.id];
    this.world.set(hit.x, hit.y, hit.z, B.AIR);
    this.mined++;
    this.sound.init();
    this.sound.breakBlock();
    this.popParticles(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, def.side);
    this.shardCheck();
  }

  place() {
    const hit = this.pick();
    if (!hit) return;
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (!this.world.inside(x, y, z)) return;
    if (this.world.get(x, y, z) !== B.AIR) return;
    if (this.blockHitsPlayer(x, y, z)) return;
    this.world.set(x, y, z, PALETTE[this.selected]);
    this.sound.init();
    this.sound.place();
  }

  blockHitsPlayer(x, y, z) {
    const p = this.player;
    const minBX = x;
    const maxBX = x + 1;
    const minBZ = z;
    const maxBZ = z + 1;
    const minBY = y;
    const maxBY = y + 1;
    const minX = p.pos.x - 0.32;
    const maxX = p.pos.x + 0.32;
    const minZ = p.pos.z - 0.32;
    const maxZ = p.pos.z + 0.32;
    const minY = p.bodyMinY();
    const maxY = p.bodyMaxY();
    return minBX < maxX && maxBX > minX && minBY < maxY && maxBY > minY && minBZ < maxZ && maxBZ > minZ;
  }

  interact() {
    const p = this.player;
    const d = Math.hypot(p.pos.x - (BEACON.x + 0.5), p.pos.z - (BEACON.z + 0.5));
    if (d < 6.5) {
      if (this.placedShards >= 3) {
        this.win();
        return;
      }
      if (this.shardsHeld >= 3) {
        this.placeShardsInBeacon();
        return;
      }
      this.flashHint(`The Beacon is hungry. ${3 - this.shardsHeld} more Sky Shard${this.shardsHeld === 2 ? '' : 's'}.`);
      return;
    }
    this.flashHint('Three Sky Shards light the Beacon at the heart of the ground-world.');
  }

  placeShardsInBeacon() {
    const THREE = this.THREE;
    this.placedShards = 3;
    this.shardsHeld = 3;
    this.sound.shard();
    for (let i = 0; i < 3; i++) {
      const sh = this.shards[i];
      if (!sh) continue;
      sh.light.intensity = 0;
      sh.mesh.position.set(BEACON.x + 0.5 + Math.cos((i / 3) * Math.PI * 2) * 1.05, this.beaconY + Math.sin((i / 3) * Math.PI * 2) * 0.4, BEACON.z + 0.5 + Math.sin((i / 3) * Math.PI * 2) * 1.05);
      sh.mesh.scale.set(0.7, 1.0, 0.7);
    }
    this.beaconLight.intensity = 3.4;
    this.win();
    void THREE;
  }

  shardCheck() {
    for (const s of this.shards) {
      if (s.taken) continue;
      const d = Math.hypot(s.mesh.position.x - this.player.pos.x, s.mesh.position.y - this.player.eyeY(), s.mesh.position.z - this.player.pos.z);
      if (d < 2.4) {
        s.taken = true;
        s.mesh.visible = false;
        s.light.intensity = 0;
        this.shardsHeld++;
        this.hud.setShards(this.shardsHeld);
        this.sound.shard();
        this.flashHint(this.shardsHeld === 3 ? 'All three shards hum. Light the Beacon.' : `Sky Shard ${this.shardsHeld} of 3 — ${s.spot.name}.`, 3.4);
      }
    }
  }

  popParticles(x, y, z, colorHex) {
    const c = new (this.THREE.Color)(colorHex);
    for (let i = 0; i < 10; i++) {
      const idx = this.pNext;
      this.pNext = (this.pNext + 1) % this.particleCount;
      this.pPos[idx * 3] = x;
      this.pPos[idx * 3 + 1] = y;
      this.pPos[idx * 3 + 2] = z;
      this.pVel[idx * 3] = (Math.random() - 0.5) * 3.2;
      this.pVel[idx * 3 + 1] = (Math.random() - 0.5) * 3.2 + 1.4;
      this.pVel[idx * 3 + 2] = (Math.random() - 0.5) * 3.2;
      this.pLife[idx] = 0.6 + Math.random() * 0.4;
      this.pCol[idx * 3] = c.r;
      this.pCol[idx * 3 + 1] = c.g;
      this.pCol[idx * 3 + 2] = c.b;
    }
    this.particles.geometry.attributes.color.needsUpdate = true;
  }

  updateParticles(dt) {
    let any = false;
    for (let i = 0; i < this.particleCount; i++) {
      if (this.pLife[i] <= 0) continue;
      any = true;
      this.pLife[i] -= dt;
      this.pVel[i * 3 + 1] -= 14 * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      if (this.pLife[i] <= 0) this.pPos[i * 3 + 1] = -999;
    }
    if (any) this.particles.geometry.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- per-frame

  loop() {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    if (this.state === 'title') {
      this.updateTitleCamera();
      this.sky.update(dt, this.time, 0.15);
      this.hud.showHud(false);
      return;
    }
    if (this.state === 'pause') {
      this.updateCamera();
      this.sky.update(dt * 0.15, this.time, this.dust());
      return;
    }

    const playing = this.state === 'play';
    if (playing && !this.frozen) {
      this.player.update(dt, this.input);
      if (this.player.flipEvent) {
        this.sound.init();
        this.sound.flip();
        this.flipFlash = 0.55;
      }
      if (this.player.justLanded > 0.29) this.sound.place();
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.lose('dusk');
      }
      const py = this.player.pos.y;
      if (py < -23 || py > 104) this.lose('void');
      this.shardCheck();
      this.updateTarget();
    } else {
      this.updateTarget();
    }

    if (this.winTimer > 0) {
      this.winTimer -= dt;
      if (this.winTimer <= 0) {
        this.hud.winStats(this.timeLeft, this.mined, 3);
        this.hud.screen('win');
        if (document.pointerLockElement) document.exitPointerLock();
        this.winTimer = -1;
      }
    }

    this.updateCamera();
    this.animateEntities(dt);
    this.sky.update(dt, this.time, this.dust());
    this.updateParticles(dt);
    this.updateHud(dt);
    this.sound.update(dt);
    if (this.flipFlash > 0) this.flipFlash = Math.max(0, this.flipFlash - dt);
  }

  dust() {
    return Math.min(1, Math.max(0, 1 - this.timeLeft / DUSK_SECONDS));
  }

  updateTitleCamera() {
    const t = this.time * 0.08;
    const r = 34;
    this.camera.position.set(48 + Math.cos(t) * r, 33 + Math.sin(t * 0.6) * 2, 48 + Math.sin(t) * r);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(48, 48, 48);
  }

  updateCamera() {
    const p = this.player;
    this.player.eye(tmpEye);
    this.camera.position.set(tmpEye.x, tmpEye.y, tmpEye.z);
    this.euler.set(p.pitch, p.yaw, 0, 'YXZ');
    this.qYawPitch.setFromEuler(this.euler);
    this.qRoll.setFromAxisAngle(this.zAxis, p.roll);
    this.camera.quaternion.copy(this.qYawPitch).multiply(this.qRoll);
    const fov = this.camera.fov;
    const want = p.grav < 0 ? 74 : 72;
    if (Math.abs(fov - want) > 0.1) {
      this.camera.fov = want;
      this.camera.updateProjectionMatrix();
    }
    this.camera.up.set(0, 1, 0);
  }

  updateTarget() {
    if (this.frozen) {
      this.targetBox.visible = false;
      return;
    }
    const hit = this.pick();
    this.pickResult = hit;
    if (hit) {
      this.targetBox.visible = true;
      this.targetBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else this.targetBox.visible = false;
  }

  animateEntities(dt) {
    const t = this.time;
    for (const s of this.shards) {
      if (s.taken) continue;
      s.mesh.rotation.y += dt * 0.9;
      s.mesh.position.y = s.spot.y + Math.sin(t * 1.4 + s.index) * 0.12;
      s.light.position.copy(s.mesh.position);
      s.light.intensity = 1.3 + Math.sin(t * 2 + s.index) * 0.35;
    }
    if (this.beaconCore) {
      this.beaconCore.rotation.y += dt * 0.5;
      const lit = this.beaconLit;
      const target = lit ? 9 : 1.0 + Math.sin(t * 1.6) * 0.15;
      this.beaconLight.intensity += (target - this.beaconLight.intensity) * Math.min(1, dt * 2.2);
      const sc = lit ? 1.7 + Math.sin(t * 3) * 0.08 : 1;
      this.beaconCore.scale.setScalar(sc);
      if (lit && !this.beam) {
        const g = new globalThis.THREE.CylinderGeometry(0.55, 1.5, 90, 10, 1, true);
        const m = new globalThis.THREE.MeshBasicMaterial({
          color: 0xffc46b,
          transparent: true,
          opacity: 0.22,
          blending: globalThis.THREE.AdditiveBlending,
          depthWrite: false,
          side: globalThis.THREE.DoubleSide,
          fog: false,
        });
        this.beam = new globalThis.THREE.Mesh(g, m);
        this.beam.position.set(BEACON.x + 0.5, this.beaconY + 45, BEACON.z + 0.5);
        this.scene.add(this.beam);
      }
      if (this.beam) this.beam.material.opacity = 0.16 + Math.sin(t * 2.4) * 0.05;
    }
  }

  updateHud(dt) {
    this.hud.setTime(this.timeLeft);
    this.hud.setShards(this.shardsHeld);
    if (this.state !== 'play' || this.frozen) return;
    this.hintTimer -= dt;
    if (this.hintTimer > 0) return;
    const p = this.player;
    const nearBeacon = Math.hypot(p.pos.x - (BEACON.x + 0.5), p.pos.z - (BEACON.z + 0.5)) < 6.5;
    const nearLine = Math.abs(p.centerY() - LINE) < 9.5;
    if (this.shardsHeld >= 3 && nearBeacon) this.hud.setHint('E · place the shards in the Beacon');
    else if (nearBeacon && this.shardsHeld < 3) this.hud.setHint(`The Beacon needs ${3 - this.shardsHeld} more Sky Shard${this.shardsHeld === 2 ? '' : 's'}.`);
    else if (p.grav < 0) this.hud.setHint(nearLine ? 'F · flip back down to the ground-world' : 'Walk the Undertop — mind the edges, and find the Down-Tree and the Skyheart.');
    else if (nearLine) this.hud.setHint('F · flip gravity here, or build up through the Still Line');
    else this.hud.setHint('Mine blocks · build a stair up to the Still Line');
  }

  // ---------------------------------------------------------------- shots

  setupShot(name) {
    const p = this.player;
    const groundAt = (x, z) => this.world.topAt(Math.floor(x), Math.floor(z));
    this.hud.setHint('');
    this.sound.init = () => {};
    this.timeLeft = 210;
    if (name === 'vista') {
      const z = 90;
      p.pos.x = 41;
      p.pos.z = z;
      p.pos.y = groundAt(41, z) + 1;
      p.grav = 1;
      p.roll = 0;
      p.yaw = 0.06;
      p.pitch = 0.31;
      this.timeLeft = 196;
    } else if (name === 'flip') {
      p.pos.x = 48;
      p.pos.y = 50.2;
      p.pos.z = 54;
      p.grav = -1;
      p.roll = 2.55;
      p.yaw = 0.0;
      p.pitch = 0.28;
      p.vel.y = 6;
      this.timeLeft = 178;
      this.shardsHeld = 1;
      this.hud.setShards(1);
    } else if (name === 'undertop') {
      const bx = 45;
      const bz = 57;
      this.world.set(bx, 55, bz, B.BEACON);
      this.world.set(bx + 1, 55, bz, B.BEACON);
      this.world.set(bx + 1, 55, bz + 1, B.COPPERDIRT);
      this.world.set(bx + 2, 55, bz + 1, B.COPPERDIRT);
      this.world.set(bx + 2, 55, bz, B.DUSKGRASS);
      this.world.set(bx, 54, bz + 1, B.SLATE);
      p.pos.x = 48.5;
      p.pos.y = UNDERSIDE;
      p.pos.z = 64;
      p.grav = -1;
      p.roll = Math.PI;
      p.yaw = 0;
      p.pitch = -0.26;
      this.timeLeft = 152;
      this.shardsHeld = 2;
      this.hud.setShards(2);
    } else if (name === 'beacon') {
      this.timeLeft = 64;
      this.shardsHeld = 3;
      this.placedShards = 3;
      this.hud.setShards(3);
      for (const s of this.shards) {
        s.taken = true;
        s.mesh.visible = false;
        s.light.intensity = 0;
      }
      this.beaconLit = true;
      this.beaconLight.intensity = 12;
      this.beaconCore.scale.setScalar(1.9);
      for (let i = 0; i < 3; i++) {
        const sh = this.shards[i];
        if (!sh) continue;
        sh.taken = true;
        sh.mesh.visible = true;
        sh.light.intensity = 1.2;
        const a = (i / 3) * Math.PI * 2;
        sh.mesh.position.set(BEACON.x + 0.5 + Math.cos(a) * 1.15, this.beaconY + Math.sin(a) * 0.5, BEACON.z + 0.5 + Math.sin(a) * 1.15);
        sh.mesh.scale.set(0.65, 0.95, 0.65);
        sh.light.position.copy(sh.mesh.position);
      }
      p.pos.x = 48;
      p.pos.z = 41;
      p.pos.y = groundAt(48, 41) + 1;
      p.grav = 1;
      p.roll = 0;
      p.yaw = 0;
      p.pitch = 0.12;
      this.animateEntities(0);
    }
    this.hud.setTime(this.timeLeft);
    this.updateCamera();
  }

  teleport(x, y, z) {
    this.player.pos.x = x;
    this.player.pos.y = y;
    this.player.pos.z = z;
    this.player.vel.x = this.player.vel.y = this.player.vel.z = 0;
  }
}

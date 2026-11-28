// The HUD and screens: a dusk sun-bar, shard pips, a hotbar, one contextual hint, and the title, pause,
// win and lose panels. Pure DOM, updated only when a value changes.

import { B, BLOCKS, PALETTE } from './blocks.js';

export class Hud {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      fill: document.getElementById('duskfill'),
      time: document.getElementById('dusktime'),
      count: document.getElementById('shardcount'),
      pips: Array.from(document.querySelectorAll('.shard')),
      slots: document.getElementById('slots'),
      hotname: document.getElementById('hotname'),
      hint: document.getElementById('hint'),
      title: document.getElementById('title'),
      pause: document.getElementById('pause'),
      win: document.getElementById('win'),
      lose: document.getElementById('lose'),
      winTime: document.getElementById('win-time'),
      winMined: document.getElementById('win-mined'),
      winShards: document.getElementById('win-shards'),
      loseTitle: document.getElementById('lose-title'),
      loseSub: document.getElementById('lose-sub'),
      loseKicker: document.getElementById('lose-kicker'),
      howto: document.getElementById('howtobox'),
    };
    this.lastTime = -1;
    this.lastShards = -1;
    this.lastSel = -1;
    this.lastHint = null;
    this.buildSlots();
  }

  buildSlots() {
    const names = ['1', '2', '3', '4', '5', '6'];
    this.el.slots.innerHTML = '';
    PALETTE.forEach((id, i) => {
      const div = document.createElement('div');
      div.className = 'slot';
      div.dataset.i = String(i);
      const sw = document.createElement('span');
      sw.className = 'swatch';
      const def = BLOCKS[id];
      sw.style.background = `linear-gradient(160deg, #${def.top.toString(16).padStart(6, '0')}, #${def.side.toString(16).padStart(6, '0')})`;
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = names[i];
      div.appendChild(num);
      div.appendChild(sw);
      div.title = def.name;
      this.el.slots.appendChild(div);
    });
    this.slotEls = Array.from(this.el.slots.children);
  }

  showHud(on) {
    this.el.hud.classList.toggle('on', on);
  }

  setTime(sec) {
    if (Math.abs(sec - this.lastTime) < 0.2) return;
    this.lastTime = sec;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    this.el.time.textContent = `${m}:${String(s).padStart(2, '0')}`;
    this.el.fill.style.width = `${Math.max(0, Math.min(1, sec / 300)) * 100}%`;
    this.el.fill.style.background =
      sec < 45 ? 'linear-gradient(90deg, #7d4bc0, #ff6b6b)' : 'linear-gradient(90deg, #ff9a3c, #ffc46b 55%, #ffe2a8)';
  }

  setShards(n) {
    if (n === this.lastShards) return;
    this.lastShards = n;
    this.el.count.textContent = `${n} / 3`;
    for (let i = 0; i < 3; i++) this.el.pips[i].classList.toggle('have', i < n);
  }

  setSelected(i) {
    if (i === this.lastSel) return;
    this.lastSel = i;
    this.slotEls.forEach((el, k) => el.classList.toggle('sel', k === i));
    this.el.hotname.textContent = BLOCKS[PALETTE[i]].name;
  }

  setHint(text) {
    if (text === this.lastHint) return;
    this.lastHint = text;
    if (text) {
      this.el.hint.textContent = text;
      this.el.hint.classList.add('on');
    } else this.el.hint.classList.remove('on');
  }

  screen(name) {
    for (const s of ['title', 'pause', 'win', 'lose']) this.el[s].classList.toggle('show', s === name);
    if (name) this.el[name].classList.add('show');
  }

  hideScreens() {
    for (const s of ['title', 'pause', 'win', 'lose']) this.el[s].classList.remove('show');
  }

  winStats(sec, mined, shards) {
    this.el.winTime.textContent = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    this.el.winMined.textContent = String(mined);
    this.el.winShards.textContent = `${shards} / 3`;
  }

  lose(kind) {
    if (kind === 'void') {
      this.el.loseKicker.textContent = 'the void takes you';
      this.el.loseTitle.textContent = 'YOU FELL';
      this.el.loseSub.textContent = 'The ground ran out. Press R to try again.';
    } else {
      this.el.loseKicker.textContent = 'the dusk wins';
      this.el.loseTitle.textContent = 'THE LIGHT DIED';
      this.el.loseSub.textContent = 'The last of the dusk drained away. Press R to try again.';
    }
  }

  toggleHowTo(show) {
    this.el.howto.classList.toggle('hidden', !show);
  }

  get hintText() {
    return this.el.hint.textContent;
  }

  /** Convenience for tests and shots. */
  get shardText() {
    return this.el.count.textContent;
  }

  static blockName(id) {
    return id === B.AIR ? 'Air' : BLOCKS[id].name;
  }
}

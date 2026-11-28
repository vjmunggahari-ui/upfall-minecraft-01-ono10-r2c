// Entry point: build the renderer, then hand the scene to the game. ?seed= chooses the world and
// ?shot=vista|flip|undertop|beacon puts the camera where the screenshots are taken from.

import { createRenderer } from './renderer.js';
import { Game } from './game.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 7;
const shot = params.get('shot');

const canvasHost = document.getElementById('app');
if (!window.THREE) {
  canvasHost.innerHTML =
    '<div style="position:absolute;inset:0;display:grid;place-items:center;color:#ffd9a0;font:14px system-ui">' +
    'UPFALL could not start: three.js did not load.</div>';
} else {
  const { renderer, scene, camera } = createRenderer();
  const game = new Game({ renderer, scene, camera, seed, shot });
  window.__game = game;
}

// A small note if WebGL is unavailable, rather than a black page.
window.addEventListener('error', (e) => {
  const box = document.getElementById('boot-error');
  if (!box) return;
  box.textContent = String(e.message || e.error || 'error');
});

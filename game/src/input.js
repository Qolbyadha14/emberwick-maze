// Input: WASD/arrows held or tapped, Shift to sprint, C for chalk,
// click a mapped corridor (maze or minimap) to path there. One-shot
// actions are queued for main.js so phases can decide what they mean.

const KEY_DIRS = {
  ArrowUp: 'N', KeyW: 'N',
  ArrowRight: 'E', KeyD: 'E',
  ArrowDown: 'S', KeyS: 'S',
  ArrowLeft: 'W', KeyA: 'W',
};

export function createInput(canvas, onCellClick) {
  const held = [];
  const actions = [];
  let sprint = false;

  window.addEventListener('keydown', (ev) => {
    if (KEY_DIRS[ev.code]) {
      ev.preventDefault();
      if (!held.includes(KEY_DIRS[ev.code])) held.push(KEY_DIRS[ev.code]);
      actions.push({ type: 'dirTap', dir: KEY_DIRS[ev.code] });
    } else if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') {
      sprint = true;
    } else if (ev.code === 'Enter' || ev.code === 'Space') {
      ev.preventDefault();
      actions.push({ type: 'confirm' });
    } else if (ev.code === 'KeyC') actions.push({ type: 'chalk' });
    else if (ev.code === 'KeyM') actions.push({ type: 'mute' });
    else if (ev.code === 'KeyP' || ev.code === 'Escape') actions.push({ type: 'pause' });
    else if (ev.code === 'KeyR') actions.push({ type: 'restart' });
    else if (ev.code === 'KeyN') actions.push({ type: 'newSeed' });
    else if (ev.code === 'KeyH') actions.push({ type: 'help' });
  });
  window.addEventListener('keyup', (ev) => {
    if (KEY_DIRS[ev.code]) {
      const i = held.indexOf(KEY_DIRS[ev.code]);
      if (i >= 0) held.splice(i, 1);
    }
    if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') sprint = false;
  });
  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / rect.width * 1280;
    const y = (ev.clientY - rect.top) / rect.height * 720;
    actions.push({ type: 'click', x, y, button: ev.button });
    if (onCellClick) onCellClick(x, y);
  });

  return {
    // Most recently pressed direction wins; taps are handled as actions.
    get dir() { return held.length ? held[held.length - 1] : null; },
    get sprint() { return sprint; },
    drainActions() { return actions.splice(0, actions.length); },
  };
}

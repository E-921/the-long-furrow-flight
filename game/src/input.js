// input.js — keyboard and mouse for The Long Furrow.
// Mouse position steers (bank and pitch), holding the mouse or SPACE sprays.
// Keys cover throttle, divert, chart, pause, mute and board navigation.

export const KEY_BINDINGS = [
  { keys: 'Mouse', action: 'Bank and pitch the duster' },
  { keys: 'Hold mouse / SPACE', action: 'Open the spray boom' },
  { keys: 'A D or Left Right', action: 'Bank without the mouse' },
  { keys: 'W S or Up Down', action: 'Pitch without the mouse' },
  { keys: 'SHIFT / CTRL', action: 'Throttle up / throttle down' },
  { keys: 'V', action: 'Answer a priced divert offer' },
  { keys: 'C', action: 'Field chart overlay' },
  { keys: 'B', action: 'Bolt on the highlighted refit at the board' },
  { keys: 'T', action: 'Pay for airframe repairs at the board' },
  { keys: 'P or ESC', action: 'Pause and controls' },
  { keys: 'M / N', action: 'Mute sound / toggle the chord pad' },
  { keys: '[ ]', action: 'Volume down / up' },
  { keys: 'ENTER', action: 'Fly the highlighted contract' },
  { keys: 'R', action: 'Restart the sortie' },
];

export function createInput(canvas) {
  const input = {
    bank: 0, pitch: 0, throttleDelta: 0, spray: false,
    mouseX: 0.5, mouseY: 0.5, mouseSeen: false,
    pressed: new Set(), held: new Set(),
  };
  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (!event.repeat) input.pressed.add(key);
    input.held.add(key);
  }
  function onKeyUp(event) { input.held.delete(event.key.toLowerCase()); }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) / Math.max(1, rect.width);
    input.mouseY = (event.clientY - rect.top) / Math.max(1, rect.height);
    input.mouseSeen = true;
  }
  function onMouseDown(event) { onMouseMove(event); input.held.add('mouse'); input.pressed.add('mouse'); }
  function onMouseUp() { input.held.delete('mouse'); }
  function onTouchMove(event) {
    const touch = event.touches[0];
    if (!touch) return;
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (touch.clientX - rect.left) / Math.max(1, rect.width);
    input.mouseY = (touch.clientY - rect.top) / Math.max(1, rect.height);
    input.mouseSeen = true;
    event.preventDefault();
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchstart', onTouchMove, { passive: false });

  input.poll = function pollInput() {
    let bank = 0;
    let pitch = 0;
    if (input.mouseSeen) {
      bank += (input.mouseX - 0.5) * 2.2;
      pitch += (0.5 - input.mouseY) * 1.8;
    }
    if (input.held.has('a') || input.held.has('arrowleft')) bank -= 1;
    if (input.held.has('d') || input.held.has('arrowright')) bank += 1;
    if (input.held.has('w') || input.held.has('arrowup')) pitch += 1;
    if (input.held.has('s') || input.held.has('arrowdown')) pitch -= 1;
    input.bank = Math.max(-1, Math.min(1, bank));
    input.pitch = Math.max(-1, Math.min(1, pitch));
    input.throttleDelta = 0;
    if (input.held.has('shift')) input.throttleDelta += 1;
    if (input.held.has('control')) input.throttleDelta -= 1;
    input.spray = input.held.has(' ') || input.held.has('mouse');
    return input;
  };
  input.wasPressed = function wasPressed(key) { return input.pressed.has(key.toLowerCase()); };
  input.endFrame = function endFrame() { input.pressed.clear(); };
  input.detach = function detach() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
  };
  return input;
}

export function boardNavigation(input) {
  return {
    up: input.wasPressed('arrowup') || input.wasPressed('w'),
    down: input.wasPressed('arrowdown') || input.wasPressed('s'),
    left: input.wasPressed('arrowleft') || input.wasPressed('a'),
    right: input.wasPressed('arrowright') || input.wasPressed('d'),
    confirm: input.wasPressed('enter'),
    buy: input.wasPressed('b'),
    repair: input.wasPressed('t'),
    back: input.wasPressed('escape'),
  };
}

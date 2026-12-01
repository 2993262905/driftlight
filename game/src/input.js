// 键盘 + 鼠标输入层：只负责收集状态，不解释含义。
// "pressed" 是这一帧刚按下的键，主循环读完调用 endFrame() 清空，避免一次按键触发多次。

const BLOCK_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export function createInput(canvas, onFirstGesture) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, pressed: false, released: false, wheel: 0 };
  let gestured = false;

  const gesture = () => {
    if (gestured) return;
    gestured = true;
    onFirstGesture?.();
  };

  const onKeyDown = (event) => {
    if (BLOCK_DEFAULT.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
    gesture();
  };
  const onKeyUp = (event) => {
    keys.delete(event.code);
  };
  const onMouseMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  };
  const onMouseDown = (event) => {
    if (event.button === 0) {
      mouse.down = true;
      mouse.pressed = true;
    }
    gesture();
  };
  const onMouseUp = (event) => {
    if (event.button === 0) mouse.down = false;
  };
  const onWheel = (event) => {
    mouse.wheel += Math.sign(event.deltaY);
    event.preventDefault();
  };
  const onBlur = () => {
    keys.clear();
    mouse.down = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    isDown: (code) => keys.has(code),
    takePress: (code) => pressed.delete(code),
    hasPress: (code) => pressed.has(code),
    /** 方向轴，同时支持 WASD 与方向键。 */
    axis() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    hasAnyPress: () => pressed.size > 0,
    takeClick() {
      if (!mouse.pressed) return false;
      mouse.pressed = false;
      return true;
    },
    takeWheel() {
      const value = mouse.wheel;
      mouse.wheel = 0;
      return value;
    },
    endFrame() {
      pressed.clear();
      mouse.pressed = false;
      mouse.wheel = 0;
    },
  };
}

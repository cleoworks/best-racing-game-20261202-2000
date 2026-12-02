// Sunset GP — keyboard and mouse input. One job: read the player's intent.
// Arrow keys / WASD drive, Space brakes, P pauses, R restarts, M mutes,
// Enter confirms, T returns to the title. The title screen is clickable:
// car cards, track cards and the START button. `pressed` reports keys hit
// since the last frame so menus react once per press.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];

  const down = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!keys.has(event.key)) pressed.add(event.key);
    keys.add(event.key);
  };
  const up = (event) => {
    keys.delete(event.key);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    clicks.push({ x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY });
  });

  function held(key) {
    return keys.has(key);
  }

  return {
    drive() {
      return {
        left: held('ArrowLeft') || held('a') || held('A'),
        right: held('ArrowRight') || held('d') || held('D'),
        up: held('ArrowUp') || held('w') || held('W'),
        down: held('ArrowDown') || held('s') || held('S') || held(' '),
      };
    },
    wasPressed(key) {
      return pressed.has(key);
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    endFrame() {
      pressed.clear();
    },
  };
}

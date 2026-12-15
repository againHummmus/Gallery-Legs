// Physical keys, so A and D work in any keyboard layout.
const KEYS = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
const MIN_WALK = 320; // ms, a quick tap still makes a visible step
const HOLD = 220; // ms after which a press on a painting means walking, not a click
const WHEEL_WALK = 180; // ms of walking per wheel event

export class Controls {
  #held = new Map(); // source -> direction, the latest one wins
  #tail = { direction: 0, until: 0 };

  #pending = null; // a press that may turn out to be a click

  /**
   * @param pressKind (event) => 'walk' | 'click' | 'either', what a press there can mean
   * @param onClick (event) => void
   * @param onWheel (event) => boolean, true when it took the wheel for something else than walking
   */
  constructor(element, { pressKind, onClick, onWheel }) {
    addEventListener('keydown', (event) => {
      if (!(event.code in KEYS) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (!event.repeat) this.#press(event.code, KEYS[event.code]);
    });
    addEventListener('keyup', (event) => this.#held.delete(event.code));
    addEventListener('blur', () => this.#held.clear());

    const side = (event) => (event.clientX < innerWidth / 2 ? -1 : 1);
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      element.setPointerCapture(event.pointerId);
      const kind = pressKind(event);
      if (kind === 'walk') return this.#press('pointer', side(event));
      const pending = { direction: side(event) };
      if (kind === 'either') {
        pending.timer = setTimeout(() => {
          this.#pending = null;
          this.#press('pointer', pending.direction);
        }, HOLD);
      }
      this.#pending = pending;
    });
    element.addEventListener('pointermove', (event) => {
      if (event.isPrimary && this.#pending) this.#pending.direction = side(event);
      if (event.isPrimary && this.#held.has('pointer')) this.#held.set('pointer', side(event));
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, (event) => {
        if (!event.isPrimary) return;
        this.#held.delete('pointer');
        if (!this.#pending) return;
        clearTimeout(this.#pending.timer);
        this.#pending = null;
        if (type === 'pointerup') onClick(event);
      });
    }
    element.addEventListener('contextmenu', (event) => event.preventDefault());

    element.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        if (onWheel?.(event)) return;
        const amount = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (amount) this.#tail = { direction: Math.sign(amount), until: performance.now() + WHEEL_WALK };
      },
      { passive: false },
    );
  }

  #press(source, direction) {
    this.#held.delete(source);
    this.#held.set(source, direction);
    this.#tail = { direction, until: performance.now() + MIN_WALK };
  }

  /** -1 walking left, 1 walking right, 0 standing. */
  get direction() {
    if (this.#held.size) return [...this.#held.values()].at(-1);
    return performance.now() < this.#tail.until ? this.#tail.direction : 0;
  }
}

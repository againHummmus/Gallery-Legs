// Physical keys, so A and D work in any keyboard layout.
const KEYS = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
const MIN_WALK = 320; // ms, a quick tap still makes a visible step
const HOLD = 220; // ms after which a press on a painting means walking, not a click
const WHEEL_WALK = 180; // ms of walking per wheel event
const DRAG = 8; // px a finger or the mouse moves before a press means dragging, not a click

export class Controls {
  #held = new Map(); // source -> direction, the latest one wins
  #tail = { direction: 0, until: 0 };

  #pending = null; // a press that may turn out to be a click
  #points = new Map(); // pointerId -> { x, y }, everything touching the screen
  #pinching = false; // until every finger is lifted

  /**
   * @param pressKind (event) => 'walk' | 'click' | 'either', what a press there can mean
   * @param onClick (event) => void
   * @param onWheel (event) => boolean, true when it took the wheel for something else than walking
   * @param onPinch (factor, x, y, dx, dy) => void: two fingers spread by factor around x, y, moved by dx, dy
   * @param onDrag (dx, dy) => boolean, for a press that could only be a click: true when it moved something
   */
  constructor(element, { pressKind, onClick, onWheel, onPinch, onDrag }) {
    addEventListener('keydown', (event) => {
      if (!(event.code in KEYS) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (!event.repeat) this.#press(event.code, KEYS[event.code]);
    });
    addEventListener('keyup', (event) => this.#held.delete(event.code));
    addEventListener('blur', () => this.#held.clear());

    const side = (event) => (event.clientX < innerWidth / 2 ? -1 : 1);
    element.addEventListener('pointerdown', (event) => {
      this.#points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.#points.size === 2 && onPinch) {
        // A second finger: neither a click nor walking, but a pinch.
        clearTimeout(this.#pending?.timer);
        this.#pending = null;
        this.#held.delete('pointer');
        this.#pinching = true;
        element.setPointerCapture(event.pointerId);
        return;
      }
      if (event.button !== 0 || !event.isPrimary) return;
      element.setPointerCapture(event.pointerId);
      const kind = pressKind(event);
      if (kind === 'walk') return this.#press('pointer', side(event));
      const pending = { direction: side(event), kind, x: event.clientX, y: event.clientY, dragging: false };
      if (kind === 'either') {
        pending.timer = setTimeout(() => {
          this.#pending = null;
          this.#press('pointer', pending.direction);
        }, HOLD);
      }
      this.#pending = pending;
    });
    element.addEventListener('pointermove', (event) => {
      const point = this.#points.get(event.pointerId);
      if (point) {
        const [a, b] = [...this.#points.values()];
        const before = this.#pinching && b && { mid: midpoint(a, b), distance: distance(a, b) };
        const dx = event.clientX - point.x;
        const dy = event.clientY - point.y;
        point.x = event.clientX;
        point.y = event.clientY;
        if (before) {
          const mid = midpoint(a, b);
          onPinch(distance(a, b) / before.distance, mid.x, mid.y, mid.x - before.mid.x, mid.y - before.mid.y);
          return;
        }
        const pending = this.#pending;
        if (event.isPrimary && pending?.kind === 'click' && onDrag) {
          // A press that can only be a click moved: maybe it drags what is looked at.
          pending.dragging ||= Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > DRAG;
          if (pending.dragging && onDrag(dx, dy)) pending.dragged = true;
        }
      }
      if (event.isPrimary && this.#pending) this.#pending.direction = side(event);
      if (event.isPrimary && this.#held.has('pointer')) this.#held.set('pointer', side(event));
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, (event) => {
        if (type !== 'lostpointercapture') this.#points.delete(event.pointerId);
        if (this.#points.size === 0) this.#pinching = false;
        if (!event.isPrimary) return;
        this.#held.delete('pointer');
        if (!this.#pending) return;
        const pending = this.#pending;
        clearTimeout(pending.timer);
        this.#pending = null;
        if (type === 'pointerup' && !pending.dragged) onClick(event);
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

const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a, b) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

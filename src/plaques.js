// Wall plaques: museum-sized, so too small to read until clicked and looked at up close.
// And the signs that point to the next hall's doorway. Both are HTML laid over the
// scene and scaled with the camera, so their text stays sharp however close one comes.
import { SIGN } from './gallery.js';

const UNIT = 8; // CSS pixels per world unit inside a plaque, before scaling
const WIDTH = 52; // world units: about 25 cm next to the visitor
const GAP = 24; // world units between the painting and its plaque
const NEAR = 8; // plaques kept on the wall on either side of the nearest painting

// The arrow from the design, cil:arrow-right.
const ARROW = `<svg viewBox="0 0 19.626 11.043" aria-hidden="true"><path d="M14.104 0L13.176 0.928L17.114 4.866H0V6.178H17.114L13.176 10.115L14.104 11.043L19.626 5.522L14.104 0Z"/></svg>`;

function createSign(hall) {
  const element = document.createElement('div');
  element.className = 'door-sign';
  element.style.width = `${SIGN.width * UNIT}px`;
  element.style.height = `${SIGN.height * UNIT}px`;
  const name = document.createElement('span');
  name.textContent = hall.name;
  element.append(name);
  element.insertAdjacentHTML('beforeend', ARROW);
  return element;
}

function create(item) {
  const element = document.createElement('div');
  element.className = 'plaque';
  element.style.width = `${WIDTH * UNIT}px`;
  const line = (className, text) => {
    if (!text) return;
    const p = document.createElement('p');
    p.className = className;
    p.textContent = text;
    element.append(p);
  };
  line('plaque-artist', item.artist);
  line('plaque-life', item.life);
  line('plaque-title', item.title);
  line('plaque-date', item.date);
  line('plaque-medium', item.medium);
  return element;
}

export class Plaques {
  #shown = new Map(); // painting -> element
  #signs = new Map(); // painting followed by a doorway -> its sign
  // Layout size changes only when the text does (fonts arriving), not with the camera.
  #sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) target.plaque.height = target.offsetHeight / UNIT;
  });

  constructor(container) {
    this.container = container;
  }

  /** Hangs the plaques of the paintings near the visitor and moves them with the camera. */
  update(items, current, toScreenX, toScreenY, pixelsPerUnit) {
    const near = new Set(items.slice(Math.max(0, current - NEAR), current + NEAR + 1));
    for (const [item, element] of this.#shown) {
      if (near.has(item)) continue;
      this.#sizes.unobserve(element);
      element.remove();
      this.#shown.delete(item);
    }
    for (const [item, element] of this.#signs) {
      if (near.has(item)) continue;
      element.remove();
      this.#signs.delete(item);
    }

    const zoom = pixelsPerUnit / UNIT;
    for (const item of near) {
      if (item.door) {
        let sign = this.#signs.get(item);
        if (!sign) {
          sign = createSign(item.door);
          this.container.append(sign);
          this.#signs.set(item, sign);
        }
        const signLeft = toScreenX(item.x + item.width / 2 + SIGN.offset);
        sign.style.transform = `translate(${signLeft}px, ${toScreenY(-SIGN.top)}px) scale(${zoom})`;
      }

      let element = this.#shown.get(item);
      if (!element) {
        element = create(item);
        this.container.append(element);
        item.plaque = { isPlaque: true, painting: item, width: WIDTH, height: element.offsetHeight / UNIT };
        element.plaque = item.plaque;
        this.#sizes.observe(element);
        this.#shown.set(item, element);
      }
      // Under the painting, from its left edge.
      const plaque = item.plaque;
      plaque.x = item.x - item.width / 2 + WIDTH / 2;
      plaque.y = item.y - item.height / 2 - GAP - plaque.height / 2;
      const left = toScreenX(plaque.x - WIDTH / 2);
      const top = toScreenY(plaque.y + plaque.height / 2);
      element.style.transform = `translate(${left}px, ${top}px) scale(${zoom})`;
    }
  }

  /** Takes every plaque and sign off the wall, for another hall. */
  clear() {
    for (const element of [...this.#shown.values(), ...this.#signs.values()]) element.remove();
    this.#sizes.disconnect();
    this.#shown.clear();
    this.#signs.clear();
  }

  /** The plaque at a world position, if any. */
  at(x, y) {
    for (const { plaque } of this.#shown.keys()) {
      if (Math.abs(x - plaque.x) <= plaque.width / 2 && Math.abs(y - plaque.y) <= plaque.height / 2) return plaque;
    }
    return null;
  }
}

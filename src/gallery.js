import * as THREE from 'three';
import { DOOR, Doorway, Extinguisher, Socket } from './fixtures.js';
import { hallBehind, hash } from './halls.js';
import { Painting, QUALITY, lightPaintings } from './painting.js';

const PREFETCH = 10; // request a batch / load images this many paintings ahead
const KEEP = 14; // free GPU memory beyond this distance
export const GAP = 320;
// The museum recommends 843px, it is usually already cached. The larger sizes are
// the biggest it serves for public domain works.
const WALL_WIDTH = 843;
export const CLOSE_UP_WIDTHS = [1686, 1200];
const START = -0.276; // left edge of the first painting, in view widths from the centre

// After the 20th work of every batch a doorway leads to another hall. Batches come
// in the same order every session, so a door is always after the same work.
const DOOR_AFTER = 19; // index in the batch
// From the design: sign, then the doorway, then wall up to the next work.
export const SIGN = { offset: 263, width: 140, height: 29, top: 689 };
const DOOR_OFFSET = 426; // from the work's right edge to the doorway
const DOOR_SPACE = DOOR_OFFSET + DOOR.width + 300;
const SOCKET_CHANCE = 0.07; // of a gap having a power socket, for fun

// Size and hanging height follow the three paintings in the design.
const HANGS = [
  { area: 493 * 626, centerY: 435 },
  { area: 628 * 336, centerY: 460 },
  { area: 340 * 451, centerY: 463 },
  { area: 250000, centerY: 450 },
  { area: 190000, centerY: 455 },
];
const MAX_WIDTH = 760;
const MAX_HEIGHT = 626;

/** Paintings hung left and right of the starting point, extended on demand. */
export class Gallery {
  items = []; // ordered left to right
  current = 0; // index of the painting nearest to the viewer
  #origin = 0; // index of the painting the layout grows from
  #loading = { left: false, right: false };
  #uploads = [];

  #disposed = false;

  /**
   * feed: where the works of this hall come from.
   * startIndex: the work of the first batch that hangs where the walk begins.
   * `ready` resolves once it is on the wall.
   */
  constructor(scene, renderer, viewWidth, feed, startIndex = 0) {
    this.scene = scene;
    this.renderer = renderer;
    this.feed = feed;
    this.viewWidth = viewWidth;
    this.startX = viewWidth * START;
    // Right first, so the most famous works hang where the walk begins. The left
    // side waits for it: the start may sit inside the first batch.
    this.ready = this.#extend('right', startIndex);
    this.ready.then(() => this.#extend('left'));
  }

  async #extend(side, startIndex) {
    if (this.#loading[side]) return;
    this.#loading[side] = true;
    const batch = (await this.feed.nextBatch()).map((art) => this.#furnish(art));
    if (this.#disposed) return;
    if (startIndex !== undefined) {
      // The first batch: the paintings before the start hang to its left.
      const start = Math.min(startIndex, batch.length - 1);
      batch.forEach((art, i) => this.items.push({ ...art, slot: i - start }));
      this.#origin = this.current = start;
      for (let i = start; i < batch.length; i++) this.#place(i);
      for (let i = start - 1; i >= 0; i--) this.#place(i);
      this.#loading[side] = false;
      return;
    }
    for (const art of batch) {
      if (side === 'right') {
        const item = { ...art, slot: this.items.length - this.#origin };
        this.items.push(item);
        this.#place(this.items.length - 1);
      } else {
        this.#origin++;
        this.current++;
        this.items.unshift({ ...art, slot: -this.#origin });
        this.#place(0);
      }
    }
    this.#loading[side] = false;
  }

  /** Decides what follows a work on the wall: a doorway, a socket or nothing. */
  #furnish(art) {
    const { hall } = this.feed;
    const { cursor, index } = art.place;
    if (index === DOOR_AFTER) return { ...art, door: hallBehind(hall, cursor.turn) };
    return { ...art, socket: hash(hall.key, 'socket', cursor.turn, index) < SOCKET_CHANCE };
  }

  #place(index) {
    const item = this.items[index];
    const hang = HANGS[((item.slot % HANGS.length) + HANGS.length) % HANGS.length];
    const width = Math.sqrt(hang.area * item.aspect);
    const height = width / item.aspect;
    const maxWidth = Math.min(MAX_WIDTH, this.viewWidth * 0.8);
    const fit = Math.min(1, maxWidth / width, MAX_HEIGHT / height);
    item.width = width * fit;
    item.height = height * fit;
    item.y = -hang.centerY;

    let left;
    if (item.slot === 0) left = this.startX;
    else if (item.slot > 0) {
      const previous = this.items[index - 1];
      left = previous ? previous.x + previous.width / 2 + gapAfter(previous) : this.startX;
    } else {
      const next = this.items[index + 1];
      left = (next ? next.x - next.width / 2 : this.startX) - gapAfter(item) - item.width;
    }
    item.x = left + item.width / 2;
    this.#placeOn(item);
  }

  #placeOn(item) {
    item.painting?.place(item);
    const right = item.x + item.width / 2;
    item.doorway?.place(right + DOOR_OFFSET);
    item.extinguisher?.place(right + DOOR_OFFSET);
    item.socketMesh?.place(right + GAP / 2);
  }

  /** Re-hangs everything for a new view width. Returns the viewer's adjusted x. */
  resize(viewWidth, viewerX) {
    this.viewWidth = viewWidth;
    const anchor = this.items[this.current];
    const offset = anchor ? viewerX - anchor.x : 0;
    for (let i = this.#origin; i < this.items.length; i++) this.#place(i);
    for (let i = this.#origin - 1; i >= 0; i--) this.#place(i);
    return anchor ? anchor.x + offset : viewerX;
  }

  update(viewerX) {
    lightPaintings(viewerX);
    const { items } = this;
    if (!items.length) return;

    // The left side may arrive first, leaving nothing yet where the walk begins.
    this.current = Math.min(this.current, items.length - 1);
    const distance = (i) => Math.abs(items[i].x - viewerX);
    while (this.current < items.length - 1 && distance(this.current + 1) < distance(this.current)) this.current++;
    while (this.current > 0 && distance(this.current - 1) < distance(this.current)) this.current--;

    if (items.length - 1 - this.current <= PREFETCH) this.#extend('right');
    if (this.current <= PREFETCH) this.#extend('left');

    // Nearest first, so what is about to be seen is requested first.
    for (let d = 0; d <= PREFETCH; d++) {
      this.#show(items[this.current + d]);
      this.#show(items[this.current - d]);
    }
    for (const item of this.#shown) {
      if (Math.abs(items.indexOf(item) - this.current) > KEEP) this.#hide(item);
    }

    // At most one full-size upload per frame keeps the walk free of hitches.
    const upload = this.#uploads.shift();
    if (upload) upload();
  }

  #shown = new Set();

  #show(item) {
    if (!item || item.painting) return;
    item.painting = new Painting(this.scene);
    if (item.door) {
      item.doorway = new Doorway(this.scene);
      item.extinguisher = new Extinguisher(this.scene);
    }
    if (item.socket) item.socketMesh = new Socket(this.scene);
    this.#placeOn(item);
    item.abort = new AbortController();
    this.#shown.add(item);
    this.#load(item, item.abort.signal);
  }

  async #load(item, signal) {
    if (item.preview) {
      fetchBitmap(item.preview, signal)
        .then((bitmap) => this.#apply(item, bitmap, QUALITY.preview, signal))
        .catch(() => {});
    }
    for (let attempt = 0; attempt < 3 && !signal.aborted; attempt++) {
      if (await this.#loadImage(item, WALL_WIDTH, QUALITY.wall, signal)) return;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
    // Out of attempts: the blurred preview stays on the wall.
    item.gaveUp = true;
  }

  /** Swaps in the sharpest available image. The current one stays until it arrives. */
  async loadCloseUp(item) {
    if (!item.painting || item.painting.quality === QUALITY.closeUp || item.loadingCloseUp) return;
    const { signal } = item.abort;
    item.loadingCloseUp = true;
    for (const width of CLOSE_UP_WIDTHS) {
      if (width > item.originalWidth) continue;
      if (signal.aborted || (await this.#loadImage(item, width, QUALITY.closeUp, signal))) break;
    }
    item.loadingCloseUp = false;
  }

  async #loadImage(item, width, quality, signal) {
    try {
      const bitmap = await fetchBitmap(item.imageAt(width), signal);
      this.#uploads.push(() => this.#apply(item, bitmap, quality, signal));
      return true;
    } catch (error) {
      if (!signal.aborted) console.warn(`Could not load "${item.title}" at ${width}px`, error);
      return false;
    }
  }

  #apply(item, bitmap, quality, signal) {
    if (signal.aborted || item.painting.quality >= quality) return bitmap.close();
    const texture = new THREE.Texture(bitmap);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false; // the bitmap is already flipped
    texture.generateMipmaps = quality > QUALITY.preview;
    if (!texture.generateMipmaps) texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    this.renderer.initTexture(texture);
    bitmap.close();
    item.painting.setTexture(texture, quality);
  }

  #hide(item) {
    item.abort.abort();
    item.painting.dispose();
    item.painting = null;
    item.doorway?.dispose();
    item.extinguisher?.dispose();
    item.socketMesh?.dispose();
    item.doorway = item.extinguisher = item.socketMesh = null;
    this.#shown.delete(item);
  }

  /** The doorway (or its sign) at a world position, if any: { isDoor, hall, item }. */
  doorAt(x, y) {
    for (const item of this.#shown) {
      if (!item.door) continue;
      const right = item.x + item.width / 2;
      const inDoor = x >= right + DOOR_OFFSET && x <= right + DOOR_OFFSET + DOOR.width && y <= -DOOR.top;
      const inSign =
        x >= right + SIGN.offset && x <= right + SIGN.offset + SIGN.width && y <= -SIGN.top && y >= -SIGN.top - SIGN.height;
      if (inDoor || inSign) return { isDoor: true, hall: item.door, item };
    }
    return null;
  }

  /** Left edges of the doorways on the wall now, nearest first. */
  doorLefts(viewerX) {
    const lefts = [];
    for (const item of this.#shown) if (item.doorway) lefts.push(item.x + item.width / 2 + DOOR_OFFSET);
    return lefts.sort((a, b) => Math.abs(a - viewerX) - Math.abs(b - viewerX));
  }

  /** The share of works in sight that hang in full quality, or never will. */
  loadedInSight(viewerX) {
    const inSight = this.items.filter((item) => Math.abs(item.x - viewerX) < (this.viewWidth + item.width) / 2);
    if (!inSight.length) return 0;
    return inSight.filter((item) => item.gaveUp || item.painting?.quality >= QUALITY.wall).length / inSight.length;
  }

  /** Takes everything off the wall. The gallery is not used after this. */
  dispose() {
    this.#disposed = true;
    for (const item of [...this.#shown]) this.#hide(item);
    this.#uploads.length = 0;
  }

  /** The painting at a world position, if any. */
  at(x, y) {
    for (const item of this.#shown) {
      if (Math.abs(x - item.x) <= item.width / 2 && Math.abs(y - item.y) <= item.height / 2) return item;
    }
    return null;
  }
}

async function fetchBitmap(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
}

/** Wall between a work and the next one. */
const gapAfter = (item) => (item.door ? DOOR_SPACE : GAP);

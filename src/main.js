import * as THREE from 'three';
import { Controls } from './controls.js';
import { Feed } from './feed.js';
import { CLOSE_UP_WIDTHS, GAP, Gallery } from './gallery.js';
import { FIRST_HALL, hallByKey } from './halls.js';
import { loadFixtures } from './fixtures.js';
import { INFO_TOP, createInfo } from './info.js';
import { shareOf, showLoading } from './loading.js';
import { loadPlace, savePlace } from './place.js';
import { Plaques } from './plaques.js';
import { createRoom } from './room.js';
import { Walker } from './walker.js';

// World units are the pixels of the 1920x1024 design, y pointing up from its top edge.
const VIEW_HEIGHT = 1024;
const WALL_HEIGHT = 960;
const WALK_SPEED = 320; // units per second
const ZOOM_TIME = 0.9; // seconds
const MAX_ZOOM = 4; // how much closer than the whole painting the wheel can bring it
const EDGE_ROOM = 0.35; // share of half the screen the wall may show past a zoomed painting's edge
const MAX_STRETCH = 1.5; // screen pixels per image pixel at the closest: no closer, or it gets blurry
const WHEEL_ZOOM = 0.0015; // zoom per pixel of wheel travel, exponential
const ZOOM_SPEED = 9; // how quickly the view follows the wheel, per second
const PLAQUE_FILL = 0.28; // share of the screen a plaque looked at up close takes, with the painting's edge in view
const PLAQUE_TEXT = 17 / 8; // units: the plaque's main text, 17px at 8 plaque pixels a unit
const MIN_PLAQUE_TEXT = 16; // screen pixels it is shown at up close, at least, as far as the screen allows
const MAX_PLAQUE_ZOOM = 2; // its text is already readable, the wheel only brings it a little closer
const SAVE_INTERVAL = 1; // seconds between remembering where the visitor stands

const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // only upright rectangles: nothing to antialias
const scene = new THREE.Scene();
// The visitor has a transparent layer of its own, so that it passes in front of the plaques.
const figureRenderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#figure'), alpha: true, antialias: false });
figureRenderer.setClearColor(0x000000, 0);
const figureScene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 0, -VIEW_HEIGHT, -1, 1);

let x = 0; // where the visitor stands
let scale = 1; // screen pixels per unit when not zoomed in
let viewWidth = 0;

// Full resolution only while looking at a painting up close and standing still.
function setResolution(sharp) {
  const ratio = Math.min(devicePixelRatio, sharp ? 2 : 1.5);
  if (renderer.getPixelRatio() === ratio) return;
  renderer.setPixelRatio(ratio);
  figureRenderer.setPixelRatio(ratio);
}

function fit() {
  scale = innerHeight / VIEW_HEIGHT;
  viewWidth = innerWidth / scale;
  renderer.setSize(innerWidth, innerHeight, false);
  figureRenderer.setSize(innerWidth, innerHeight, false);
}
setResolution(false);
fit();

// --- Halls -----------------------------------------------------------------

let hall = FIRST_HALL;
let gallery = null;
let placed = false; // nothing to remember until the wall is hung

/** Hangs a hall's wall: from its beginning, or from a place saved earlier. */
function hang(nextHall, place = null) {
  hall = nextHall;
  const feed = new Feed(hall);
  const resumed = place !== null && feed.resume(place.cursor);
  const hung = new Gallery(scene, renderer, viewWidth, feed, resumed ? place.index : 0);
  gallery = hung;
  placed = false;
  x = 0;
  return hung.ready.then(() => {
    if (gallery !== hung) return;
    if (resumed) x = hung.items[hung.current].x + Math.max(-GAP, Math.min(GAP, place.offset));
    placed = true;
  });
}

// Continue where the last visit stopped, in the same hall.
const saved = loadPlace();
const savedHall = hallByKey(saved?.hall ?? FIRST_HALL.key); // cookies from before halls: paintings
hang(savedHall ?? FIRST_HALL, savedHall ? saved : null); // first: it starts loading right away
const remember = () => placed && savePlace(hall, gallery.items[gallery.current], x);
addEventListener('pagehide', remember);

const fade = document.querySelector('#fade');
let entering = true; // at first, until the ticket is torn

/** Walks through a doorway: the screen goes dark, and the next hall begins. */
async function enter(nextHall) {
  if (entering) return;
  entering = true;
  fade.classList.add('shut');
  await new Promise((resolve) => setTimeout(resolve, 380));
  focus(null);
  gallery.dispose();
  plaques.clear();
  const shown = hang(nextHall);
  Object.assign(view, { x, y: -VIEW_HEIGHT / 2, size: 1 });
  from = { ...view };
  await shown;
  remember();
  fade.classList.remove('shut');
  entering = false;
}
const room = createRoom(scene, renderer, { wallHeight: WALL_HEIGHT, viewHeight: VIEW_HEIGHT });
const plaques = new Plaques(document.querySelector('#plaques'));
let walker = null;
const walkerReady = Walker.create(figureScene, figureRenderer).then((created) => (walker = created));

showLoading([
  { weight: 2, loaded: shareOf([walkerReady, room.ready, ...loadFixtures(), document.fonts.ready]) },
  { weight: 2, loaded: () => Number(placed) }, // the list of works
  { weight: 4, loaded: () => (placed ? gallery.loadedInSight(x) : 0) },
]).then(() => (entering = false));

addEventListener('resize', () => {
  fit();
  x = gallery.resize(viewWidth, x);
});

// --- Camera ----------------------------------------------------------------

let focused = null; // the painting or plaque being looked at up close
// size: visible share of the full view; lift: how far the light has risen to the text above
const view = { x: 0, y: -VIEW_HEIGHT / 2, size: 1, lift: 0 };
let from = { ...view };
let elapsed = ZOOM_TIME;

// Over a close-up the wheel brings the part under the mouse closer. Target and the
// smoothed state shown; at zoom 1 the whole painting fills the screen.
const zoom = { target: { zoom: 1, x: 0, y: 0 }, shown: { zoom: 1, x: 0, y: 0 } };

function focus(item) {
  if (item === focused) return;
  focused = item;
  zoom.target.zoom = zoom.shown.zoom = 1;
  from = { ...view };
  elapsed = 0;
  if (item && !item.isPlaque) gallery.loadCloseUp(item);
}

// The information page: the camera rises one screen, to the wall above the paintings.
let reading = false;
let readingX = 0; // where the visitor stood, under the text
const info = createInfo({ onOpen: () => read(true), onClose: () => read(false) });
info.setOpen(false);

function read(open) {
  if (open === reading || entering) return;
  if (open) {
    focused = null; // straight up, even from a close-up
    readingX = x;
  }
  reading = open;
  info.setOpen(open);
  from = { ...view };
  elapsed = 0;
}

/** The whole painting as large as fits, or a plaque large enough to read. */
function closeUp(item) {
  const padding = Math.min(32, innerWidth * 0.04);
  // Visible share of the view at which the item takes `fill` of the screen.
  const sizeFor = (fill) =>
    Math.max(
      (item.width * scale) / ((innerWidth - padding * 2) * fill),
      (item.height * scale) / ((innerHeight - padding * 2) * fill),
    );
  let size = sizeFor(1);
  // A plaque takes a part of the screen, with the painting's edge in view. On a small
  // screen that leaves its text too small, so it comes closer, up to filling the screen.
  if (item.isPlaque) size = Math.max(size, Math.min(sizeFor(PLAQUE_FILL), (scale * PLAQUE_TEXT) / MIN_PLAQUE_TEXT));
  size = Math.min(1, size);
  const half = (VIEW_HEIGHT / 2) * size;
  return { x: item.x, y: Math.min(-half, Math.max(half - VIEW_HEIGHT, item.y)), size };
}

/** Keeps the view on the painting, with a little wall past its edges so they can be looked at too. */
function withinPainting(view, base) {
  const within = (value, centre, half, visibleHalf, start) => {
    const room = Math.max(0, half - visibleHalf * (1 - EDGE_ROOM));
    return Math.max(Math.min(centre - room, start), Math.min(Math.max(centre + room, start), value));
  };
  return {
    ...view,
    x: within(view.x, focused.x, focused.width / 2, (viewWidth / 2) * view.size, base.x),
    y: within(view.y, focused.y, focused.height / 2, (VIEW_HEIGHT / 2) * view.size, base.y),
  };
}

/** Zooms the close-up in or out around the point under the mouse. */
function zoomAt(screenX, screenY, factor) {
  const base = closeUp(focused);
  const { target } = zoom;
  // The sharpest image there is, stretched no more than MAX_STRETCH. Plaque text stays sharp.
  const imageWidth = focused.isPlaque ? Infinity : Math.min(CLOSE_UP_WIDTHS[0], focused.originalWidth);
  const shownWidth = (focused.width * scale) / base.size;
  const most = focused.isPlaque ? MAX_PLAQUE_ZOOM : MAX_ZOOM;
  const limit = Math.max(1, Math.min(most, (imageWidth * MAX_STRETCH) / shownWidth));
  const next = Math.min(limit, Math.max(1, target.zoom * factor));
  if (next === target.zoom) return;
  // The point under the mouse, as the view will show it once it catches up.
  const size = base.size / target.zoom;
  const from = target.zoom > 1 ? target : base;
  const dx = (screenX - innerWidth / 2) / scale;
  const dy = (screenY - innerHeight / 2) / scale;
  const pointX = from.x + dx * size;
  const pointY = from.y - dy * size;
  const nextSize = base.size / next;
  const view = withinPainting({ x: pointX - dx * nextSize, y: pointY + dy * nextSize, size: nextSize }, base);
  Object.assign(target, { zoom: next, x: view.x, y: view.y });
}

/** Moves a zoomed-in close-up by screen pixels, as if dragging the painting. */
function panBy(dx, dy) {
  const { target } = zoom;
  if (target.zoom <= 1) return false;
  const base = closeUp(focused);
  const size = base.size / target.zoom;
  const moved = { x: target.x - (dx * size) / scale, y: target.y + (dy * size) / scale, size };
  const view = withinPainting(moved, base);
  Object.assign(target, { x: view.x, y: view.y });
  return true;
}

/** The close-up as far as the wheel has brought it, eased. */
function zoomed(base, delta) {
  const { target, shown } = zoom;
  const follow = 1 - Math.exp(-ZOOM_SPEED * delta);
  const goal = target.zoom > 1 ? target : base;
  shown.zoom *= (target.zoom / shown.zoom) ** follow;
  shown.x += (goal.x - shown.x) * follow;
  shown.y += (goal.y - shown.y) * follow;
  if (shown.zoom < 1.001 && target.zoom === 1) return base;
  return withinPainting({ x: shown.x, y: shown.y, size: base.size / shown.zoom }, base);
}

function updateCamera(delta) {
  elapsed = Math.min(ZOOM_TIME, elapsed + delta);
  const t = elapsed / ZOOM_TIME;
  const eased = t * t * t * (t * (t * 6 - 15) + 10);
  let target = { x, y: -VIEW_HEIGHT / 2, size: 1, lift: 0 };
  if (reading) target = { x: readingX, y: VIEW_HEIGHT / 2, size: 1, lift: 1 };
  else if (focused) target = { ...zoomed(closeUp(focused), delta), lift: 0 };
  for (const key of ['x', 'y', 'size', 'lift']) view[key] = from[key] + (target[key] - from[key]) * eased;

  setResolution(focused && t === 1);
  camera.position.set(view.x, view.y, 0);
  camera.right = (viewWidth / 2) * view.size;
  camera.left = -camera.right;
  camera.top = (VIEW_HEIGHT / 2) * view.size;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
}

const toScreenX = (worldX) => ((worldX - view.x) * scale) / view.size + innerWidth / 2;
const toScreenY = (worldY) => ((view.y - worldY) * scale) / view.size + innerHeight / 2;
/** The painting, plaque or doorway at a screen point, if any. */
function targetAt(screenX, screenY) {
  const worldX = ((screenX - innerWidth / 2) * view.size) / scale + view.x;
  const worldY = view.y - ((screenY - innerHeight / 2) * view.size) / scale;
  return gallery.at(worldX, worldY) ?? plaques.at(worldX, worldY) ?? gallery.doorAt(worldX, worldY);
}

// --- Input -----------------------------------------------------------------

const controls = new Controls(canvas, {
  pressKind: (event) => {
    if (focused || reading) return 'click';
    return targetAt(event.clientX, event.clientY) ? 'either' : 'walk';
  },
  onClick: (event) => {
    if (reading) return;
    if (focused) return focus(null);
    const target = targetAt(event.clientX, event.clientY);
    if (target?.isDoor) enter(target.hall);
    else focus(target);
  },
  // Over a close-up the wheel zooms instead of walking.
  // Two fingers over a close-up zoom it, like the wheel, and move it along.
  onPinch: (factor, screenX, screenY, dx, dy) => {
    if (!focused || reading) return;
    zoomAt(screenX, screenY, factor);
    panBy(dx, dy);
  },
  // Dragging a zoomed-in close-up moves it instead of stepping back.
  onDrag: (dx, dy) => Boolean(focused) && !reading && panBy(dx, dy),
  onWheel: (event) => {
    if (reading) return true; // no walking off while reading
    if (!focused) return false;
    const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1);
    zoomAt(event.clientX, event.clientY, Math.exp(-pixels * WHEEL_ZOOM));
    return true;
  },
});
addEventListener('keydown', (event) => event.code === 'Escape' && (reading ? read(false) : focus(null)));

const pointer = { x: 0, y: 0, hovering: false };
const trackPointer = (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.hovering = event.pointerType !== 'touch';
};
canvas.addEventListener('pointermove', trackPointer);
canvas.addEventListener('pointerdown', trackPointer);
document.documentElement.addEventListener('pointerleave', () => (pointer.hovering = false));

// --- Loop ------------------------------------------------------------------

let last = performance.now();
let sinceSave = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const delta = Math.min((now - last) / 1000, 0.1);
  last = now;

  // A close-up is left by a click (or Esc), never by walking.
  const direction = walker && !focused && !reading && !entering ? controls.direction : 0;
  x += direction * WALK_SPEED * delta;

  gallery.update(x);
  sinceSave += delta;
  if (sinceSave >= SAVE_INTERVAL) {
    sinceSave = 0;
    remember();
  }
  updateCamera(delta);
  room.update(x, viewWidth, gallery.doorLefts(x), view.lift);
  plaques.update(gallery.items, gallery.current, toScreenX, toScreenY, scale / view.size);
  info.update(reading ? readingX : x, toScreenX, toScreenY, scale, (VIEW_HEIGHT / 2 - INFO_TOP) * scale + innerHeight / 2);
  // Step out of the way if standing in front of what is being looked at.
  walker?.fade(!(focused && walker.covers(x, focused, 0)), delta);
  walker?.update(x, direction, delta);

  const hovered = pointer.hovering && !reading ? targetAt(pointer.x, pointer.y) : null;
  if (reading) canvas.style.cursor = 'default';
  else if (focused) canvas.style.cursor = 'zoom-out'; // a click steps back, like Esc
  else if (hovered?.isDoor) canvas.style.cursor = 'pointer';
  else if (hovered) canvas.style.cursor = 'zoom-in';
  else canvas.style.cursor = pointer.x < innerWidth / 2 ? 'w-resize' : 'e-resize';

  renderer.render(scene, camera);
  figureRenderer.render(figureScene, camera);
});

if (import.meta.env.DEV) {
  window.__museum = { getGallery: () => gallery, getHall: () => hall, enter, plaques, renderer, view, getX: () => x, setX: (value) => (x = value), getWalker: () => walker, read };
}

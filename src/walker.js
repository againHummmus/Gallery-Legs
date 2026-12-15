import * as THREE from 'three';

const FRAME_TIME = 0.08; // seconds, the delay set in the Figma prototype
const FADE_TIME = 0.45; // seconds
const RASTER_SCALE = 2;
const GROUND_Y = -988;

const WALK = { width: 240, height: 400, centerX: 116, feetY: 381 };
const IDLE = { width: 127, height: 362, centerX: 63.5, feetY: 361.5 };

const walkUrls = Object.entries(
  import.meta.glob('./assets/man/walk-*.svg', { eager: true, query: '?url', import: 'default' }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);
const idleUrl = new URL('./assets/man/idle.svg', import.meta.url).href;

async function rasterize(url, { width, height }) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width * RASTER_SCALE;
  canvas.height = height * RASTER_SCALE;
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.premultiplyAlpha = true;
  return texture;
}

/** The visitor: 16 drawn frames switched one by one, with nothing in between. */
export class Walker {
  #time = 0;
  #direction = 0;
  #opacity = 1;

  static async create(scene, renderer) {
    const [idle, ...walk] = await Promise.all([
      rasterize(idleUrl, IDLE),
      ...walkUrls.map((url) => rasterize(url, WALK)),
    ]);
    // Upload everything now so that the first steps don't stutter.
    for (const texture of [idle, ...walk]) renderer.initTexture(texture);
    return new Walker(scene, idle, walk);
  }

  constructor(scene, idle, walk) {
    this.idle = idle;
    this.walk = walk;
    this.material = new THREE.MeshBasicMaterial({
      map: idle,
      transparent: true,
      depthTest: false,
      side: THREE.DoubleSide, // facing left is a mirrored plane
      // Premultiplied alpha, avoids dark fringes around the silhouette.
      blending: THREE.CustomBlending,
      blendSrc: THREE.ConstantAlphaFactor, // scaled by the current opacity
      blendAlpha: 1,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ConstantAlphaFactor, // its own transparent layer: alpha fades too
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.renderOrder = 4;
    this.#pose(idle, IDLE, 1);
    scene.add(this.mesh);
  }

  #pose(texture, box, facing) {
    this.material.map = texture;
    this.mesh.scale.set(box.width * facing, box.height, 1);
    this.offsetX = (box.width / 2 - box.centerX) * facing;
    this.mesh.position.y = GROUND_Y + box.feetY - box.height / 2;
  }

  /** Whether the standing visitor's head reaches a painting or the space right below it. */
  covers(x, item, spaceBelow) {
    const bottom = item.y - item.height / 2 - spaceBelow;
    return Math.abs(item.x - x) < (item.width + IDLE.width) / 2 && bottom < GROUND_Y + IDLE.feetY;
  }

  fade(visible, delta) {
    const step = delta / FADE_TIME;
    this.#opacity = Math.min(1, Math.max(0, this.#opacity + (visible ? step : -step)));
    const { material } = this;
    material.opacity = material.blendAlpha = this.#opacity;
    this.mesh.visible = this.#opacity > 0;
  }

  update(x, direction, delta) {
    if (direction !== this.#direction) {
      this.#direction = direction;
      this.#time = 0;
    }
    if (direction === 0) {
      this.#pose(this.idle, IDLE, 1);
    } else {
      const frame = Math.floor(this.#time / FRAME_TIME) % this.walk.length;
      this.#pose(this.walk[frame], WALK, direction);
      this.#time += delta;
    }
    this.mesh.position.x = x + this.offsetX;
  }
}

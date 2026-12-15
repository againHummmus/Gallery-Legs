import * as THREE from 'three';
import doorUrl from './assets/wall/door.svg?url';
import extinguisherUrl from './assets/wall/extinguisher.svg?url';
import socketUrl from './assets/wall/socket.svg?url';

// Things on the wall that aren't works: a doorway to another hall with a fire
// extinguisher beside it and, now and then, a power socket. Sizes and places are
// those of the design.

export const DOOR = { width: 473, height: 939, top: 21 };
const SOCKET = { width: 23, height: 38, centerY: 873 };
// On the floor left of the doorway, under its sign. left: from the doorway's left edge.
const EXTINGUISHER = { width: 79, height: 145, top: 819, left: -89 };

const plane = new THREE.PlaneGeometry(1, 1);
const textures = {};
const decoded = []; // a promise per texture

function texture(url, width, height, rasterScale) {
  if (textures[url]) return textures[url];
  // Final size from the start: a texture's storage can't grow once uploaded.
  const canvas = document.createElement('canvas');
  canvas.width = width * rasterScale;
  canvas.height = height * rasterScale;
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.premultiplyAlpha = true;
  const image = new Image();
  image.src = url;
  const drawn = image.decode().then(() => {
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    result.needsUpdate = true;
  });
  decoded.push(drawn);
  return (textures[url] = result);
}

const doorTexture = () => texture(doorUrl, DOOR.width, DOOR.height, 1.5);
const extinguisherTexture = () => texture(extinguisherUrl, EXTINGUISHER.width, EXTINGUISHER.height, 3);
const socketTexture = () => texture(socketUrl, SOCKET.width, SOCKET.height, 4);

/** Draws every fixture ahead of time. Returns a promise for each. */
export function loadFixtures() {
  for (const load of [doorTexture, extinguisherTexture, socketTexture]) load();
  return decoded;
}

class Fixture {
  constructor(scene, map, { width, height }) {
    this.scene = scene;
    this.mesh = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, premultipliedAlpha: true }),
    );
    this.mesh.scale.set(width, height, 1);
    this.mesh.renderOrder = 2; // over the skirting board
    scene.add(this.mesh);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.material.dispose(); // the texture is shared
  }
}

/** A doorway standing on the floor, its left edge at `left`. */
export class Doorway extends Fixture {
  constructor(scene) {
    super(scene, doorTexture(), DOOR);
  }

  place(left) {
    this.mesh.position.set(left + DOOR.width / 2, -(DOOR.top + DOOR.height / 2), 0);
  }
}

/** A fire extinguisher standing left of a doorway whose left edge is at `doorLeft`. */
export class Extinguisher extends Fixture {
  constructor(scene) {
    super(scene, extinguisherTexture(), EXTINGUISHER);
    this.mesh.renderOrder = 3; // in front of the skirting and the doorway's jamb
  }

  place(doorLeft) {
    const x = doorLeft + EXTINGUISHER.left + EXTINGUISHER.width / 2;
    this.mesh.position.set(x, -(EXTINGUISHER.top + EXTINGUISHER.height / 2), 0);
  }
}

/** A power socket near the floor, centred at `x`. */
export class Socket extends Fixture {
  constructor(scene) {
    super(scene, socketTexture(), SOCKET);
  }

  place(x) {
    this.mesh.position.set(x, -SOCKET.centerY, 0);
  }
}

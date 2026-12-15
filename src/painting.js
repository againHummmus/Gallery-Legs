import * as THREE from 'three';

const SHADOW_SPREAD = 90; // units the shadow extends past the painting

const plane = new THREE.PlaneGeometry(1, 1);

// The shadow is a ring: the part hidden behind the painting is never drawn.
// Coordinates of 1 stand for the painting's edge and 2 for the shadow's.
const ring = new THREE.BufferGeometry();
{
  const steps = [-2, -1, 1, 2];
  const positions = steps.flatMap((y) => steps.flatMap((x) => [x, y, 0]));
  const index = [];
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      if (row === 1 && column === 1) continue;
      const a = row * 4 + column;
      index.push(a, a + 1, a + 5, a, a + 5, a + 4);
    }
  }
  ring.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ring.setIndex(index);
}

// Shared by every painting: shadows shift a little as the visitor walks past.
const uViewerX = { value: 0 };
export const lightPaintings = (viewerX) => (uViewerX.value = viewerX);

const shadowShader = {
  vertexShader: /* glsl */ `
    uniform vec2 uSize;
    varying vec2 vPoint;
    varying float vCenterX;
    void main() {
      // Edges are tucked 2 units under the painting to avoid a seam.
      vPoint = sign(position.xy) * (uSize * 0.5 - 2.0 + step(1.5, abs(position.xy)) * ${SHADOW_SPREAD.toFixed(1)});
      vCenterX = modelMatrix[3].x;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vPoint, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec2 uSize;
    uniform float uViewerX;
    varying vec2 vPoint;
    varying float vCenterX;

    // A rectangle with smooth edges of the given softness.
    float box(vec2 p, vec2 halfSize, float softness) {
      vec2 d = smoothstep(-softness, softness, halfSize - abs(p));
      return d.x * d.y;
    }

    void main() {
      float side = clamp((vCenterX - uViewerX) / 900.0, -1.0, 1.0);
      vec2 halfSize = uSize * 0.5;
      float contact = box(vPoint - vec2(side * 4.0, -5.0), halfSize, 9.0);
      float drop = box(vPoint - vec2(side * 16.0, -24.0), halfSize, 38.0);
      gl_FragColor = vec4(0.02, 0.035, 0.025, 1.0 - (1.0 - contact * 0.45) * (1.0 - drop * 0.5));
    }`,
};

export const QUALITY = { none: 0, preview: 1, wall: 2, closeUp: 3 };

/** A canvas on the wall together with the shadow it casts. */
export class Painting {
  quality = QUALITY.none;

  constructor(scene) {
    this.scene = scene;
    this.size = new THREE.Vector2(1, 1);

    this.canvas = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({
        color: '#d9d9d9',
        depthTest: false,
        // Opaque, but marked transparent: three.js draws opaque objects first,
        // which would put the shadows on top.
        transparent: true,
        blending: THREE.NoBlending,
      }),
    );
    this.canvas.renderOrder = 2;

    this.shadow = new THREE.Mesh(
      ring,
      new THREE.ShaderMaterial({
        ...shadowShader,
        depthTest: false,
        transparent: true,
        uniforms: { uViewerX, uSize: { value: this.size } },
      }),
    );
    this.shadow.frustumCulled = false; // sized in the shader, three.js can't know its bounds
    this.shadow.renderOrder = 1;
    scene.add(this.shadow, this.canvas);
  }

  place({ x, y, width, height }) {
    this.size.set(width, height);
    this.canvas.position.set(x, y, 0);
    this.canvas.scale.set(width, height, 1);
    this.shadow.position.set(x, y, 0);
  }

  setTexture(texture, quality) {
    const { material } = this.canvas;
    material.map?.dispose();
    material.map = texture;
    material.color.set('#fff');
    material.needsUpdate = true;
    this.quality = quality;
  }

  dispose() {
    this.scene.remove(this.shadow, this.canvas);
    this.canvas.material.map?.dispose();
    this.canvas.material.dispose();
    this.shadow.material.dispose();
  }
}

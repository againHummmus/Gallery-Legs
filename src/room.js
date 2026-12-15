import * as THREE from 'three';
import parquetUrl from './assets/floor/parquet.png';

const OVERSCAN = 3; // view widths, for when the camera moves in on a painting off to the side
const SKIRTING_HEIGHT = 18; // units
// parquet.png is 1536 px square with diagonal boards ~90 px wide; boards stay 26 units wide.
const PARQUET_TILE = Math.round((1536 * 26) / 90);
const PARQUET_PERIOD = PARQUET_TILE; // the pattern repeats along x once per tile

function loadParquet(renderer, onLoad, onError) {
  const texture = new THREE.TextureLoader().load(parquetUrl, onLoad, undefined, onError);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

// The floor is seen in perspective: the eye is this high above it and this far
// from the wall. Where floor meets wall, both move at the same speed.
const EYE_HEIGHT = 420;
const EYE_DISTANCE = 1500;

// Through a doorway the parquet goes on into the next hall, into darkness.
// The floor rises this far above the wall's foot, inside doorways only: between
// the jambs of door.svg, 473 units wide at the foot and 84..414 at the top.
const RISE = 90;
const MAX_DOORS = 4;
const NO_DOOR = 1e6;
const doorwayGlsl = /* glsl */ `
  uniform float uDoors[${MAX_DOORS}]; // doorways' left edges, units from the visitor
  // 0 outside every doorway; inside one, how far into it (0 at the wall's foot).
  float inDoorway(vec2 point) {
    float t = point.y / ${RISE.toFixed(1)};
    for (int i = 0; i < ${MAX_DOORS}; i++) {
      float u = point.x - uDoors[i];
      if (u > mix(0.0, 84.0, t) && u < mix(473.0, 414.0, t)) return 1.0;
    }
    return 0.0;
  }
  bool inDoorwayFoot(float x) {
    for (int i = 0; i < ${MAX_DOORS}; i++) {
      float u = x - uDoors[i];
      if (u > 0.0 && u < 473.0) return true;
    }
    return false;
  }`;

const vertexShader = /* glsl */ `
  uniform vec2 uSize;
  varying vec2 vPoint; // units from the top centre
  void main() {
    vPoint = vec2(position.x, position.y - 0.5) * uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** Wall and floor. The light stays on the visitor while the surfaces slide by. */
export function createRoom(scene, renderer, { wallHeight, viewHeight }) {
  const uViewWidth = { value: 1 };
  const uLift = { value: 0 }; // 0: the light on the paintings, 1: on the wall above them
  const uDoors = { value: new Array(MAX_DOORS).fill(NO_DOOR) };
  const floorHeight = viewHeight - wallHeight;
  let parquet;
  const ready = new Promise((resolve, reject) => (parquet = loadParquet(renderer, resolve, reject)));

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      depthTest: false,
      // The wall goes on above the paintings, one screen up, for the information page.
      uniforms: {
        uViewWidth,
        uLift,
        uSize: { value: new THREE.Vector2(1, wallHeight + viewHeight) },
      },
      vertexShader,
      // Radial gradient from the design. Colours are already sRGB.
      fragmentShader: /* glsl */ `
        uniform vec2 uSize;
        uniform float uViewWidth;
        uniform float uLift;
        varying vec2 vPoint;
        const vec3 C0 = vec3(78.0, 92.0, 73.0) / 255.0;
        const vec3 C1 = vec3(60.0, 74.0, 60.0) / 255.0;
        const vec3 C2 = vec3(56.0, 70.0, 57.0) / 255.0;
        const vec3 C3 = vec3(43.0, 58.0, 47.0) / 255.0;
        float ramp(float a, float b, float t) { return clamp((t - a) / (b - a), 0.0, 1.0); }
        void main() {
          // vPoint.y counts from the top of the wall above, ${viewHeight} units over the paintings.
          float centre = mix(${(-viewHeight - wallHeight / 2).toFixed(1)}, ${(-viewHeight / 2).toFixed(1)}, uLift);
          float radius = mix(${(wallHeight / 2).toFixed(1)}, ${(viewHeight / 2).toFixed(1)}, uLift);
          float t = length(vec2(vPoint.x / uViewWidth * 2.0, (vPoint.y - centre) / radius));
          vec3 color = mix(C0, C1, ramp(0.0, 0.6154, t));
          color = mix(color, C2, ramp(0.6154, 0.7452, t));
          color = mix(color, C3, ramp(0.7452, 1.0, t));
          gl_FragColor = vec4(color, 1.0);
        }`,
    }),
  );
  wall.position.y = (viewHeight - wallHeight) / 2;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      depthTest: false,
      uniforms: {
        uViewWidth,
        uSize: { value: new THREE.Vector2(1, floorHeight + RISE) },
        uScroll: { value: 0 },
        uParquet: { value: parquet },
        uDoors,
      },
      // Like the others, but y counts from the wall's foot, the mesh reaching RISE above it.
      vertexShader: /* glsl */ `
        uniform vec2 uSize;
        varying vec2 vPoint;
        void main() {
          vPoint = vec2(position.x, position.y - 0.5) * uSize + vec2(0.0, ${RISE.toFixed(1)});
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uSize;
        uniform float uViewWidth;
        uniform float uScroll;
        uniform sampler2D uParquet;
        varying vec2 vPoint;
        ${doorwayGlsl}
        void main() {
          float beyond = max(0.0, vPoint.y) / ${RISE.toFixed(1)}; // into the next hall, 0..1
          if (vPoint.y > 0.0 && inDoorway(vPoint) == 0.0) discard;
          float zoom = 1.0 - vPoint.y / ${EYE_HEIGHT.toFixed(1)};
          vec2 ground = vec2(vPoint.x / zoom + uScroll, ${EYE_DISTANCE.toFixed(1)} * (1.0 - 1.0 / zoom));
          vec3 color = texture2D(uParquet, ground / ${PARQUET_TILE.toFixed(1)}).rgb;

          vec2 feet = (vPoint - vec2(0.0, -25.0)) / vec2(62.0, 9.0); // the visitor's shadow
          float away = length(vec2(vPoint.x / uViewWidth * 2.0, 0.0));
          color *= mix(1.0, 0.62, smoothstep(0.0, 1.0, away));        // same falloff as the wall
          color *= 1.0 - 0.45 * exp(-dot(feet, feet));
          // Past the doorway: no light from this hall, fading into its darkness.
          if (vPoint.y > 0.0) color *= 0.4 * pow(1.0 - beyond, 1.6); // down to black
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  floor.position.y = -wallHeight - floorHeight / 2 + RISE / 2;

  // Skirting board: shadowed foot, flat face, lit shoulder, bright ledge — hard edges, no ramps.
  const skirting = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      depthTest: false,
      uniforms: { uViewWidth, uDoors, uSize: { value: new THREE.Vector2(1, SKIRTING_HEIGHT) } },
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform vec2 uSize;
        uniform float uViewWidth;
        varying vec2 vPoint;
        ${doorwayGlsl}
        void main() {
          if (inDoorwayFoot(vPoint.x)) discard; // no skirting across a doorway
          float height = 1.0 + vPoint.y / uSize.y; // 0 at the floor, 1 at the top
          vec3 wood = vec3(92.0, 64.0, 43.0) / 255.0;
          // hard bands: shadowed foot, flat face, lit shoulder, bright ledge
          wood *= height < 0.2 ? 0.7 : height < 0.7 ? 1.0 : height < 0.9 ? 1.4 : 2.0;
          gl_FragColor = vec4(wood, 1.0);
        }`,
    }),
  );
  skirting.position.y = -wallHeight + SKIRTING_HEIGHT / 2;
  skirting.renderOrder = 1;
  scene.add(wall, floor, skirting);

  return {
    ready, // resolves once the parquet is laid
    /** doorLefts: left edges of the doorways in sight, in world units. */
    /** lift: how far the light has risen to the wall above the paintings, 0..1. */
    update(x, viewWidth, doorLefts = [], lift = 0) {
      uLift.value = lift;
      for (let i = 0; i < MAX_DOORS; i++) uDoors.value[i] = i < doorLefts.length ? doorLefts[i] - x : NO_DOOR;
      const width = viewWidth * OVERSCAN;
      uViewWidth.value = viewWidth;
      for (const mesh of [wall, floor, skirting]) {
        mesh.position.x = x;
        mesh.material.uniforms.uSize.value.x = width;
      }
      wall.scale.set(width, wallHeight + viewHeight, 1);
      floor.scale.set(width, floorHeight + RISE, 1);
      skirting.scale.set(width, SKIRTING_HEIGHT, 1);
      // Wrapped to one pattern repeat, so precision holds however far one walks.
      floor.material.uniforms.uScroll.value = x % PARQUET_PERIOD;
    },
  };
}

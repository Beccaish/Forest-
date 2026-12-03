import * as THREE from 'three';
import type {
  ForestBaddieKind,
  MagicalCreatureKind,
  SickAnimalKind,
  TrashKind,
} from './types';
import { clamp } from './world';

export const TRAIL_LENGTH = 176;
export const SANCTUARY_Z = -172;

export function pathCenterX(z: number): number {
  const t = Math.max(0, -z);
  return Math.sin(t * 0.048) * 3.8 + Math.sin(t * 0.11 + 0.5) * 1.1;
}

/**
 * Smooth continuous ground height without high-frequency sub-triangle ripples,
 * ensuring the terrain mesh closely matches collision & grounded prop placement.
 */
export function groundHeightAt(x: number, z: number): number {
  const cx = pathCenterX(z);
  const dist = Math.abs(x - cx);
  const t = Math.max(0, -z);
  const startFlat = clamp((t - 4) / 8, 0, 1);
  const endFlat = clamp((164 - t) / 14, 0, 1);
  const hillEnvelope = startFlat * endFlat;

  const trailWave = (Math.sin(t * 0.068) * 0.8 + Math.cos(t * 0.135) * 0.28) * hillEnvelope;
  const bankLift = Math.max(0, dist - 3.6) * 0.34;
  return trailWave + bankLift;
}

export interface CylinderCollider {
  kind: 'cylinder';
  x: number;
  z: number;
  radius: number;
  yMin: number;
  yMax: number;
}

export interface BoxCollider {
  kind: 'box';
  x: number;
  z: number;
  rx: number;
  rz: number;
  yMin: number;
  yMax: number;
  dynamic?: boolean;
}

export type SolidCollider = CylinderCollider | BoxCollider;

export interface OccludableMatState {
  mat: THREE.Material & {
    opacity: number;
    transparent: boolean;
    depthWrite: boolean;
  };
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
}

export interface OccludableProp {
  group: THREE.Object3D;
  centerOffset: THREE.Vector3;
  radius: number;
  minOpacity: number;
  fade: number;
  materials: OccludableMatState[];
  meshes: THREE.Object3D[];
}

export function registerOccludableProp(
  registry: OccludableProp[],
  group: THREE.Object3D,
  centerOffset: THREE.Vector3,
  radius: number,
  minOpacity = 0.22
): OccludableProp {
  const seen = new Set<THREE.Material>();
  const materials: OccludableMatState[] = [];
  const meshes: THREE.Object3D[] = [];

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    meshes.push(mesh);
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned: THREE.Material[] = [];
    for (const rawMat of list) {
      const mat = rawMat.clone();
      cloned.push(mat);
      if (!seen.has(mat)) {
        seen.add(mat);
        materials.push({
          mat: mat as OccludableMatState['mat'],
          baseOpacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
          baseTransparent: Boolean(mat.transparent),
          baseDepthWrite: mat.depthWrite !== false,
        });
      }
    }
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
  });

  const prop: OccludableProp = {
    group,
    centerOffset,
    radius,
    minOpacity,
    fade: 1,
    materials,
    meshes,
  };
  registry.push(prop);
  return prop;
}

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.25)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRainStreakTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(16, 4, 16, 60);
  grad.addColorStop(0.0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(19, 6);
  ctx.lineTo(13, 58);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLeafParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(32, 32);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.bezierCurveTo(18, -10, 18, 12, 0, 22);
  ctx.bezierCurveTo(-18, 12, -18, -10, 0, -22);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Alpha mask fading the top & very bottom edges of side theme backdrop murals
 * so they melt organically into the sky canopy and mossy trail banks.
 */
export function createSideBackdropAlphaMask(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#000000');
  grad.addColorStop(0.14, '#ffffff');
  grad.addColorStop(0.86, '#ffffff');
  grad.addColorStop(1.0, '#333333');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createTrailGroundTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Matches Levels 1–4 emerald-teal groundTop (#215b4b) & sunlit mossy trail center
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, '#0d2b28');
  grad.addColorStop(0.18, '#17483e');
  grad.addColorStop(0.34, '#2a6b4f');
  grad.addColorStop(0.42, '#5a6e4b');
  grad.addColorStop(0.5, '#7c764e');
  grad.addColorStop(0.58, '#5a6e4b');
  grad.addColorStop(0.66, '#2a6b4f');
  grad.addColorStop(0.82, '#17483e');
  grad.addColorStop(1.0, '#0d2b28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const inTrail = Math.abs(x - 256) < 76;
    ctx.fillStyle = inTrail
      ? Math.random() > 0.45
        ? 'rgba(182, 206, 146, 0.18)'
        : 'rgba(64, 52, 34, 0.22)'
      : Math.random() > 0.4
        ? 'rgba(105, 240, 189, 0.16)'
        : 'rgba(12, 42, 36, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + Math.random() * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle glowing turquoise/gold wildflower moss flecks on banks
  for (let i = 0; i < 220; i++) {
    const side = i % 2 === 0 ? Math.random() * 165 : 512 - Math.random() * 165;
    const y = Math.random() * 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(126, 252, 242, 0.45)' : 'rgba(255, 228, 145, 0.38)';
    ctx.beginPath();
    ctx.arc(side, y, 1.4 + Math.random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 20);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMossyBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3b2b1d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 95; i++) {
    ctx.strokeStyle = i % 3 === 0 ? '#24180f' : i % 3 === 1 ? '#57402c' : '#356b46';
    ctx.lineWidth = 2 + Math.random() * 5;
    ctx.beginPath();
    const x = Math.random() * 256;
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (Math.random() - 0.5) * 24, 85, x + (Math.random() - 0.5) * 24, 170, x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createOmbreFrostingTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#ffd4e5');
  grad.addColorStop(0.45, '#f2b8d8');
  grad.addColorStop(0.68, '#b5e2f2');
  grad.addColorStop(1.0, '#5bb7db');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(130,235,245,0.16)';
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Starting Spirit Hollow archway matching drawSpiritHollow() in Levels 1–4:
 * wide gnarled bark archway, luminous turquoise recess, shelf mushrooms & moss crest.
 */
export function buildSpiritHollow3D(barkTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0x4f3825, roughness: 0.85 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x4eb56c, roughness: 0.78 });
  const shelfGold = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffb84d,
    emissiveIntensity: 0.7,
    roughness: 0.35,
  });
  const shelfCyan = new THREE.MeshStandardMaterial({
    color: 0x64f5e4,
    emissive: 0x2de0cb,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  // Left and right gnarled root columns (leaving a clear ~4.4m center walkway)
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 3.8, 10), barkMat);
    col.position.set(s * 2.55, 1.9, 0);
    col.rotation.z = s * 0.14;
    col.castShadow = true;
    g.add(col);

    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 2.55, 1.0, 0),
      new THREE.Vector3(s * 3.45, 0.35, 0.4),
      new THREE.Vector3(s * 4.2, 0.05, 0.2),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 8, 0.28, 7, false), barkMat));
  }

  // Sweeping arched crown
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.56, 10, 22, Math.PI), barkMat);
  arch.position.set(0, 3.45, 0);
  g.add(arch);

  const mossCrown = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.24, 8, 18, Math.PI * 0.8), mossMat);
  mossCrown.position.set(0, 3.85, 0);
  mossCrown.rotation.z = 0.22;
  g.add(mossCrown);

  // Stacked glowing shelf mushrooms along sides
  const shelves: [number, number, number, boolean][] = [
    [-2.45, 2.9, 0.42, true],
    [-2.75, 2.25, 0.34, true],
    [-2.5, 1.65, 0.3, false],
    [2.45, 2.6, 0.35, false],
    [2.7, 1.95, 0.28, true],
  ];
  for (const [sx, sy, rad, isGold] of shelves) {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(rad, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      isGold ? shelfGold : shelfCyan
    );
    cap.scale.set(1.2, 0.65, 0.9);
    cap.position.set(sx, sy, 0.45);
    g.add(cap);
  }

  return g;
}

/**
 * Giant White-Barked Sanctuary Spirit Tree matching drawSanctuaryTree() in Levels 1–4:
 * Pale ivory trunk & gnarled roots, glowing spiral heartwood rune, 5 overlapping
 * luminous mint-cyan & golden-blossom foliage clouds, and radiant Sanctuary aura.
 */
export interface SanctuaryTreeRig {
  group: THREE.Group;
  runeMat: THREE.MeshStandardMaterial;
  cyanFoliageMat: THREE.MeshStandardMaterial;
  goldFoliageMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  pointLight: THREE.PointLight;
}

export function buildSanctuaryTree3D(): SanctuaryTreeRig {
  const group = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xdff5f2,
    emissive: 0x3b7a78,
    emissiveIntensity: 0.22,
    roughness: 0.55,
  });

  // Sculpted flared ivory-white trunk via LatheGeometry
  const trunkPts = [
    new THREE.Vector2(1.95, 0.0),
    new THREE.Vector2(1.38, 1.1),
    new THREE.Vector2(0.95, 2.8),
    new THREE.Vector2(0.84, 5.4),
    new THREE.Vector2(1.08, 7.6),
    new THREE.Vector2(0.35, 8.6),
  ];
  const trunk = new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 20), trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Sweeping white buttress roots anchoring into earth
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6 + 0.35;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.85, 2.2, Math.sin(ang) * 0.85),
      new THREE.Vector3(Math.cos(ang) * 2.1, 0.75, Math.sin(ang) * 2.1),
      new THREE.Vector3(Math.cos(ang) * 3.4, 0.06, Math.sin(ang) * 3.4),
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.28, 8, false), trunkMat);
    root.castShadow = true;
    group.add(root);
  }

  // Carved glowing heartwood spiral rune facing the approaching player (+Z)
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x82f5e1,
    emissive: 0x45ebd2,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  const runePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 3.4;
    const rad = 0.08 + (i / 26) * 0.44;
    runePts.push(new THREE.Vector3(Math.cos(a) * rad, 3.0 + Math.sin(a) * rad, 0.96));
  }
  const spiralGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(runePts), 32, 0.042, 6, false);
  group.add(new THREE.Mesh(spiralGeo, runeMat));

  // Upper spreading white boughs
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + 0.5;
    const boughCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 6.2, 0),
      new THREE.Vector3(Math.cos(ang) * 2.2, 7.6, Math.sin(ang) * 2.2),
      new THREE.Vector3(Math.cos(ang) * 3.8, 8.8, Math.sin(ang) * 3.8),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(boughCurve, 10, 0.24, 7, false), trunkMat));
  }

  // 5+ Overlapping luminous mint-cyan & golden-blossom canopy clusters (matching drawSanctuaryTree!)
  const cyanFoliageMat = new THREE.MeshStandardMaterial({
    color: 0x7dfce5,
    emissive: 0x2ec7b0,
    emissiveIntensity: 0.62,
    roughness: 0.42,
  });
  const goldFoliageMat = new THREE.MeshStandardMaterial({
    color: 0xffe091,
    emissive: 0xe6a83e,
    emissiveIntensity: 0.55,
    roughness: 0.42,
  });

  const clusters: [number, number, number, number, boolean][] = [
    [0, 9.6, 0, 3.4, false],
    [-3.1, 8.2, 0.9, 2.5, true],
    [3.1, 8.3, 0.7, 2.5, false],
    [-1.9, 10.4, -1.5, 2.3, false],
    [2.0, 10.3, -1.3, 2.3, true],
    [0, 8.6, 2.4, 2.1, true],
    [0, 11.4, -0.3, 2.2, false],
  ];
  for (const [cx, cy, cz, rad, isGold] of clusters) {
    const foliage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(rad, 2),
      isGold ? goldFoliageMat : cyanFoliageMat
    );
    foliage.scale.set(1.18, 0.76, 1.12);
    foliage.position.set(cx, cy, cz);
    group.add(foliage);
  }

  // Shimmering hanging spirit tendrils
  for (let v = 0; v < 8; v++) {
    const vx = Math.cos(v * 0.85) * 3.2;
    const vz = Math.sin(v * 0.85) * 3.2;
    const vine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.02, 2.6 + (v % 3) * 0.6, 5),
      runeMat
    );
    vine.position.set(vx, 6.8, vz);
    group.add(vine);
  }

  // Radiant Sanctuary Ring on ground in front & around tree
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x7cfce7,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const sanctRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.1, 10, 48), ringMat);
  sanctRing.rotation.x = Math.PI / 2;
  sanctRing.position.set(0, 0.14, 1.2);
  group.add(sanctRing);

  const pointLight = new THREE.PointLight(0x8fffe6, 3.6, 28);
  pointLight.position.set(0, 5.2, 2.2);
  group.add(pointLight);

  return { group, runeMat, cyanFoliageMat, goldFoliageMat, ringMat, pointLight };
}

/**
 * 3D Platforms matching Levels 1–4 platform types ('branch', 'stone', 'spirit')
 */
export function buildPlatform3D(
  kind: 'branch' | 'stone' | 'spirit',
  w: number,
  d: number,
  barkTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'branch') {
    const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0x5c422c, roughness: 0.82 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x55be6d, roughness: 0.72 });
    const budMat = new THREE.MeshStandardMaterial({
      color: 0xffe694,
      emissive: 0xffbe4d,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });

    const bough = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d), barkMat);
    bough.position.y = -0.24;
    bough.castShadow = true;
    bough.receiveShadow = true;
    g.add(bough);

    const mossTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.16, d + 0.16), mossMat);
    mossTop.position.y = -0.05;
    mossTop.receiveShadow = true;
    g.add(mossTop);

    // Upturned gnarled twig tips & glowing blossom buds on corners
    for (const s of [-1, 1]) {
      const twig = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 6), barkMat);
      twig.position.set(s * (w * 0.5 + 0.15), 0.12, 0);
      twig.rotation.z = s * -0.55;
      g.add(twig);

      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), budMat);
      bud.position.set(s * (w * 0.35), 0.05, d * 0.38);
      g.add(bud);
    }
  } else if (kind === 'stone') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2c4852, roughness: 0.88 });
    const mossRimMat = new THREE.MeshStandardMaterial({ color: 0x4db88d, roughness: 0.7 });
    const runeEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x82f5e1,
      emissive: 0x35d6be,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });

    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), stoneMat);
    slab.position.y = -0.23;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    const moss = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.12, d + 0.12), mossRimMat);
    moss.position.y = -0.04;
    moss.receiveShadow = true;
    g.add(moss);

    const runeBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.08, d + 0.16), runeEdgeMat);
    runeBar.position.y = -0.22;
    g.add(runeBar);
  } else {
    // Spirit-light glowing bridge
    const spiritMat = new THREE.MeshPhysicalMaterial({
      color: 0x7cfce7,
      emissive: 0x2de0c8,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.86,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), spiritMat);
    slab.position.y = -0.14;
    g.add(slab);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.12, 0.08, d + 0.12),
      new THREE.MeshBasicMaterial({ color: 0xb8fff4 })
    );
    rim.position.y = -0.02;
    g.add(rim);
  }
  return g;
}

export function buildCrystalFawnMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xa2dcff,
    emissive: 0x3b82d6,
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.15,
    clearcoat: 1,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xd9a8ff,
    emissive: 0x995ce6,
    emissiveIntensity: 0.5,
    roughness: 0.2,
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 * scale, 0.28 * scale, 6, 12), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.34 * scale, 0);
  g.add(body);

  for (const [lx, lz] of [
    [-0.09, 0.12],
    [0.09, 0.12],
    [-0.09, -0.14],
    [0.09, -0.14],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * scale, 0.024 * scale, 0.32 * scale, 8), bodyMat);
    leg.position.set(lx * scale, 0.16 * scale, lz * scale);
    g.add(leg);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * scale, 0.095 * scale, 0.24 * scale, 10), bodyMat);
  neck.position.set(0, 0.5 * scale, 0.18 * scale);
  neck.rotation.x = 0.3;
  g.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 14, 12), bodyMat);
  head.scale.set(0.85, 0.9, 1.15);
  head.position.set(0, 0.62 * scale, 0.25 * scale);
  g.add(head);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035 * scale, 0.12 * scale, 6), hornMat);
    ear.position.set(side * 0.09 * scale, 0.7 * scale, 0.2 * scale);
    ear.rotation.z = side * -0.5;
    g.add(ear);

    const antler = new THREE.Mesh(new THREE.ConeGeometry(0.022 * scale, 0.18 * scale, 5), hornMat);
    antler.position.set(side * 0.055 * scale, 0.77 * scale, 0.24 * scale);
    antler.rotation.z = side * -0.25;
    g.add(antler);
  }

  return g;
}

export function buildGeodeCakeLandmark(
  scale: number,
  frostingTex: THREE.CanvasTexture,
  barkTex: THREE.CanvasTexture
): THREE.Group {
  const cake = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: 0x916e52,
    roughness: 0.78,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x5c9e3e, roughness: 0.85 });
  const lowerMat = new THREE.MeshPhysicalMaterial({
    map: frostingTex,
    roughness: 0.35,
    clearcoat: 0.3,
  });
  const chocoMat = new THREE.MeshStandardMaterial({
    color: 0x3b2016,
    roughness: 0.42,
    metalness: 0.05,
  });
  const pipingMat = new THREE.MeshStandardMaterial({ color: 0x522e1f, roughness: 0.4 });
  const spunSugarMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6fbff,
    emissive: 0x56d8f2,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    metalness: 0.15,
    clearcoat: 1,
    transparent: true,
    opacity: 0.85,
  });
  const geodeShellMat = new THREE.MeshStandardMaterial({ color: 0xdcd4eb, roughness: 0.5 });
  const amethystMat = new THREE.MeshPhysicalMaterial({
    color: 0xa66eff,
    emissive: 0x6224cc,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1,
  });
  const aquaCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x5efce7,
    emissive: 0x1fc4b5,
    emissiveIntensity: 0.75,
    roughness: 0.1,
    clearcoat: 1,
  });

  const pedColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95 * scale, 1.25 * scale, 0.78 * scale, 18),
    woodMat
  );
  pedColumn.position.y = 0.39 * scale;
  pedColumn.castShadow = true;
  pedColumn.receiveShadow = true;
  cake.add(pedColumn);

  const mossBase = new THREE.Mesh(
    new THREE.TorusGeometry(1.22 * scale, 0.14 * scale, 8, 24),
    mossMat
  );
  mossBase.rotation.x = Math.PI / 2;
  mossBase.position.y = 0.08 * scale;
  cake.add(mossBase);

  const platter = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75 * scale, 1.68 * scale, 0.22 * scale, 24),
    woodMat
  );
  platter.position.y = 0.84 * scale;
  platter.castShadow = true;
  platter.receiveShadow = true;
  cake.add(platter);

  const lowerTier = new THREE.Mesh(
    new THREE.CylinderGeometry(1.32 * scale, 1.35 * scale, 0.92 * scale, 28),
    lowerMat
  );
  lowerTier.position.y = 1.41 * scale;
  lowerTier.castShadow = true;
  lowerTier.receiveShadow = true;
  cake.add(lowerTier);

  const flowerColors = [0xffa6c9, 0xfff0b5, 0x9efcf0];
  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI * 2) / 12;
    const fx = Math.cos(ang) * 1.42 * scale;
    const fz = Math.sin(ang) * 1.42 * scale;

    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * scale, 0), spunSugarMat);
    shard.scale.set(0.7, 1.7, 0.7);
    shard.position.set(fx, 1.12 * scale, fz);
    shard.rotation.z = Math.cos(ang) * 0.2;
    cake.add(shard);

    const petal = new THREE.Mesh(
      new THREE.SphereGeometry(0.085 * scale, 8, 8),
      new THREE.MeshStandardMaterial({ color: flowerColors[i % 3], roughness: 0.35 })
    );
    petal.scale.set(1, 0.65, 1);
    petal.position.set(Math.cos(ang + 0.2) * 1.38 * scale, 1.02 * scale, Math.sin(ang + 0.2) * 1.38 * scale);
    cake.add(petal);
  }

  const piping = new THREE.Mesh(
    new THREE.TorusGeometry(1.06 * scale, 0.085 * scale, 8, 28),
    pipingMat
  );
  piping.rotation.x = Math.PI / 2;
  piping.position.y = 1.88 * scale;
  cake.add(piping);

  const upperTier = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0 * scale, 1.02 * scale, 0.85 * scale, 26),
    chocoMat
  );
  upperTier.position.y = 2.31 * scale;
  upperTier.castShadow = true;
  upperTier.receiveShadow = true;
  cake.add(upperTier);

  const leafColors = [0xd96b27, 0xe89b35, 0xb83a24];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI * 0.2 + i * 0.24;
    const ly = 2.65 - (i % 5) * 0.18;
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.11 * scale, 0.22 * scale, 4),
      new THREE.MeshStandardMaterial({ color: leafColors[i % 3], roughness: 0.45 })
    );
    leaf.position.set(Math.sin(ang) * 1.03 * scale, ly * scale, Math.cos(ang) * 1.03 * scale);
    leaf.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.6;
    leaf.rotation.x = 0.5;
    cake.add(leaf);
  }

  const geodeGroup = new THREE.Group();
  geodeGroup.position.set(-0.08 * scale, 2.74 * scale, 0);

  const shellBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46 * scale, 0.54 * scale, 1.45 * scale, 12, 1, false, Math.PI * 0.65, Math.PI * 1.7),
    geodeShellMat
  );
  shellBack.scale.set(1.1, 1, 0.72);
  shellBack.position.y = 0.68 * scale;
  geodeGroup.add(shellBack);

  const capPeak = new THREE.Mesh(new THREE.ConeGeometry(0.5 * scale, 0.55 * scale, 10), geodeShellMat);
  capPeak.scale.set(1.0, 1, 0.68);
  capPeak.position.y = 1.65 * scale;
  geodeGroup.add(capPeak);

  for (let c = 0; c < 14; c++) {
    const ox = ((c % 5) - 2) * 0.14 * scale;
    const oy = 0.22 * scale + Math.floor(c / 5) * 0.38 * scale + (c % 2) * 0.08 * scale;
    const isAqua = Math.abs(ox) < 0.18 * scale && oy < 1.05 * scale;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry((0.12 + (c % 3) * 0.04) * scale, 0),
      isAqua ? aquaCrystalMat : amethystMat
    );
    crystal.scale.set(0.8, 1.45, 0.8);
    crystal.position.set(ox, oy, 0.06 * scale);
    crystal.rotation.set((c % 3) * 0.25, c * 0.4, (c % 2 === 0 ? 1 : -1) * 0.2);
    geodeGroup.add(crystal);
  }
  cake.add(geodeGroup);

  const fawn = buildCrystalFawnMesh(0.75 * scale);
  fawn.position.set(0.48 * scale, 2.74 * scale, 0.34 * scale);
  fawn.rotation.y = -0.45;
  cake.add(fawn);

  return cake;
}

export function buildSickAnimal3D(kind: SickAnimalKind): THREE.Group {
  const g = new THREE.Group();
  const palette: Record<SickAnimalKind, { body: number; accent: number }> = {
    fawn: { body: 0xc98c58, accent: 0xf7e3c6 },
    hedgehog: { body: 0x7d5840, accent: 0xe6c7a8 },
    bunny: { body: 0xf0e9e4, accent: 0xffb3c9 },
    bird: { body: 0x62b8e8, accent: 0xffe082 },
    otter: { body: 0x6b4832, accent: 0xd9b99b },
  };
  const pal = palette[kind] ?? palette.fawn;
  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.5 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), bodyMat);
  body.scale.set(1, 0.82, 1.28);
  body.position.y = 0.26;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bodyMat);
  head.position.set(0, 0.44, 0.24);
  g.add(head);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), accentMat);
  belly.position.set(0, 0.28, 0.32);
  g.add(belly);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1410 });
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, kind === 'bunny' ? 0.28 : 0.14, 6),
      accentMat
    );
    ear.position.set(s * 0.12, 0.62, 0.22);
    ear.rotation.z = s * -0.25;
    g.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), eyeMat);
    eye.position.set(s * 0.085, 0.46, 0.43);
    g.add(eye);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.6, 24),
    new THREE.MeshBasicMaterial({
      color: 0xff9ec7,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.name = 'animalRing';
  g.add(ring);

  return g;
}

export function buildTrash3D(kind: TrashKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'bottle') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x7be0c3,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 10), mat);
    body.rotation.z = 1.25;
    body.position.y = 0.14;
    g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.11, 8), mat);
    neck.rotation.z = 1.25;
    neck.position.set(-0.2, 0.2, 0);
    g.add(neck);
  } else if (kind === 'can') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: 0xe05d5d, metalness: 0.65, roughness: 0.28 })
    );
    body.rotation.z = 1.38;
    body.position.y = 0.12;
    g.add(body);
  } else if (kind === 'wrapper') {
    const wrap = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ color: 0xffc66e, metalness: 0.35, roughness: 0.45 })
    );
    wrap.scale.set(1.3, 0.55, 1.0);
    wrap.position.y = 0.11;
    g.add(wrap);
  } else {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.1, 0.26, 10),
      new THREE.MeshStandardMaterial({ color: 0xf7f1e1, roughness: 0.65 })
    );
    cup.rotation.x = 0.92;
    cup.position.y = 0.13;
    g.add(cup);
  }

  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 20),
    new THREE.MeshBasicMaterial({
      color: 0x8cf8e8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.04;
  aura.name = 'trashAura';
  g.add(aura);

  return g;
}

export function buildMagicalCreature3D(kind: MagicalCreatureKind): THREE.Group {
  const g = new THREE.Group();
  const isFairy = kind === 'fairy';
  const isFox = kind === 'fox';

  if (isFairy) {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffb8f2,
        emissive: 0xff62dc,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );
    core.position.y = 0.45;
    g.add(core);

    const wingMat = new THREE.MeshBasicMaterial({
      color: 0x9efcf0,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), wingMat);
      w.scale.set(1.25, 0.7, 1);
      w.position.set(s * 0.24, 0.52, -0.05);
      w.rotation.y = s * -0.4;
      w.name = s < 0 ? 'wingL' : 'wingR';
      g.add(w);
    }
  } else if (isFox) {
    const furMat = new THREE.MeshStandardMaterial({
      color: 0xffa65c,
      emissive: 0xd96e26,
      emissiveIntensity: 0.25,
      roughness: 0.55,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff0d6, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.3, 6, 12), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.26;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), furMat);
    head.position.set(0, 0.44, 0.22);
    g.add(head);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 8), creamMat);
    tail.rotation.x = -0.9;
    tail.position.set(0, 0.34, -0.3);
    g.add(tail);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 5), furMat);
      ear.position.set(s * 0.09, 0.6, 0.2);
      g.add(ear);
    }
  } else {
    const plumMat = new THREE.MeshStandardMaterial({
      color: 0xa6d8ff,
      emissive: 0x458be0,
      emissiveIntensity: 0.3,
      roughness: 0.5,
    });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf7f2de, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), plumMat);
    body.scale.set(0.92, 1.25, 0.9);
    body.position.y = 0.36;
    g.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bellyMat);
    chest.position.set(0, 0.33, 0.09);
    g.add(chest);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe478 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
      eye.position.set(s * 0.08, 0.48, 0.19);
      g.add(eye);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), plumMat);
      wing.scale.set(0.4, 1.1, 0.8);
      wing.position.set(s * 0.21, 0.36, 0);
      wing.name = s < 0 ? 'wingL' : 'wingR';
      g.add(wing);
    }
  }

  const blessRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.45, 22),
    new THREE.MeshBasicMaterial({
      color: 0xffe485,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  blessRing.rotation.x = -Math.PI / 2;
  blessRing.position.y = 0.04;
  blessRing.name = 'blessRing';
  g.add(blessRing);

  return g;
}

export function buildForestBaddie3D(kind: ForestBaddieKind): THREE.Group {
  const g = new THREE.Group();
  const isGnome = kind === 'gnome';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isGnome ? 0x2c1b47 : 0x283622,
    emissive: isGnome ? 0x521d6b : 0x3b1e4d,
    emissiveIntensity: 0.4,
    roughness: 0.6,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: isGnome ? 0x802b5c : 0x6b264e,
    emissive: 0x9c2464,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff6b95 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.44, 10), bodyMat);
  body.position.y = 0.24;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bodyMat);
  head.position.y = 0.56;
  g.add(head);

  const hat = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, isGnome ? 0.48 : 0.34, 8),
    capMat
  );
  hat.position.y = isGnome ? 0.86 : 0.78;
  g.add(hat);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eye.position.set(s * 0.08, 0.58, 0.18);
    g.add(eye);
  }

  return g;
}

export function buildStoneArch3D(barkTex: THREE.CanvasTexture): {
  group: THREE.Group;
  runeMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d4a,
    roughness: 0.9,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: 0x4ca862,
    roughness: 0.82,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x6cfce8,
    emissive: 0x26d9c2,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  // Wide clearance (~6.2m wide, 4.9m tall) matching drawStoneArch proportions!
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.56, 4.5, 9), stoneMat);
    pillar.position.set(s * 3.1, 2.25, 0);
    pillar.castShadow = true;
    group.add(pillar);

    for (let r = 0; r < 3; r++) {
      const rune = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), runeMat);
      rune.position.set(s * 2.75, 1.1 + r * 0.95, 0.34);
      group.add(rune);
    }
  }

  const crown = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.4, 8, 22, Math.PI), stoneMat);
  crown.position.y = 4.25;
  group.add(crown);

  const mossCap = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.18, 6, 16, Math.PI * 0.85), mossMat);
  mossCap.position.y = 4.5;
  mossCap.rotation.z = 0.2;
  group.add(mossCap);

  const apexRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), runeMat);
  apexRune.position.set(0, 7.2, 0.24);
  group.add(apexRune);

  return { group, runeMat };
}

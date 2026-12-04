import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import l1EmeraldGlade from '../assets/images/l1_emerald_glade_storybook_1795775337005.jpg';
import l1MoonpetalWoods from '../assets/images/l1_moonpetal_woods_1795615998830.jpg';
import l1StarlitSanctuary from '../assets/images/l1_starlit_sanctuary_1795615999076.jpg';
import { audioEngine } from '../game/audio';
import {
  SANCTUARY_Z,
  TRAIL_LENGTH,
  buildForestBaddie3D,
  buildGeodeCakeLandmark,
  buildMagicalCreature3D,
  buildPlatform3D,
  buildSanctuaryTree3D,
  buildSickAnimal3D,
  buildSpiritHollow3D,
  buildStoneArch3D,
  buildTrash3D,
  createLeafParticleTexture,
  createMossyBarkTexture,
  createOmbreFrostingTexture,
  createRainStreakTexture,
  createSideBackdropAlphaMask,
  createSoftGlowTexture,
  createTrailGroundTexture,
  groundHeightAt,
  pathCenterX,
  registerOccludableProp,
  type BoxCollider,
  type CylinderCollider,
  type OccludableProp,
  type SolidCollider,
} from '../game/level5World';
import { getSavedGameSummary, loadGameState, saveGameState } from '../game/save';
import { saveShopProgress, type SavedShopProgress } from '../game/shop';
import {
  animateSpiritAccessories,
  createSpiritCharacterRig,
  detectSoftwareGl,
  disposeObject3D,
} from '../game/spirit3d';
import type {
  ForestBaddieKind,
  GamePhase,
  HudSnapshot,
  MagicalCreatureKind,
  SickAnimalKind,
  TrashKind,
} from '../game/types';
import { clamp, type WeatherWeights } from '../game/world';

export interface Level5Input {
  left: boolean;
  right: boolean;
  forward: boolean;
  backward: boolean;
  jumpHeld: boolean;
}

export interface Level5ViewportHandle {
  input: Level5Input;
  triggerJump: () => void;
  releaseJump: () => void;
  triggerPulse: () => void;
  activateFlyingFlower: () => boolean;
  helpNearbyAnimal: () => boolean;
  saveGame: () => boolean;
  respawnAtLantern: () => void;
  restartLevel: () => void;
  clearHeldInputs: () => void;
  loadFromSaved: () => boolean;
}

interface Level5ViewportProps {
  phase: GamePhase;
  shopProgress: SavedShopProgress;
  isTouchDevice: boolean;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onEarnDewdrops: (amount: number) => void;
  onPhaseChange: (nextPhase: GamePhase) => void;
}

interface ProjectedPrompt {
  id: string;
  x: number;
  y: number;
  label: string;
  kind: 'animal' | 'popup';
  color?: string;
  animalId?: number;
}

interface BiomeSpec3D {
  name: string;
  sky: number;
  fog: number;
  hemiSky: number;
  sun: number;
}

const BIOME_SPECS_3D: BiomeSpec3D[] = [
  { name: 'Emerald Sunbeam Glade', sky: 0x153b3b, fog: 0x2c6358, hemiSky: 0xdfffe8, sun: 0xffefc2 },
  { name: 'Sunken Coral Grotto', sky: 0x0b3a4a, fog: 0x165e6b, hemiSky: 0xb8fff6, sun: 0xd8fff5 },
  { name: 'Moonpetal Biolume Woods', sky: 0x181945, fog: 0x2b275c, hemiSky: 0xc2c8ff, sun: 0xffd6f6 },
  { name: 'Starlit Spirit Sanctuary', sky: 0x0b2239, fog: 0x18485c, hemiSky: 0xb8f8ff, sun: 0xffe8b8 },
];

type WeatherMode3D = 'SUNNY' | 'LEAVES' | 'RAIN' | 'SNOW' | 'FLURRY';

interface SeasonStep3D {
  mode: WeatherMode3D;
  label: string;
  skyTint: number;
  fogTint: number;
  sunMult: number;
  weights: WeatherWeights;
}

const SEASON_STEPS_3D: SeasonStep3D[] = [
  {
    mode: 'SUNNY',
    label: 'Warm Sunbeams',
    skyTint: 0x1b4744,
    fogTint: 0x336e61,
    sunMult: 1.05,
    weights: { leaves: 0.25, rain: 0, flurry: 0, snow: 0, underwater: 0, sunny: 1 },
  },
  {
    mode: 'LEAVES',
    label: 'Drifting Leaves',
    skyTint: 0x24483a,
    fogTint: 0x3f694f,
    sunMult: 0.98,
    weights: { leaves: 0.9, rain: 0, flurry: 0, snow: 0, underwater: 0, sunny: 0.35 },
  },
  {
    mode: 'RAIN',
    label: 'Soft Silver Rain',
    skyTint: 0x142c42,
    fogTint: 0x274c63,
    sunMult: 0.74,
    weights: { leaves: 0.05, rain: 0.95, flurry: 0, snow: 0, underwater: 0, sunny: 0 },
  },
  {
    mode: 'SNOW',
    label: 'Gentle Snowfall',
    skyTint: 0x1c3452,
    fogTint: 0x365878,
    sunMult: 0.84,
    weights: { leaves: 0, rain: 0, flurry: 0, snow: 0.95, underwater: 0, sunny: 0 },
  },
  {
    mode: 'FLURRY',
    label: 'Starlight Flurry',
    skyTint: 0x1e224d,
    fogTint: 0x383d70,
    sunMult: 0.88,
    weights: { leaves: 0, rain: 0, flurry: 0.92, snow: 0.15, underwater: 0, sunny: 0 },
  },
];

export const Level5Viewport = React.forwardRef<Level5ViewportHandle, Level5ViewportProps>(
  ({ phase, shopProgress, isTouchDevice, onHudUpdate, onEarnDewdrops, onPhaseChange }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const phaseRef = useRef<GamePhase>(phase);
    const shopRef = useRef<SavedShopProgress>(shopProgress);
    const isTouchRef = useRef<boolean>(isTouchDevice);
    const onHudRef = useRef(onHudUpdate);
    const onEarnDewRef = useRef(onEarnDewdrops);
    const onPhaseRef = useRef(onPhaseChange);

    const [webglUnavailable, setWebglUnavailable] = useState(false);
    const [prompts, setPrompts] = useState<ProjectedPrompt[]>([]);

    useEffect(() => {
      phaseRef.current = phase;
    }, [phase]);
    useEffect(() => {
      shopRef.current = shopProgress;
      actionsRef.current?.applyShopLoadout();
    }, [shopProgress]);
    useEffect(() => {
      isTouchRef.current = isTouchDevice;
    }, [isTouchDevice]);
    useEffect(() => {
      onHudRef.current = onHudUpdate;
    }, [onHudUpdate]);
    useEffect(() => {
      onEarnDewRef.current = onEarnDewdrops;
    }, [onEarnDewdrops]);
    useEffect(() => {
      onPhaseRef.current = onPhaseChange;
    }, [onPhaseChange]);

    const inputRef = useRef<Level5Input>({
      left: false,
      right: false,
      forward: false,
      backward: false,
      jumpHeld: false,
    });

    const actionsRef = useRef<{
      triggerJump: () => void;
      releaseJump: () => void;
      triggerPulse: () => void;
      activateFlyingFlower: () => boolean;
      helpNearbyAnimal: () => boolean;
      saveGame: () => boolean;
      respawnAtLantern: () => void;
      restartLevel: () => void;
      loadFromSaved: () => boolean;
      applyShopLoadout: () => void;
      clickAnimalById: (id: number) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      input: inputRef.current,
      triggerJump: () => actionsRef.current?.triggerJump(),
      releaseJump: () => actionsRef.current?.releaseJump(),
      triggerPulse: () => actionsRef.current?.triggerPulse(),
      activateFlyingFlower: () => actionsRef.current?.activateFlyingFlower() ?? false,
      helpNearbyAnimal: () => actionsRef.current?.helpNearbyAnimal() ?? false,
      saveGame: () => actionsRef.current?.saveGame() ?? false,
      respawnAtLantern: () => actionsRef.current?.respawnAtLantern(),
      restartLevel: () => actionsRef.current?.restartLevel(),
      clearHeldInputs: () => {
        inputRef.current.left = false;
        inputRef.current.right = false;
        inputRef.current.forward = false;
        inputRef.current.backward = false;
        inputRef.current.jumpHeld = false;
      },
      loadFromSaved: () => actionsRef.current?.loadFromSaved() ?? false,
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const initW = Math.max(320, container.clientWidth);
      const initH = Math.max(240, container.clientHeight);
      renderer.setSize(initW, initH);

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.touchAction = 'none';
      container.innerHTML = '';
      container.appendChild(canvas);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };
      const handleContextRestored = () => {
        setWebglUnavailable(false);
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      const skyColor = new THREE.Color(0x153b3b);
      const fogColor = new THREE.Color(0x2c6358);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0115);

      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        // Fallback gracefully to Hemisphere/Directional lights if PMREM fails
      }

      const camera = new THREE.PerspectiveCamera(56, initW / initH, 0.25, 220);
      camera.position.set(0, 4.1, 7.2);

      const hemi = new THREE.HemisphereLight(0xdfffe8, 0x13332b, 1.38);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xffefc2, 1.95);
      sunLight.position.set(16, 28, 12);
      sunLight.castShadow = !isSoftwareGl;
      if (!isSoftwareGl) {
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 75;
        sunLight.shadow.camera.left = -22;
        sunLight.shadow.camera.right = 22;
        sunLight.shadow.camera.top = 22;
        sunLight.shadow.camera.bottom = -22;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.02;
      }
      scene.add(sunLight);
      scene.add(sunLight.target);

      const rimLight = new THREE.DirectionalLight(0x69f0bd, 0.78);
      rimLight.position.set(-14, 10, -24);
      scene.add(rimLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const trailTex = createTrailGroundTexture(maxAniso);
      const barkTex = createMossyBarkTexture(maxAniso);
      const frostingTex = createOmbreFrostingTexture(maxAniso);
      const softGlowTex = createSoftGlowTexture();
      const rainStreakTex = createRainStreakTexture();
      const leafTex = createLeafParticleTexture();
      const sideMaskTex = createSideBackdropAlphaMask();

      // Load our Storybook Theme Backdrop Artwork so the theme visibly frames both sides & horizon!
      const baseUrl = import.meta.env.BASE_URL.endsWith('/')
        ? import.meta.env.BASE_URL
        : `${import.meta.env.BASE_URL}/`;
      const gladeThemeUrl = `${baseUrl}assets/aistudio/image_912cc8bc.png`;
      const texLoader = new THREE.TextureLoader();
      const loadedBackdropTextures: THREE.Texture[] = [];
      const loadThemeTex = (url: string, mirrored = false, fallbackUrl?: string): THREE.Texture => {
        const t = texLoader.load(url, undefined, undefined, () => {
          if (fallbackUrl && fallbackUrl !== url) {
            texLoader.load(fallbackUrl, (fb) => {
              t.image = fb.image;
              t.needsUpdate = true;
            });
          }
        });
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        if (mirrored) {
          t.repeat.set(-1, 1);
          t.offset.set(1, 0);
        }
        t.anisotropy = maxAniso;
        loadedBackdropTextures.push(t);
        return t;
      };

      const texGlade = loadThemeTex(gladeThemeUrl, false, l1EmeraldGlade);
      const texGladeMirror = loadThemeTex(gladeThemeUrl, true, l1EmeraldGlade);
      const texEmerald = loadThemeTex(l1EmeraldGlade, false);
      const texEmeraldMirror = loadThemeTex(l1EmeraldGlade, true);
      const texMoonpetal = loadThemeTex(l1MoonpetalWoods, false);
      const texMoonpetalMirror = loadThemeTex(l1MoonpetalWoods, true);
      const texSanctuary = loadThemeTex(l1StarlitSanctuary, false);

      // Occludable props & Solid colliders
      const occludables: OccludableProp[] = [];
      const colliders: SolidCollider[] = [];
      const registerCylinderCollider = (
        x: number,
        z: number,
        radius: number,
        yMin: number,
        yMax: number
      ) => {
        colliders.push({ kind: 'cylinder', x, z, radius, yMin, yMax });
      };
      const registerBoxCollider = (
        x: number,
        z: number,
        rx: number,
        rz: number,
        yMin: number,
        yMax: number,
        dynamic = false
      ): BoxCollider => {
        const col: BoxCollider = { kind: 'box', x, z, rx, rz, yMin, yMax, dynamic };
        colliders.push(col);
        return col;
      };

      // Rolling Enchanted Trail Terrain (matching Whispering Woods colors)
      const terrainGeo = new THREE.PlaneGeometry(34, TRAIL_LENGTH + 52, 52, 180);
      terrainGeo.rotateX(-Math.PI / 2);
      const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i) - (TRAIL_LENGTH * 0.5 - 12);
        const cx = pathCenterX(vz);
        const worldX = vx + cx;
        posAttr.setX(i, worldX);
        posAttr.setZ(i, vz);
        posAttr.setY(i, groundHeightAt(worldX, vz));
      }
      terrainGeo.computeVertexNormals();
      const terrainMat = new THREE.MeshStandardMaterial({
        map: trailTex,
        roughness: 0.88,
        metalness: 0.02,
      });
      const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
      terrainMesh.receiveShadow = true;
      scene.add(terrainMesh);

      // Scenic Side Theme Backdrop Murals flanking BOTH left & right sides down the entire trail!
      const sideBackdropGeo = new THREE.PlaneGeometry(34, 18.5);
      const sideBackdropMats: THREE.MeshBasicMaterial[] = [];
      for (let seg = 0; seg < 7; seg++) {
        const zCenter = 6 - seg * 29;
        const mirrored = seg % 2 === 1;
        const map =
          seg <= 1
            ? mirrored
              ? texGladeMirror
              : texGlade
            : seg <= 3
              ? mirrored
                ? texEmeraldMirror
                : texEmerald
              : seg <= 5
                ? mirrored
                  ? texMoonpetalMirror
                  : texMoonpetal
                : texSanctuary;

        for (const side of [-1, 1]) {
          const mat = new THREE.MeshBasicMaterial({
            map,
            alphaMap: sideMaskTex,
            transparent: true,
            opacity: 0.92,
            color: 0xdffcf4,
            side: THREE.DoubleSide,
            fog: false,
            depthWrite: false,
          });
          sideBackdropMats.push(mat);
          const panel = new THREE.Mesh(sideBackdropGeo, mat);
          const px = pathCenterX(zCenter) + side * 12.2;
          const py = groundHeightAt(px, zCenter) + 6.2;
          panel.position.set(px, py, zCenter);
          // Slight inward cant so both sides of our theme artwork frame the viewport cleanly!
          panel.rotation.y = side * -(Math.PI * 0.42);
          scene.add(panel);
        }
      }

      // Far Starlit Sanctuary Horizon Panorama behind the Giant Sanctuary Tree
      const horizonMat = new THREE.MeshBasicMaterial({
        map: texSanctuary,
        alphaMap: sideMaskTex,
        transparent: true,
        opacity: 0.96,
        color: 0xd8f8ff,
        fog: false,
        depthWrite: false,
      });
      const horizonPanel = new THREE.Mesh(new THREE.PlaneGeometry(66, 30), horizonMat);
      horizonPanel.position.set(pathCenterX(SANCTUARY_Z), 13.5, SANCTUARY_Z - 24);
      scene.add(horizonPanel);

      // Upper Starfield & Shimmering Aurora Ribbons matching Levels 1–4 celestials
      const starCount = 220;
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const sz = 10 - Math.random() * (TRAIL_LENGTH + 40);
        starPos[i * 3] = pathCenterX(sz) + (Math.random() - 0.5) * 44;
        starPos[i * 3 + 1] = 16 + Math.random() * 14;
        starPos[i * 3 + 2] = sz;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      scene.add(
        new THREE.Points(
          starGeo,
          new THREE.PointsMaterial({
            color: 0xeaf7ff,
            map: softGlowTex,
            size: 0.45,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            fog: false,
          })
        )
      );

      const auroraRibbons: THREE.Mesh[] = [];
      for (let r = 0; r < 2; r++) {
        const aMat = new THREE.MeshBasicMaterial({
          color: r === 0 ? 0x5cffd6 : 0xa88cff,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        });
        const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(36, 5.5, 16, 1), aMat);
        ribbon.position.set(pathCenterX(-135), 21 + r * 2.2, -148 - r * 14);
        ribbon.rotation.x = 0.35;
        scene.add(ribbon);
        auroraRibbons.push(ribbon);
      }

      // Starting Spirit Hollow Archway right behind spawn (matching Levels 1–4!)
      const startX = pathCenterX(1.8);
      const startY = groundHeightAt(startX, 1.8);
      const spiritHollow = buildSpiritHollow3D(barkTex);
      spiritHollow.position.set(startX, startY - 0.1, 1.8);
      scene.add(spiritHollow);
      registerOccludableProp(occludables, spiritHollow, new THREE.Vector3(0, 2.5, 0), 3.2, 0.22);
      // Solid root column colliders on left and right sides of the hollow entrance
      registerCylinderCollider(startX - 2.55, 1.8, 0.92, startY, startY + 4.2);
      registerCylinderCollider(startX + 2.55, 1.8, 0.92, startY, startY + 4.2);

      // Sunlit Forest Pools & Cascading Waterfalls alongside the Glade Banks
      const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x3ecfb8,
        emissive: 0x166b64,
        emissiveIntensity: 0.38,
        roughness: 0.14,
        metalness: 0.15,
        clearcoat: 1,
        transparent: true,
        opacity: 0.84,
      });
      const waterStrips: THREE.Mesh[] = [];
      for (const wp of [
        { z: -24, side: -1 },
        { z: -56, side: 1 },
        { z: -88, side: -1 },
        { z: -120, side: 1 },
        { z: -152, side: -1 },
      ]) {
        const px = pathCenterX(wp.z) + wp.side * 6.4;
        const py = groundHeightAt(px, wp.z) + 0.18;
        const pool = new THREE.Mesh(new THREE.CircleGeometry(2.7, 20), waterMat);
        pool.rotation.x = -Math.PI / 2;
        pool.scale.set(0.85, 1.5, 1);
        pool.position.set(px, py, wp.z);
        scene.add(pool);

        const fall = new THREE.Mesh(
          new THREE.PlaneGeometry(1.5, 7.2),
          new THREE.MeshBasicMaterial({
            color: 0x9efcf0,
            transparent: true,
            opacity: 0.44,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        fall.position.set(px + wp.side * 1.4, py + 3.4, wp.z);
        fall.rotation.y = wp.side * -0.5;
        scene.add(fall);
        waterStrips.push(fall);
      }

      // Volumetric Diagonal Golden Sunbeams
      const sunbeams: THREE.Mesh[] = [];
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffe8a3,
        transparent: true,
        opacity: 0.085,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      for (let b = 0; b < 9; b++) {
        const bz = -10 - b * 19;
        const bx = pathCenterX(bz) + (b % 2 === 0 ? -2.2 : 2.2);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 3.6, 22, 12, 1, true), beamMat.clone());
        beam.position.set(bx, groundHeightAt(bx, bz) + 9, bz);
        beam.rotation.z = -0.34;
        beam.rotation.x = 0.12;
        scene.add(beam);
        sunbeams.push(beam);
      }

      // Gnarled Storybook Mossy Trees with Dangling Vines + Solid Trunk Colliders!
      const barkMat = new THREE.MeshStandardMaterial({
        map: barkTex,
        color: 0x543c29,
        roughness: 0.85,
      });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0x1d4d3e,
        roughness: 0.78,
      });
      const mossCapMat = new THREE.MeshStandardMaterial({ color: 0x4ca862, roughness: 0.8 });
      const hollowOrbMat = new THREE.MeshStandardMaterial({
        color: 0xfff3b0,
        emissive: 0xffc64d,
        emissiveIntensity: 1.4,
        roughness: 0.15,
      });
      const vineMat = new THREE.MeshBasicMaterial({
        color: 0x69f0bd,
        transparent: true,
        opacity: 0.52,
      });

      for (let t = 0; t < 28; t++) {
        const tz = -5 - t * 6.0;
        const side = t % 2 === 0 ? -1 : 1;
        const dist = 5.6 + (t % 3) * 1.15;
        const tx = pathCenterX(tz) + side * dist;
        const ty = groundHeightAt(tx, tz);
        const h = 8.4 + (t % 4) * 1.3;

        const treeGroup = new THREE.Group();
        treeGroup.position.set(tx, ty - 0.3, tz);

        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.88, h, 9), barkMat);
        trunk.position.y = h * 0.5;
        trunk.rotation.z = -side * 0.06;
        trunk.castShadow = !isSoftwareGl;
        treeGroup.add(trunk);

        const rootCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.35, 0),
          new THREE.Vector3(-side * 1.15, 0.5, 0.25),
          new THREE.Vector3(-side * 2.0, 0.1, 0.1),
        ]);
        treeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 8, 0.2, 7, false), barkMat));

        const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(2.7, 1), canopyMat);
        canopy.scale.set(1.25, 0.62, 1.1);
        canopy.position.set(-side * 0.45, h + 0.5, 0);
        treeGroup.add(canopy);

        const mossShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), mossCapMat);
        mossShoulder.scale.set(1.25, 0.55, 1.1);
        mossShoulder.position.set(-side * 0.72, 0.78, 0.2);
        treeGroup.add(mossShoulder);

        if (t % 2 === 0) {
          const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 2.8, 5), vineMat);
          vine.position.set(-side * 1.2, h - 1.4, 0.6);
          treeGroup.add(vine);
        }

        if (t % 3 === 0) {
          const hollow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), hollowOrbMat);
          hollow.position.set(-side * 0.52, 2.2 + (t % 2) * 1.0, 0.28);
          treeGroup.add(hollow);
        }

        scene.add(treeGroup);
        registerOccludableProp(occludables, treeGroup, new THREE.Vector3(0, 3.6, 0), 2.8, 0.2);
        // Solid trunk collider so Spirit cannot walk through any tree trunk!
        registerCylinderCollider(tx, tz, 0.92, ty - 0.5, ty + h);
      }

      // Instanced Ferns along Outer Banks
      const fernCount = 150;
      const fernMesh = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.25, 0.9, 5),
        new THREE.MeshStandardMaterial({ color: 0x3fa84e, roughness: 0.72 }),
        fernCount
      );
      const dummy = new THREE.Object3D();
      const tintColor = new THREE.Color();
      for (let i = 0; i < fernCount; i++) {
        const fz = -2 - (i / fernCount) * (TRAIL_LENGTH + 8);
        const side = i % 2 === 0 ? -1 : 1;
        const fx = pathCenterX(fz) + side * (3.9 + ((i * 37) % 100) * 0.068);
        const fy = groundHeightAt(fx, fz);
        dummy.position.set(fx, fy + 0.22, fz);
        dummy.rotation.set(((i % 5) - 2) * 0.14, i * 0.7, side * -0.42);
        const sc = 0.72 + (i % 4) * 0.18;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        fernMesh.setMatrixAt(i, dummy.matrix);
        tintColor.setHSL(0.37 + (i % 5) * 0.015, 0.58, 0.4 + (i % 3) * 0.05);
        fernMesh.setColorAt(i, tintColor);
      }
      fernMesh.instanceMatrix.needsUpdate = true;
      if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;
      fernMesh.computeBoundingSphere();
      scene.add(fernMesh);

      // Decorative Small Cyan & Pink Glowing Mushrooms along Outer Banks
      const mushStemMat = new THREE.MeshStandardMaterial({ color: 0xeef8f6, roughness: 0.65 });
      const cyanCapMat = new THREE.MeshStandardMaterial({
        color: 0x5cf7d8,
        emissive: 0x26d9bf,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });
      const pinkCapMat = new THREE.MeshStandardMaterial({
        color: 0xff8be6,
        emissive: 0xe63eb8,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });
      for (let m = 0; m < 44; m++) {
        const mz = -3 - m * 3.9;
        const side = m % 2 === 0 ? -1 : 1;
        const mx = pathCenterX(mz) + side * (3.8 + (m % 4) * 0.55);
        const my = groundHeightAt(mx, mz);
        const s = 0.78 + (m % 3) * 0.22;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.26 * s, 8), mushStemMat);
        stem.position.set(mx, my + 0.13 * s, mz);
        scene.add(stem);
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.19 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
          m % 3 === 1 ? pinkCapMat : cyanCapMat
        );
        cap.position.set(mx, my + 0.24 * s, mz);
        scene.add(cap);
      }

      // Stone Rune Arches matching Levels 1–4 layout (with solid left/right pillar colliders!)
      interface StoneArch3D {
        z: number;
        x: number;
        glow: number;
        runeMat: THREE.MeshStandardMaterial;
      }
      const stoneArches: StoneArch3D[] = [];
      for (const az of [-14, -46, -80, -114, -148, -162]) {
        const ax = pathCenterX(az);
        const ay = groundHeightAt(ax, az);
        const { group, runeMat } = buildStoneArch3D(barkTex);
        group.position.set(ax, ay - 0.1, az);
        scene.add(group);
        registerOccludableProp(occludables, group, new THREE.Vector3(0, 3.0, 0), 3.2, 0.24);
        // Solid colliders on the two pillars so you walk through the open arch, never through pillars!
        registerCylinderCollider(ax - 3.1, az, 0.58, ay, ay + 4.6);
        registerCylinderCollider(ax + 3.1, az, 0.58, ay, ay + 4.6);
        stoneArches.push({ z: az, x: ax, glow: 0.25, runeMat });
      }

      // Wind Streams (luminous upward columns matching Levels 1–4!)
      interface WindStream3D {
        x: number;
        yBot: number;
        yTop: number;
        z: number;
        radius: number;
        rings: THREE.Mesh[];
      }
      const windStreams: WindStream3D[] = [];
      for (const wz of [-27, -56, -86, -112, -138, -156]) {
        const wx = pathCenterX(wz) + (wz === -56 || wz === -112 ? 1.5 : -1.5);
        const yBot = groundHeightAt(wx, wz);
        const yTop = yBot + 6.8;
        const wg = new THREE.Group();
        wg.position.set(wx, yBot, wz);

        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(1.15, 0.95, 6.8, 16, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0x7cfce7,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        col.position.y = 3.4;
        wg.add(col);

        const rings: THREE.Mesh[] = [];
        for (let r = 0; r < 3; r++) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.95, 0.045, 8, 28),
            new THREE.MeshBasicMaterial({
              color: 0xa6fff0,
              transparent: true,
              opacity: 0.55,
              depthWrite: false,
            })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = (r * 6.8) / 3;
          wg.add(ring);
          rings.push(ring);
        }

        scene.add(wg);
        windStreams.push({ x: wx, yBot, yTop, z: wz, radius: 1.55, rings });
      }

      // Playable Platforms matching Levels 1–4 tiered progression going forward into -Z!
      interface Platform3D {
        x: number;
        y: number;
        z: number;
        rx: number;
        rz: number;
      }
      const platforms: Platform3D[] = [];

      const platformLayout: Array<{
        z: number;
        xOff: number;
        lift: number;
        w: number;
        d: number;
        kind: 'branch' | 'stone' | 'spirit';
      }> = [
        { z: -9, xOff: -1.6, lift: 1.55, w: 3.1, d: 3.2, kind: 'branch' },
        { z: -13, xOff: 1.5, lift: 2.55, w: 3.1, d: 3.2, kind: 'branch' },
        { z: -19, xOff: -1.4, lift: 1.75, w: 3.3, d: 3.4, kind: 'stone' },
        { z: -24, xOff: 1.4, lift: 2.85, w: 3.1, d: 3.2, kind: 'branch' },
        { z: -29, xOff: 0, lift: 2.05, w: 3.4, d: 3.5, kind: 'spirit' },
        { z: -36, xOff: -1.6, lift: 2.25, w: 3.5, d: 3.4, kind: 'branch' },
        { z: -41, xOff: 1.5, lift: 3.35, w: 3.0, d: 3.2, kind: 'spirit' },
        { z: -50, xOff: -1.5, lift: 1.85, w: 3.3, d: 3.4, kind: 'stone' },
        { z: -55, xOff: 1.5, lift: 2.95, w: 3.3, d: 3.4, kind: 'branch' },
        { z: -61, xOff: -0.4, lift: 2.25, w: 3.2, d: 3.4, kind: 'spirit' },
        { z: -67, xOff: 1.6, lift: 3.35, w: 3.5, d: 3.6, kind: 'branch' },
        { z: -73, xOff: -1.5, lift: 2.45, w: 3.4, d: 3.4, kind: 'stone' },
        { z: -79, xOff: 1.1, lift: 3.55, w: 3.2, d: 3.4, kind: 'spirit' },
        { z: -87, xOff: -1.5, lift: 2.1, w: 3.5, d: 3.5, kind: 'branch' },
        { z: -93, xOff: 1.6, lift: 1.95, w: 3.3, d: 3.4, kind: 'stone' },
        { z: -98, xOff: -0.6, lift: 3.15, w: 3.5, d: 3.5, kind: 'spirit' },
        { z: -105, xOff: 1.5, lift: 2.35, w: 3.6, d: 3.6, kind: 'branch' },
        { z: -111, xOff: -1.5, lift: 3.5, w: 3.4, d: 3.5, kind: 'spirit' },
        { z: -118, xOff: 0.2, lift: 2.25, w: 3.5, d: 3.6, kind: 'stone' },
        { z: -125, xOff: -1.6, lift: 2.05, w: 3.4, d: 3.5, kind: 'branch' },
        { z: -130, xOff: 1.5, lift: 3.2, w: 3.3, d: 3.4, kind: 'spirit' },
        { z: -137, xOff: -0.5, lift: 2.25, w: 3.5, d: 3.5, kind: 'stone' },
        { z: -144, xOff: 1.5, lift: 3.35, w: 3.4, d: 3.5, kind: 'spirit' },
        { z: -151, xOff: -1.4, lift: 2.15, w: 3.6, d: 3.6, kind: 'branch' },
        { z: -157, xOff: 0.6, lift: 3.25, w: 3.4, d: 3.6, kind: 'spirit' },
        { z: -163, xOff: 0, lift: 2.1, w: 4.0, d: 3.8, kind: 'spirit' },
      ];

      for (const ps of platformLayout) {
        const px = pathCenterX(ps.z) + ps.xOff;
        const py = groundHeightAt(px, ps.z) + ps.lift;
        const platGroup = buildPlatform3D(ps.kind, ps.w, ps.d, barkTex);
        platGroup.position.set(px, py, ps.z);
        scene.add(platGroup);
        registerOccludableProp(occludables, platGroup, new THREE.Vector3(0, -0.15, 0), ps.w * 0.55, 0.26);

        const rx = ps.w * 0.5;
        const rz = ps.d * 0.5;
        platforms.push({ x: px, y: py + 0.04, z: ps.z, rx: rx + 0.08, rz: rz + 0.08 });
        // Solid side/underside slab collider so you CANNOT walk sideways or clip upward through platforms!
        registerBoxCollider(px, ps.z, rx, rz, py - 0.55, py - 0.08, false);
      }

      // Level 5 Dessert Geode Cake Alcove Landmarks (tucked cleanly along scenic trail edges, fully solid!)
      const cakeWaypoints = [
        { z: -43, xOff: -2.9, scale: 0.78 },
        { z: -90, xOff: 2.95, scale: 0.82 },
        { z: -134, xOff: -2.9, scale: 0.82 },
      ];
      for (const cw of cakeWaypoints) {
        const x = pathCenterX(cw.z) + cw.xOff;
        const baseY = groundHeightAt(x, cw.z);
        const landmark = buildGeodeCakeLandmark(cw.scale, frostingTex, barkTex);
        landmark.position.set(x, baseY, cw.z);
        scene.add(landmark);
        registerOccludableProp(
          occludables,
          landmark,
          new THREE.Vector3(0, 2.0 * cw.scale, 0),
          2.1 * cw.scale,
          0.18
        );
        // Standable top tiers
        platforms.push({
          x,
          y: baseY + 0.95 * cw.scale,
          z: cw.z,
          rx: 1.75 * cw.scale,
          rz: 1.75 * cw.scale,
        });
        platforms.push({
          x,
          y: baseY + 2.74 * cw.scale,
          z: cw.z,
          rx: 1.08 * cw.scale,
          rz: 1.08 * cw.scale,
        });
        // Solid cake tier colliders (you can climb onto tiers, NEVER walk through them!)
        registerCylinderCollider(x, cw.z, 1.48 * cw.scale, baseY, baseY + 1.85 * cw.scale);
        registerCylinderCollider(
          x,
          cw.z,
          1.05 * cw.scale,
          baseY + 1.85 * cw.scale,
          baseY + 2.7 * cw.scale
        );
      }

      // Drifting Moving Skywood Platforms with Soft Cloud Puffs Underneath (matching drawMovingPlatform!)
      interface MovingPlatform3D {
        baseX: number;
        baseY: number;
        z: number;
        x: number;
        y: number;
        prevX: number;
        prevY: number;
        dx: number;
        dy: number;
        speed: number;
        phase: number;
        rx: number;
        rz: number;
        group: THREE.Group;
        collider: BoxCollider;
      }
      const platWoodMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0x4a3322, roughness: 0.78 });
      const cloudPuffMat = new THREE.MeshBasicMaterial({
        color: 0xdff8ff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const movingPlatforms: MovingPlatform3D[] = [
        { z: -33, xOff: 0, lift: 2.35, dx: 2.1, dy: 0, speed: 1.25, phase: 0 },
        { z: -83, xOff: 0, lift: 2.55, dx: 2.2, dy: 0.35, speed: 1.15, phase: 1.5 },
        { z: -122, xOff: 0, lift: 2.45, dx: 2.1, dy: 0, speed: 1.35, phase: 2.4 },
        { z: -147, xOff: 0, lift: 2.55, dx: 0, dy: 0.9, speed: 1.45, phase: 0.7 },
      ].map((mp) => {
        const bx = pathCenterX(mp.z) + mp.xOff;
        const by = groundHeightAt(bx, mp.z) + mp.lift;
        const grp = new THREE.Group();
        grp.position.set(bx, by, mp.z);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.34, 3.1), platWoodMat);
        slab.position.y = -0.2;
        grp.add(slab);
        const mossCrest = new THREE.Mesh(
          new THREE.BoxGeometry(3.22, 0.14, 3.22),
          new THREE.MeshStandardMaterial({
            color: 0x6be09a,
            emissive: 0x26b89e,
            emissiveIntensity: 0.35,
            roughness: 0.5,
          })
        );
        mossCrest.position.y = -0.04;
        grp.add(mossCrest);

        for (const cxOff of [-0.95, 0, 0.95]) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), cloudPuffMat);
          puff.scale.set(1.2, 0.55, 1.1);
          puff.position.set(cxOff, -0.46, 0);
          grp.add(puff);
        }

        scene.add(grp);
        registerOccludableProp(occludables, grp, new THREE.Vector3(0, -0.15, 0), 1.85, 0.28);
        const col = registerBoxCollider(bx, mp.z, 1.55, 1.55, by - 0.52, by - 0.08, true);

        return {
          baseX: bx,
          baseY: by,
          z: mp.z,
          x: bx,
          y: by,
          prevX: bx,
          prevY: by,
          dx: mp.dx,
          dy: mp.dy,
          speed: mp.speed,
          phase: mp.phase,
          rx: 1.65,
          rz: 1.65,
          group: grp,
          collider: col,
        };
      });

      // GRAND END LANDMARK: Iconic White-Barked Sanctuary Spirit Tree at SANCTUARY_Z (-172)!
      const sanctX = pathCenterX(SANCTUARY_Z);
      const sanctY = groundHeightAt(sanctX, SANCTUARY_Z);
      const sanctuaryTree = buildSanctuaryTree3D();
      sanctuaryTree.group.position.set(sanctX, sanctY, SANCTUARY_Z);
      scene.add(sanctuaryTree.group);
      registerOccludableProp(occludables, sanctuaryTree.group, new THREE.Vector3(0, 4.5, 0), 3.6, 0.35);
      // Solid trunk collider on Sanctuary Tree so you cannot walk straight through the trunk!
      registerCylinderCollider(sanctX, SANCTUARY_Z, 1.38, sanctY, sanctY + 9.0);

      // Celebratory Dessert Glade Crystal Fawn Cake tucked gracefully beside Sanctuary Tree roots
      const sideCakeX = sanctX + 3.4;
      const sideCakeY = groundHeightAt(sideCakeX, SANCTUARY_Z + 1.8);
      const sanctCake = buildGeodeCakeLandmark(0.65, frostingTex, barkTex);
      sanctCake.position.set(sideCakeX, sideCakeY, SANCTUARY_Z + 1.8);
      scene.add(sanctCake);
      registerCylinderCollider(sideCakeX, SANCTUARY_Z + 1.8, 1.05, sideCakeY, sideCakeY + 1.9);

      // Bouncy Glow Mushrooms (10, matching Levels 1–4 spacing + solid stems!)
      interface BounceMush3D {
        x: number;
        y: number;
        z: number;
        mesh: THREE.Group;
        bounceAnim: number;
      }
      const bounceMushrooms: BounceMush3D[] = [];
      for (const [idx, bz] of [-16, -35, -52, -70, -85, -101, -116, -133, -149, -160].entries()) {
        const bx = pathCenterX(bz) + (idx % 2 === 0 ? -1.1 : 1.1);
        const by = groundHeightAt(bx, bz);
        const mg = new THREE.Group();
        mg.position.set(bx, by, bz);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.55, 10), mushStemMat);
        stem.position.y = 0.27;
        mg.add(stem);

        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.72, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          idx % 2 === 0 ? cyanCapMat : pinkCapMat
        );
        cap.position.y = 0.45;
        mg.add(cap);

        scene.add(mg);
        registerOccludableProp(occludables, mg, new THREE.Vector3(0, 0.45, 0), 0.9, 0.32);
        // Solid mushroom stem below the bouncy cap
        registerCylinderCollider(bx, bz, 0.32, by, by + 0.44);
        bounceMushrooms.push({ x: bx, y: by, z: bz, mesh: mg, bounceAnim: 0 });
      }

      // Golden Sky Wind Rings
      interface SkyRing3D {
        x: number;
        y: number;
        z: number;
        mesh: THREE.Mesh;
        cooldown: number;
      }
      const skyRings: SkyRing3D[] = [];
      for (const rs of [
        { z: -32, lift: 3.3 },
        { z: -76, lift: 3.4 },
        { z: -120, lift: 3.4 },
        { z: -158, lift: 3.1 },
      ]) {
        const rx = pathCenterX(rs.z);
        const ry = groundHeightAt(rx, rs.z) + rs.lift;
        const rMesh = new THREE.Mesh(
          new THREE.TorusGeometry(1.35, 0.08, 12, 32),
          new THREE.MeshStandardMaterial({
            color: 0xffe485,
            emissive: 0xffb833,
            emissiveIntensity: 0.9,
            roughness: 0.2,
          })
        );
        rMesh.position.set(rx, ry, rs.z);
        scene.add(rMesh);
        skyRings.push({ x: rx, y: ry, z: rs.z, mesh: rMesh, cooldown: 0 });
      }

      // Spirit Lantern Checkpoints (10, matching Levels 1–4 + solid posts!)
      interface Lantern3D {
        x: number;
        y: number;
        z: number;
        lit: boolean;
        orbMat: THREE.MeshStandardMaterial;
        group: THREE.Group;
      }
      const lanterns: Lantern3D[] = [];
      for (const [idx, lz] of [-15, -31, -48, -64, -81, -96, -113, -129, -145, -161].entries()) {
        const lx = pathCenterX(lz) + (idx % 2 === 0 ? 2.4 : -2.4);
        const ly = groundHeightAt(lx, lz);
        const lg = new THREE.Group();
        lg.position.set(lx, ly, lz);

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.85, 8), barkMat);
        post.position.y = 0.92;
        lg.add(post);

        const orbMat = new THREE.MeshStandardMaterial({
          color: 0x85998d,
          emissive: 0x223028,
          emissiveIntensity: 0.35,
          roughness: 0.2,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), orbMat);
        bulb.position.y = 1.95;
        lg.add(bulb);

        scene.add(lg);
        registerOccludableProp(occludables, lg, new THREE.Vector3(0, 1.1, 0), 0.55, 0.3);
        registerCylinderCollider(lx, lz, 0.24, ly, ly + 2.0);
        lanterns.push({ x: lx, y: ly, z: lz, lit: false, orbMat, group: lg });
      }

      // Collectibles (Orbs, Blossoms, Crystals, Star Seeds, Flying Flowers, High Jumps)
      type CollectKind = 'orb' | 'blossom' | 'crystal' | 'starseed' | 'flyingflower' | 'highjump';
      interface Collectible3D {
        idx: number;
        kind: CollectKind;
        x: number;
        baseY: number;
        z: number;
        collected: boolean;
        phase: number;
        mesh: THREE.Object3D;
      }
      const collectibles: Collectible3D[] = [];
      const addCollectible = (kind: CollectKind, x: number, y: number, z: number) => {
        const idx = collectibles.length;
        let mesh: THREE.Object3D;
        if (kind === 'orb') {
          mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.22, 1),
            new THREE.MeshStandardMaterial({
              color: 0x8cfce7,
              emissive: 0x3be8c6,
              emissiveIntensity: 0.95,
              roughness: 0.15,
            })
          );
        } else if (kind === 'blossom') {
          mesh = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.28, 0),
            new THREE.MeshStandardMaterial({
              color: 0xffd27a,
              emissive: 0xff9e3d,
              emissiveIntensity: 0.85,
              roughness: 0.22,
            })
          );
        } else if (kind === 'crystal') {
          mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.32, 0),
            new THREE.MeshPhysicalMaterial({
              color: 0xa6f2ff,
              emissive: 0x3ec6ff,
              emissiveIntensity: 0.9,
              roughness: 0.1,
              clearcoat: 1,
            })
          );
          mesh.scale.set(0.8, 1.4, 0.8);
        } else if (kind === 'starseed') {
          mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.34, 0),
            new THREE.MeshStandardMaterial({
              color: 0xe6b8ff,
              emissive: 0xb25cff,
              emissiveIntensity: 1.0,
              roughness: 0.15,
            })
          );
        } else if (kind === 'flyingflower') {
          mesh = new THREE.Mesh(
            new THREE.TorusKnotGeometry(0.2, 0.06, 24, 6, 2, 3),
            new THREE.MeshStandardMaterial({
              color: 0xff9ef0,
              emissive: 0xff4ad2,
              emissiveIntensity: 0.9,
              roughness: 0.2,
            })
          );
        } else {
          mesh = new THREE.Mesh(
            new THREE.ConeGeometry(0.22, 0.44, 6),
            new THREE.MeshStandardMaterial({
              color: 0x7dfae7,
              emissive: 0x26d6b5,
              emissiveIntensity: 0.85,
              roughness: 0.2,
            })
          );
        }
        mesh.position.set(x, y, z);
        scene.add(mesh);
        collectibles.push({
          idx,
          kind,
          x,
          baseY: y,
          z,
          collected: false,
          phase: idx * 0.55,
          mesh,
        });
      };

      // Trail & Platform Collectible Placement mirroring Levels 1–4 pacing!
      for (let i = 0; i < 28; i++) {
        const cz = -6 - i * 5.7;
        const cx = pathCenterX(cz) + Math.sin(i * 1.15) * 1.45;
        const cy = groundHeightAt(cx, cz) + 0.95 + (i % 3 === 1 ? 1.55 : 0);
        addCollectible('orb', cx, cy, cz);
      }
      [
        { z: -13, xOff: 1.5, lift: 3.35 },
        { z: -29, xOff: 0, lift: 2.85 },
        { z: -43, xOff: -2.9, lift: 2.9 },
        { z: -67, xOff: 1.6, lift: 4.15 },
        { z: -90, xOff: 2.95, lift: 3.0 },
        { z: -111, xOff: -1.5, lift: 4.3 },
        { z: -134, xOff: -2.9, lift: 3.0 },
        { z: -157, xOff: 0.6, lift: 4.05 },
      ].forEach((b) => {
        const bx = pathCenterX(b.z) + b.xOff;
        addCollectible('blossom', bx, groundHeightAt(bx, b.z) + b.lift, b.z);
      });
      [-22, -56, -86, -118, -140, -156].forEach((cz, idx) => {
        const cx = pathCenterX(cz) + (idx % 2 === 0 ? -1.4 : 1.4);
        addCollectible('crystal', cx, groundHeightAt(cx, cz) + 1.25, cz);
      });
      [
        { z: -24, xOff: 1.4, lift: 3.65 },
        { z: -79, xOff: 1.1, lift: 4.35 },
        { z: -130, xOff: 1.5, lift: 4.0 },
        { z: -163, xOff: 0, lift: 2.95 },
      ].forEach((s) => {
        const sx = pathCenterX(s.z) + s.xOff;
        addCollectible('starseed', sx, groundHeightAt(sx, s.z) + s.lift, s.z);
      });
      [-29, -73, -118, -151].forEach((fz) => {
        const fx = pathCenterX(fz);
        addCollectible('flyingflower', fx, groundHeightAt(fx, fz) + 1.15, fz);
      });
      [-11, -50, -98, -137].forEach((hz) => {
        const hx = pathCenterX(hz) + 0.85;
        addCollectible('highjump', hx, groundHeightAt(hx, hz) + 1.1, hz);
      });

      // Woodland Butterflies (14)
      interface Butterfly3D {
        homeX: number;
        homeY: number;
        homeZ: number;
        phase: number;
        mesh: THREE.Group;
      }
      const butterflies: Butterfly3D[] = [];
      const bflyColors = [0xffb8e8, 0x9efcf0, 0xffe485, 0xd8b4ff];
      for (let i = 0; i < 14; i++) {
        const bz = -8 - i * 11.4;
        const bx = pathCenterX(bz) + (i % 2 === 0 ? -2.2 : 2.2);
        const by = groundHeightAt(bx, bz) + 1.15;
        const bg = new THREE.Group();
        const wMat = new THREE.MeshBasicMaterial({
          color: bflyColors[i % bflyColors.length],
          side: THREE.DoubleSide,
        });
        for (const s of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.CircleGeometry(0.14, 8), wMat);
          wing.scale.set(1.2, 0.75, 1);
          wing.position.x = s * 0.1;
          wing.name = s < 0 ? 'bWingL' : 'bWingR';
          bg.add(wing);
        }
        bg.position.set(bx, by, bz);
        scene.add(bg);
        butterflies.push({ homeX: bx, homeY: by, homeZ: bz, phase: i * 0.9, mesh: bg });
      }

      // Pop-up Magical Creatures (6): Fairies, Spirit Foxes, Starlight Owls
      interface Creature3D {
        id: number;
        kind: MagicalCreatureKind;
        name: string;
        homeX: number;
        homeY: number;
        z: number;
        x: number;
        y: number;
        emerge: number;
        emergedOnce: boolean;
        blessed: boolean;
        blessTimer: number;
        phase: number;
        mesh: THREE.Group;
      }
      const creatureSpecs: { kind: MagicalCreatureKind; name: string; z: number; xOff: number }[] = [
        { kind: 'fairy', name: 'Grove Fairy', z: -20, xOff: 1.9 },
        { kind: 'fox', name: 'Spirit Fox', z: -49, xOff: -1.8 },
        { kind: 'owl', name: 'Starlight Owl', z: -78, xOff: 2.0 },
        { kind: 'fairy', name: 'Glade Sprite', z: -103, xOff: -1.8 },
        { kind: 'fox', name: 'Ember Fox', z: -131, xOff: 1.9 },
        { kind: 'owl', name: 'Dawn Owl', z: -155, xOff: -1.8 },
      ];
      const creatures: Creature3D[] = creatureSpecs.map((spec, idx) => {
        const id = idx + 1;
        const cx = pathCenterX(spec.z) + spec.xOff;
        const cy = groundHeightAt(cx, spec.z);
        const mesh = buildMagicalCreature3D(spec.kind);
        mesh.position.set(cx, cy - 0.8, spec.z);
        mesh.scale.setScalar(0.01);
        scene.add(mesh);
        return {
          id,
          kind: spec.kind,
          name: spec.name,
          homeX: cx,
          homeY: cy,
          z: spec.z,
          x: cx,
          y: cy,
          emerge: 0,
          emergedOnce: false,
          blessed: false,
          blessTimer: 0,
          phase: idx * 1.1,
          mesh,
        };
      });

      // Pop-up Forest Bad Guys (6): Shadow Gnomes & Bramble Imps
      interface Baddie3D {
        id: number;
        kind: ForestBaddieKind;
        homeX: number;
        homeY: number;
        z: number;
        x: number;
        y: number;
        patrolRange: number;
        speed: number;
        emerge: number;
        emergedOnce: boolean;
        stunTimer: number;
        pacifiedOnce: boolean;
        phase: number;
        mesh: THREE.Group;
      }
      const baddieSpecs: { kind: ForestBaddieKind; z: number }[] = [
        { kind: 'gnome', z: -36 },
        { kind: 'bramble_imp', z: -64 },
        { kind: 'gnome', z: -96 },
        { kind: 'bramble_imp', z: -115 },
        { kind: 'gnome', z: -144 },
        { kind: 'bramble_imp', z: -164 },
      ];
      const baddies: Baddie3D[] = baddieSpecs.map((spec, idx) => {
        const id = idx + 1;
        const bx = pathCenterX(spec.z);
        const by = groundHeightAt(bx, spec.z);
        const mesh = buildForestBaddie3D(spec.kind);
        mesh.position.set(bx, by - 0.8, spec.z);
        mesh.scale.setScalar(0.01);
        scene.add(mesh);
        return {
          id,
          kind: spec.kind,
          homeX: bx,
          homeY: by,
          z: spec.z,
          x: bx,
          y: by,
          patrolRange: 2.1,
          speed: 1.45 + (idx % 2) * 0.3,
          emerge: 0,
          emergedOnce: false,
          stunTimer: 0,
          pacifiedOnce: false,
          phase: idx * 1.4,
          mesh,
        };
      });

      // Sick Woodland Animals (8) — matching Levels 1–4!
      interface Animal3D {
        id: number;
        kind: SickAnimalKind;
        name: string;
        x: number;
        y: number;
        z: number;
        helped: boolean;
        mesh: THREE.Group;
      }
      const animalSpecs: { kind: SickAnimalKind; name: string; z: number; xOff: number }[] = [
        { kind: 'fawn', name: 'Fawn', z: -12, xOff: -1.6 },
        { kind: 'hedgehog', name: 'Hedgehog', z: -38, xOff: 1.8 },
        { kind: 'bunny', name: 'Bunny', z: -62, xOff: -1.5 },
        { kind: 'bird', name: 'Songbird', z: -83, xOff: -1.6 },
        { kind: 'otter', name: 'Otter', z: -100, xOff: 1.7 },
        { kind: 'bunny', name: 'Snow Hare', z: -121, xOff: -1.5 },
        { kind: 'hedgehog', name: 'Hedgehog', z: -142, xOff: 1.6 },
        { kind: 'fawn', name: 'Crystal Fawn', z: -159, xOff: -1.5 },
      ];
      const sickAnimals: Animal3D[] = animalSpecs.map((spec, id) => {
        const ax = pathCenterX(spec.z) + spec.xOff;
        const ay = groundHeightAt(ax, spec.z);
        const mesh = buildSickAnimal3D(spec.kind);
        mesh.position.set(ax, ay, spec.z);
        mesh.rotation.y = spec.xOff > 0 ? -0.8 : 0.8;
        mesh.userData.animalId = id;
        scene.add(mesh);
        return { id, kind: spec.kind, name: spec.name, x: ax, y: ay, z: spec.z, helped: false, mesh };
      });

      // Woodland Litter / Trash Items (14) — clickable & auto-pickup!
      interface Trash3D {
        id: number;
        x: number;
        y: number;
        z: number;
        collected: boolean;
        mesh: THREE.Group;
      }
      const trashKinds: TrashKind[] = ['bottle', 'can', 'wrapper', 'cup'];
      const trashItems: Trash3D[] = Array.from({ length: 14 }, (_, id) => {
        const kind = trashKinds[id % trashKinds.length];
        const tz = -10 - id * 11.4;
        const tx = pathCenterX(tz) + (id % 2 === 0 ? 1.85 : -1.85);
        const ty = groundHeightAt(tx, tz);
        const mesh = buildTrash3D(kind);
        mesh.position.set(tx, ty, tz);
        mesh.rotation.y = id * 0.9;
        mesh.userData.trashId = id;
        scene.add(mesh);
        return { id, x: tx, y: ty, z: tz, collected: false, mesh };
      });

      // Patrolling Thorn Wisps (7)
      interface Wisp3D {
        homeX: number;
        z: number;
        x: number;
        y: number;
        range: number;
        speed: number;
        phase: number;
        stunTimer: number;
        mesh: THREE.Group;
      }
      const wisps: Wisp3D[] = [];
      const wispCoreMat = new THREE.MeshStandardMaterial({
        color: 0x3b1347,
        emissive: 0xd93870,
        emissiveIntensity: 0.95,
        roughness: 0.3,
      });
      const wispSpikeMat = new THREE.MeshStandardMaterial({
        color: 0x1e0b26,
        emissive: 0x8f2454,
        emissiveIntensity: 0.5,
      });
      for (const [idx, wz] of [-26, -54, -76, -102, -120, -141, -160].entries()) {
        const homeX = pathCenterX(wz);
        const wy = groundHeightAt(homeX, wz) + 0.78;
        const wg = new THREE.Group();
        wg.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), wispCoreMat.clone()));
        for (let s = 0; s < 4; s++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 5), wispSpikeMat);
          const ang = (s * Math.PI) / 2;
          spike.position.set(Math.cos(ang) * 0.45, 0, Math.sin(ang) * 0.45);
          spike.rotation.z = -Math.cos(ang) * 1.4;
          spike.rotation.x = Math.sin(ang) * 1.4;
          wg.add(spike);
        }
        wg.position.set(homeX, wy, wz);
        scene.add(wg);
        wisps.push({
          homeX,
          z: wz,
          x: homeX,
          y: wy,
          range: 2.2,
          speed: 1.35 + (idx % 3) * 0.3,
          phase: idx * 1.2,
          stunTimer: 0,
          mesh: wg,
        });
      }

      // Soft Sprite-Mapped Ambient Fireflies
      const fireflyCount = 65;
      const fireflyPos = new Float32Array(fireflyCount * 3);
      for (let i = 0; i < fireflyCount; i++) {
        const fz = -Math.random() * TRAIL_LENGTH;
        const fx = pathCenterX(fz) + (Math.random() - 0.5) * 14;
        fireflyPos[i * 3] = fx;
        fireflyPos[i * 3 + 1] = groundHeightAt(fx, fz) + 0.9 + Math.random() * 4.2;
        fireflyPos[i * 3 + 2] = fz;
      }
      const fireflyGeo = new THREE.BufferGeometry();
      fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
      const fireflyPoints = new THREE.Points(
        fireflyGeo,
        new THREE.PointsMaterial({
          color: 0xffe896,
          map: softGlowTex,
          size: 0.28,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          alphaTest: 0.01,
        })
      );
      scene.add(fireflyPoints);

      // Gentle Seasonal Weather Particle Cloud
      const weatherCount = 85;
      const weatherPos = new Float32Array(weatherCount * 3);
      for (let i = 0; i < weatherCount; i++) {
        weatherPos[i * 3] = (Math.random() - 0.5) * 24;
        weatherPos[i * 3 + 1] = Math.random() * 13;
        weatherPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
      }
      const weatherGeo = new THREE.BufferGeometry();
      weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPos, 3));
      const weatherMat = new THREE.PointsMaterial({
        color: 0xdff8ff,
        map: softGlowTex,
        size: 0.24,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        alphaTest: 0.01,
      });
      const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
      scene.add(weatherPoints);

      // Pooled 3D Glitter & Sparkle Burst System (zero allocations in tick!)
      const BURST_POOL = 96;
      const burstPos = new Float32Array(BURST_POOL * 3);
      const burstCol = new Float32Array(BURST_POOL * 3);
      const burstVel = new Float32Array(BURST_POOL * 3);
      const burstLife = new Float32Array(BURST_POOL);
      const burstMaxLife = new Float32Array(BURST_POOL);
      for (let i = 0; i < BURST_POOL; i++) {
        burstPos[i * 3 + 1] = -999;
      }
      const burstGeo = new THREE.BufferGeometry();
      burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
      burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));
      const burstPoints = new THREE.Points(
        burstGeo,
        new THREE.PointsMaterial({
          size: 0.36,
          map: softGlowTex,
          vertexColors: true,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          alphaTest: 0.01,
        })
      );
      scene.add(burstPoints);

      let burstCursor = 0;
      const _tmpBurstColor = new THREE.Color();
      const spawnBurst3D = (
        x: number,
        y: number,
        z: number,
        hex: number,
        count = 14,
        spread = 3.2
      ) => {
        _tmpBurstColor.setHex(hex);
        for (let n = 0; n < count; n++) {
          const i = burstCursor;
          burstCursor = (burstCursor + 1) % BURST_POOL;
          burstPos[i * 3] = x + (Math.random() - 0.5) * 0.4;
          burstPos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.4;
          burstPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
          burstVel[i * 3] = (Math.random() - 0.5) * spread * 2;
          burstVel[i * 3 + 1] = 1.4 + Math.random() * spread * 1.4;
          burstVel[i * 3 + 2] = (Math.random() - 0.5) * spread * 2;
          burstCol[i * 3] = _tmpBurstColor.r;
          burstCol[i * 3 + 1] = _tmpBurstColor.g;
          burstCol[i * 3 + 2] = _tmpBurstColor.b;
          burstLife[i] = 0.65 + Math.random() * 0.45;
          burstMaxLife[i] = burstLife[i];
        }
      };

      // Spirit Player Rig
      const spiritRig = createSpiritCharacterRig(shopRef.current.equipped, !isSoftwareGl);
      const spiritRoot = spiritRig.root;
      spiritRoot.rotation.y = Math.PI;
      scene.add(spiritRoot);

      // Contact shadow disc under Spirit
      const contactShadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.46, 20),
        new THREE.MeshBasicMaterial({ color: 0x091a16, transparent: true, opacity: 0.36, depthWrite: false })
      );
      contactShadow.rotation.x = -Math.PI / 2;
      scene.add(contactShadow);

      // Pulse Shockwave Ring
      const pulseRing = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.08, 10, 36),
        new THREE.MeshBasicMaterial({ color: 0x7cfce7, transparent: true, opacity: 0, depthWrite: false })
      );
      pulseRing.rotation.x = Math.PI / 2;
      pulseRing.visible = false;
      scene.add(pulseRing);

      // Player Gameplay State
      const hasHeart = () => shopRef.current.equipped.charm === 'sanctuary_heart';
      const state = {
        x: pathCenterX(0),
        y: groundHeightAt(pathCenterX(0), 0),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        facingYaw: Math.PI,
        onGround: true,
        coyoteTime: 0.12,
        jumpsLeft: 2,
        gliding: false,
        pulseCooldown: 0,
        pulseTimer: 0,
        crystalBoostTimer: 0,
        extraAirJumpTimer: 0,
        highJumpCharges: 0,
        flyingFlowers: 0,
        flyingTimer: 0,
        invulnTimer: 0,
        wardShieldTimer: 0,
        glitterBurstTimer: 0,
        phoenixRegenTimer: 0,
        shieldCooldown: 0,
        petals: hasHeart() ? 4 : 3,
        maxPetals: hasHeart() ? 4 : 3,
        checkpointX: pathCenterX(0),
        checkpointY: groundHeightAt(pathCenterX(0), 0),
        checkpointZ: 0,
        elapsedSeconds: 0,
        orbsCollected: 0,
        blossomsCollected: 0,
        crystalsCollected: 0,
        starseedsCollected: 0,
        sanctuaryAwakened: false,
        movePhase: 0,
      };

      const popups: { x: number; y: number; z: number; text: string; color: string; life: number }[] = [];
      const addPopup = (x: number, y: number, z: number, text: string, color: string) => {
        popups.push({ x, y, z, text, color, life: 1.6 });
      };

      const orbsTotal = collectibles.filter((c) => c.kind === 'orb').length;
      const blossomsTotal = collectibles.filter((c) => c.kind === 'blossom').length;
      const crystalsTotal = collectibles.filter((c) => c.kind === 'crystal').length;
      const starseedsTotal = collectibles.filter((c) => c.kind === 'starseed').length;

      let currentSeasonLabel = 'Warm Sunbeams';
      let currentBiomeName = BIOME_SPECS_3D[0].name;
      let currentWeatherMode: WeatherMode3D = 'SUNNY';
      const _projVec = new THREE.Vector3();

      const emitSnapshot = () => {
        const animalsHelped = sickAnimals.filter((a) => a.helped).length;
        const trashCollected = trashItems.filter((t) => t.collected).length;
        const lanternsLit = lanterns.filter((l) => l.lit).length;
        const progressPct = clamp(Math.round((Math.max(0, -state.z) / TRAIL_LENGTH) * 100), 0, 100);

        onHudRef.current({
          phase: phaseRef.current,
          levelId: 5,
          levelName: 'Sunbeam Dessert Glade',
          orbsCollected: state.orbsCollected,
          orbsTotal,
          blossomsCollected: state.blossomsCollected,
          blossomsTotal,
          crystalsCollected: state.crystalsCollected,
          crystalsTotal,
          starseedsCollected: state.starseedsCollected,
          starseedsTotal,
          lanternsLit,
          lanternsTotal: lanterns.length,
          animalsHelped,
          animalsTotal: sickAnimals.length,
          trashCollected,
          trashTotal: trashItems.length,
          wardShieldLeft: Math.max(0, Math.round(state.wardShieldTimer * 10) / 10),
          petals: state.petals,
          maxPetals: state.maxPetals,
          biomeName: currentBiomeName,
          weatherLabel: currentSeasonLabel,
          elapsedSeconds: Math.floor(state.elapsedSeconds),
          progressPct,
          crystalBoostActive: state.crystalBoostTimer > 0,
          tripleJumpActive: state.extraAirJumpTimer > 0,
          highJumpCharges: state.highJumpCharges,
          flyingFlowers: state.flyingFlowers,
          flyingTimeLeft: Math.max(0, Math.round(state.flyingTimer * 10) / 10),
          underwaterActive: false,
          dewdrops: shopRef.current.dewdrops,
          equipped: { ...shopRef.current.equipped },
          savedGame: getSavedGameSummary(),
        });
      };

      const awardDew = (amt: number) => {
        onEarnDewRef.current(amt);
      };

      const helpAnimal = (animal: Animal3D) => {
        if (animal.helped) return;
        audioEngine.unlock();
        animal.helped = true;
        state.wardShieldTimer = Math.max(state.wardShieldTimer, 5.0);
        state.glitterBurstTimer = Math.max(state.glitterBurstTimer, 2.0);
        const ring = animal.mesh.getObjectByName('animalRing');
        if (ring) ring.visible = false;
        let healedPetal = false;
        if (state.petals < state.maxPetals) {
          state.petals++;
          healedPetal = true;
        }
        audioEngine.playAnimalHealed();
        awardDew(35);
        spawnBurst3D(animal.x, animal.y + 0.6, animal.z, 0xffe885, 22, 3.6);
        spawnBurst3D(state.x, state.y + 0.8, state.z, 0xff9ee8, 16, 3.0);
        addPopup(
          animal.x,
          animal.y + 1.25,
          animal.z,
          healedPetal ? '+1 Petal · +35 Dew · 5s Safe!' : `${animal.name} Helped! +35 Dew · 5s Safe`,
          '#ffe896'
        );
        emitSnapshot();
      };

      const collectTrash = (t: Trash3D) => {
        if (t.collected) return;
        audioEngine.unlock();
        t.collected = true;
        t.mesh.visible = false;
        audioEngine.playTrashPickup();
        awardDew(15);
        spawnBurst3D(t.x, t.y + 0.4, t.z, 0x8cf8e8, 14, 2.6);
        addPopup(t.x, t.y + 0.95, t.z, '+15 Dew · Clean Forest!', '#9effef');
        emitSnapshot();
      };

      const blessCreature = (c: Creature3D) => {
        if (c.blessed) return;
        c.blessed = true;
        c.blessTimer = 2.2;
        const br = c.mesh.getObjectByName('blessRing');
        if (br) br.visible = false;
        awardDew(10);
        audioEngine.playCreatureBless();
        spawnBurst3D(c.x, c.y + 0.6, c.z, 0xffe485, 16, 2.8);
        addPopup(c.x, c.y + 1.1, c.z, `${c.name} Blessing! +10 Dew`, '#ffe494');
        emitSnapshot();
      };

      const awakenLantern = (l: Lantern3D) => {
        if (l.lit) return;
        l.lit = true;
        l.orbMat.color.setHex(0xfff3a8);
        l.orbMat.emissive.setHex(0xffc64d);
        l.orbMat.emissiveIntensity = 1.6;
        state.checkpointX = l.x;
        state.checkpointY = l.y;
        state.checkpointZ = l.z;
        state.petals = state.maxPetals;
        audioEngine.playLantern();
        awardDew(25);
        spawnBurst3D(l.x, l.y + 1.9, l.z, 0xffd884, 20, 3.2);
        addPopup(l.x, l.y + 2.2, l.z, 'Lantern Awakened! +25 Dew', '#ffe494');
        emitSnapshot();
      };

      const triggerJump = () => {
        if (phaseRef.current !== 'PLAYING') return;
        audioEngine.unlock();
        const maxAirJumps =
          shopRef.current.equipped.power === 'super_sky_leap' || state.extraAirJumpTimer > 0 ? 3 : 2;
        const jumpPowerMult =
          (shopRef.current.equipped.power === 'super_sky_leap' ? 1.12 : 1) *
          (shopRef.current.equipped.power === 'super_fairy_sparkle' ? 1.08 : 1);

        if (state.flyingTimer > 0) {
          state.vy = 6.2;
          return;
        }

        if (state.onGround || state.coyoteTime > 0) {
          const useHigh = state.highJumpCharges > 0;
          if (useHigh) {
            state.highJumpCharges--;
            audioEngine.playHighJump();
            spawnBurst3D(state.x, state.y + 0.3, state.z, 0xffe28a, 12, 2.5);
          } else {
            audioEngine.playJump(false);
          }
          state.vy = (useHigh ? 10.8 : 8.5) * jumpPowerMult;
          state.onGround = false;
          state.coyoteTime = 0;
          state.jumpsLeft = maxAirJumps - 1;
          emitSnapshot();
        } else if (state.jumpsLeft > 0) {
          const useHigh = state.highJumpCharges > 0;
          if (useHigh) {
            state.highJumpCharges--;
            audioEngine.playHighJump();
          } else {
            audioEngine.playJump(true);
          }
          state.vy = (useHigh ? 9.9 : 7.9) * jumpPowerMult;
          state.jumpsLeft--;
          emitSnapshot();
        }
      };

      const releaseJump = () => {
        inputRef.current.jumpHeld = false;
        state.gliding = false;
      };

      const triggerPulse = () => {
        if (phaseRef.current !== 'PLAYING' || state.pulseCooldown > 0) return;
        audioEngine.unlock();
        audioEngine.playPulse();
        const isNova = shopRef.current.equipped.power === 'super_nova_pulse';
        const isBoosted = state.crystalBoostTimer > 0;
        const radius = (isBoosted ? 9.0 : 6.4) + (isNova ? 3.5 : 0);
        state.pulseCooldown = isNova ? 0.55 : hasHeart() ? 0.85 : 1.1;
        state.pulseTimer = 0.55;

        pulseRing.visible = true;
        pulseRing.position.set(state.x, state.y + 0.65, state.z);
        pulseRing.scale.setScalar(0.5);
        (pulseRing.material as THREE.MeshBasicMaterial).color.setHex(isNova ? 0xffd86b : 0x7cfce7);
        (pulseRing.material as THREE.MeshBasicMaterial).opacity = 0.9;
        spawnBurst3D(state.x, state.y + 0.7, state.z, isNova ? 0xffe399 : 0x85ffea, isNova ? 24 : 14, 4.2);

        for (const a of stoneArches) {
          if (Math.hypot(a.x - state.x, a.z - state.z) <= radius + 2) {
            a.glow = 1.0;
          }
        }
        for (const c of creatures) {
          if (Math.hypot(c.homeX - state.x, c.z - state.z) <= radius) {
            c.emerge = Math.max(c.emerge, 0.8);
            blessCreature(c);
          }
        }
        for (const w of wisps) {
          if (Math.hypot(w.x - state.x, w.z - state.z) <= radius) {
            w.stunTimer = isNova ? 8.0 : isBoosted ? 6.0 : 4.5;
            spawnBurst3D(w.x, w.y, w.z, isNova ? 0xffe08a : 0x9ef7ff, 10, 2.2);
          }
        }
        for (const b of baddies) {
          if (Math.hypot(b.x - state.x, b.z - state.z) <= radius) {
            b.emerge = Math.max(b.emerge, 0.8);
            b.stunTimer = isNova ? 8.5 : 5.5;
            if (!b.pacifiedOnce) {
              b.pacifiedOnce = true;
              awardDew(15);
              addPopup(b.x, b.y + 1.1, b.z, '+15 Dew · Imp Pacified!', '#ffe194');
            }
            spawnBurst3D(b.x, b.y + 0.5, b.z, 0x8cf8e8, 12, 2.4);
          }
        }
        if (isNova) {
          for (const c of collectibles) {
            if (c.collected) continue;
            const dx = state.x - c.x;
            const dy = state.y + 0.7 - c.baseY;
            const dz = state.z - c.z;
            const d = Math.hypot(dx, dy, dz);
            if (d < radius && d > 0.2) {
              const step = Math.min(d - 0.3, 4.5);
              c.x += (dx / d) * step;
              c.baseY += (dy / d) * step;
              c.z += (dz / d) * step;
              c.mesh.position.set(c.x, c.baseY, c.z);
            }
          }
        }
        for (const l of lanterns) {
          if (!l.lit && Math.hypot(l.x - state.x, l.z - state.z) <= radius) {
            awakenLantern(l);
          }
        }
        emitSnapshot();
      };

      const activateFlyingFlower = (): boolean => {
        if (phaseRef.current !== 'PLAYING' || state.flyingFlowers <= 0) return false;
        audioEngine.unlock();
        audioEngine.playFlyActivate();
        state.flyingFlowers--;
        const baseFly = shopRef.current.equipped.power === 'super_star_magnet' ? 7.5 : 5.0;
        const wandBonus = shopRef.current.equipped.charm === 'fairy_sparkle_wand' ? 2.5 : 0;
        state.flyingTimer = baseFly + wandBonus;
        state.vy = Math.max(state.vy, 5.5);
        spawnBurst3D(state.x, state.y + 0.7, state.z, 0xffb8ec, 18, 3.2);
        addPopup(state.x, state.y + 1.8, state.z, 'Winged Flight!', '#ff9ef0');
        emitSnapshot();
        return true;
      };

      const helpNearbyAnimal = (): boolean => {
        if (phaseRef.current !== 'PLAYING') return false;
        let best: Animal3D | null = null;
        let bestD = Infinity;
        for (const a of sickAnimals) {
          if (a.helped) continue;
          const d = Math.hypot(a.x - state.x, a.z - state.z);
          if (d < 6.0 && d < bestD) {
            bestD = d;
            best = a;
          }
        }
        if (best) {
          helpAnimal(best);
          return true;
        }
        for (const t of trashItems) {
          if (t.collected) continue;
          if (Math.hypot(t.x - state.x, t.z - state.z) < 5.0) {
            collectTrash(t);
            return true;
          }
        }
        addPopup(state.x, state.y + 1.4, state.z, 'Walk near an animal & press H', '#ffd2e6');
        return false;
      };

      const saveGame = (): boolean => {
        if (phaseRef.current !== 'PLAYING' && phaseRef.current !== 'PAUSED') return false;
        audioEngine.unlock();
        const ok = saveGameState({
          version: 1,
          savedAt: Date.now(),
          levelId: 5,
          playerX: state.z,
          playerY: state.x,
          checkpointX: state.checkpointZ,
          checkpointY: state.checkpointX,
          petals: state.petals,
          highJumpCharges: state.highJumpCharges,
          flyingFlowers: state.flyingFlowers,
          elapsedSeconds: state.elapsedSeconds,
          orbsCollected: state.orbsCollected,
          blossomsCollected: state.blossomsCollected,
          crystalsCollected: state.crystalsCollected,
          starseedsCollected: state.starseedsCollected,
          collectedIndices: collectibles.filter((c) => c.collected).map((c) => c.idx),
          litLanternIndices: lanterns.map((l, idx) => (l.lit ? idx : -1)).filter((i) => i >= 0),
          blessedCreatureIds: creatures.filter((c) => c.blessed).map((c) => c.id),
          pacifiedBaddieIds: baddies.filter((b) => b.pacifiedOnce).map((b) => b.id),
          helpedAnimalIds: sickAnimals.filter((a) => a.helped).map((a) => a.id),
          collectedTrashIds: trashItems.filter((t) => t.collected).map((t) => t.id),
        });
        saveShopProgress(shopRef.current);
        if (ok) {
          audioEngine.playChime(2);
          spawnBurst3D(state.x, state.y + 0.7, state.z, 0x8cf8e8, 14, 2.4);
          emitSnapshot();
        }
        return ok;
      };

      const resetRunState = () => {
        state.x = pathCenterX(0);
        state.z = 0;
        state.y = groundHeightAt(state.x, 0);
        state.vx = 0;
        state.vy = 0;
        state.vz = 0;
        state.onGround = true;
        state.checkpointX = state.x;
        state.checkpointY = state.y;
        state.checkpointZ = 0;
        state.maxPetals = hasHeart() ? 4 : 3;
        state.petals = state.maxPetals;
        state.highJumpCharges = 0;
        state.flyingFlowers = 0;
        state.flyingTimer = 0;
        state.crystalBoostTimer = 0;
        state.extraAirJumpTimer = 0;
        state.wardShieldTimer = 0;
        state.glitterBurstTimer = 0;
        state.phoenixRegenTimer = 0;
        state.shieldCooldown = 0;
        state.invulnTimer = 0;
        state.elapsedSeconds = 0;
        state.orbsCollected = 0;
        state.blossomsCollected = 0;
        state.crystalsCollected = 0;
        state.starseedsCollected = 0;
        state.sanctuaryAwakened = false;

        sanctuaryTree.runeMat.color.setHex(0x82f5e1);
        sanctuaryTree.runeMat.emissive.setHex(0x45ebd2);
        sanctuaryTree.runeMat.emissiveIntensity = 1.1;
        sanctuaryTree.cyanFoliageMat.emissiveIntensity = 0.62;
        sanctuaryTree.goldFoliageMat.emissiveIntensity = 0.55;
        sanctuaryTree.ringMat.color.setHex(0x7cfce7);
        sanctuaryTree.pointLight.color.setHex(0x8fffe6);
        sanctuaryTree.pointLight.intensity = 3.6;

        for (const c of collectibles) {
          c.collected = false;
          c.mesh.visible = true;
        }
        for (const l of lanterns) {
          l.lit = false;
          l.orbMat.color.setHex(0x85998d);
          l.orbMat.emissive.setHex(0x223028);
          l.orbMat.emissiveIntensity = 0.35;
        }
        for (const a of sickAnimals) {
          a.helped = false;
          const r = a.mesh.getObjectByName('animalRing');
          if (r) r.visible = true;
        }
        for (const t of trashItems) {
          t.collected = false;
          t.mesh.visible = true;
        }
        for (const cr of creatures) {
          cr.blessed = false;
          cr.emergedOnce = false;
          cr.emerge = 0;
          const br = cr.mesh.getObjectByName('blessRing');
          if (br) br.visible = true;
        }
        for (const bd of baddies) {
          bd.pacifiedOnce = false;
          bd.emergedOnce = false;
          bd.stunTimer = 0;
          bd.emerge = 0;
        }
        emitSnapshot();
      };

      const loadFromSaved = (): boolean => {
        const saved = loadGameState();
        if (!saved || saved.levelId !== 5) return false;
        resetRunState();

        const cSet = new Set(saved.collectedIndices);
        collectibles.forEach((c) => {
          if (cSet.has(c.idx)) {
            c.collected = true;
            c.mesh.visible = false;
          }
        });
        const lSet = new Set(saved.litLanternIndices);
        lanterns.forEach((l, idx) => {
          if (lSet.has(idx)) {
            l.lit = true;
            l.orbMat.color.setHex(0xfff3a8);
            l.orbMat.emissive.setHex(0xffc64d);
            l.orbMat.emissiveIntensity = 1.6;
          }
        });
        const bSet = new Set(saved.blessedCreatureIds);
        creatures.forEach((cr) => {
          if (bSet.has(cr.id)) {
            cr.blessed = true;
            const br = cr.mesh.getObjectByName('blessRing');
            if (br) br.visible = false;
          }
        });
        const pSet = new Set(saved.pacifiedBaddieIds);
        baddies.forEach((bd) => {
          if (pSet.has(bd.id)) bd.pacifiedOnce = true;
        });
        const aSet = new Set(saved.helpedAnimalIds ?? []);
        sickAnimals.forEach((a) => {
          if (aSet.has(a.id)) {
            a.helped = true;
            const r = a.mesh.getObjectByName('animalRing');
            if (r) r.visible = false;
          }
        });
        const tSet = new Set(saved.collectedTrashIds ?? []);
        trashItems.forEach((t) => {
          if (tSet.has(t.id)) {
            t.collected = true;
            t.mesh.visible = false;
          }
        });

        state.z = clamp(saved.playerX, -TRAIL_LENGTH + 2, 0.5);
        state.x = saved.playerY;
        state.y = groundHeightAt(state.x, state.z);
        state.checkpointZ = clamp(saved.checkpointX, -TRAIL_LENGTH + 2, 0.5);
        state.checkpointX = saved.checkpointY;
        state.checkpointY = groundHeightAt(state.checkpointX, state.checkpointZ);
        state.petals = clamp(saved.petals, 1, state.maxPetals);
        state.highJumpCharges = saved.highJumpCharges;
        state.flyingFlowers = saved.flyingFlowers;
        state.elapsedSeconds = saved.elapsedSeconds;
        state.orbsCollected = saved.orbsCollected;
        state.blossomsCollected = saved.blossomsCollected;
        state.crystalsCollected = saved.crystalsCollected;
        state.starseedsCollected = saved.starseedsCollected;
        emitSnapshot();
        return true;
      };

      const respawnAtLantern = () => {
        audioEngine.unlock();
        state.x = state.checkpointX;
        state.z = state.checkpointZ;
        state.y = state.checkpointY + 0.2;
        state.vx = 0;
        state.vy = 0;
        state.vz = 0;
        state.petals = state.maxPetals;
        state.invulnTimer = 1.8;
        onPhaseRef.current('PLAYING');
        emitSnapshot();
      };

      actionsRef.current = {
        triggerJump,
        releaseJump,
        triggerPulse,
        activateFlyingFlower,
        helpNearbyAnimal,
        saveGame,
        respawnAtLantern,
        restartLevel: resetRunState,
        loadFromSaved,
        applyShopLoadout: () => {
          spiritRig.applyLoadout(shopRef.current.equipped);
          const targetMax = hasHeart() ? 4 : 3;
          const prevMax = state.maxPetals;
          state.maxPetals = targetMax;
          if (targetMax > prevMax) {
            state.petals = Math.min(targetMax, state.petals + (targetMax - prevMax));
          } else {
            state.petals = Math.min(targetMax, state.petals);
          }
          emitSnapshot();
        },
        clickAnimalById: (id: number) => {
          const found = sickAnimals.find((a) => a.id === id);
          if (found && !found.helped && Math.hypot(found.x - state.x, found.z - state.z) < 12) {
            helpAnimal(found);
          }
        },
      };

      // Raycaster tap/click on Sick Animals & Trash directly in 3D canvas
      const clickRaycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const handleCanvasClick = (e: PointerEvent) => {
        audioEngine.unlock();
        if (phaseRef.current !== 'PLAYING') return;
        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        clickRaycaster.setFromCamera(pointerNdc, camera);

        const animalHits = clickRaycaster.intersectObjects(
          sickAnimals.filter((a) => !a.helped).map((a) => a.mesh),
          true
        );
        if (animalHits.length > 0) {
          let obj: THREE.Object3D | null = animalHits[0].object;
          while (obj && obj.userData.animalId === undefined) obj = obj.parent;
          if (obj && typeof obj.userData.animalId === 'number') {
            const target = sickAnimals[obj.userData.animalId];
            if (target && Math.hypot(target.x - state.x, target.z - state.z) < 12) {
              helpAnimal(target);
              return;
            }
          }
        }

        const trashHits = clickRaycaster.intersectObjects(
          trashItems.filter((t) => !t.collected).map((t) => t.mesh),
          true
        );
        if (trashHits.length > 0) {
          let obj: THREE.Object3D | null = trashHits[0].object;
          while (obj && obj.userData.trashId === undefined) obj = obj.parent;
          if (obj && typeof obj.userData.trashId === 'number') {
            const target = trashItems[obj.userData.trashId];
            if (target && Math.hypot(target.x - state.x, target.z - state.z) < 10) {
              collectTrash(target);
            }
          }
        }
      };
      canvas.addEventListener('pointerdown', handleCanvasClick);

      scene.updateMatrixWorld(true);
      if (!isSoftwareGl) {
        try {
          renderer.compile(scene, camera);
        } catch {
          // Non-fatal pre-warm failure; shaders will compile on draw
        }
      }
      audioEngine.setLevel(5);
      emitSnapshot();

      // Reusable math temporaries for zero-GC per-frame updates
      const _segStart = new THREE.Vector3();
      const _segEnd = new THREE.Vector3();
      const _segDir = new THREE.Vector3();
      const _propCenter = new THREE.Vector3();
      const _toProp = new THREE.Vector3();
      const _closestPt = new THREE.Vector3();
      const _targetSky = new THREE.Color();
      const _targetFog = new THREE.Color();
      const _targetHemi = new THREE.Color();
      const _targetSun = new THREE.Color();
      const _seasonSkyTint = new THREE.Color();
      const _seasonFogTint = new THREE.Color();
      const _backdropTint = new THREE.Color();
      const _occRay = new THREE.Raycaster();
      const _occTargets = occludables.flatMap((o) => o.meshes);
      const _hitProps = new Set<OccludableProp>();
      const meshToProp = new Map<THREE.Object3D, OccludableProp>();
      for (const occ of occludables) {
        for (const m of occ.meshes) meshToProp.set(m, occ);
      }

      const smoothedWeights: WeatherWeights = {
        leaves: 0.25,
        rain: 0,
        flurry: 0,
        snow: 0,
        underwater: 0,
        sunny: 1,
      };

      const PLAYER_RADIUS = 0.42;
      const PLAYER_HEIGHT = 1.28;

      const resolveSolidCollisions = (prevY: number) => {
        for (let iter = 0; iter < 2; iter++) {
          for (let i = 0; i < colliders.length; i++) {
            const col = colliders[i];
            if (state.y + PLAYER_HEIGHT <= col.yMin || state.y >= col.yMax) {
              continue;
            }
            if (col.kind === 'cylinder') {
              const dx = state.x - col.x;
              const dz = state.z - col.z;
              const minD = col.radius + PLAYER_RADIUS;
              const dSq = dx * dx + dz * dz;
              if (dSq < minD * minD) {
                const d = Math.sqrt(dSq);
                const nx = d > 0.0001 ? dx / d : 0;
                const nz = d > 0.0001 ? dz / d : 1;
                const push = minD - d;
                state.x += nx * push;
                state.z += nz * push;
                const vn = state.vx * nx + state.vz * nz;
                if (vn < 0) {
                  state.vx -= vn * nx;
                  state.vz -= vn * nz;
                }
              }
            } else {
              // Box collider for solid platform slabs & moving slabs:
              // First handle underside head-bonk when jumping upward into a slab
              const halfX = col.rx + PLAYER_RADIUS;
              const halfZ = col.rz + PLAYER_RADIUS;
              const dx = state.x - col.x;
              const dz = state.z - col.z;
              if (Math.abs(dx) < halfX && Math.abs(dz) < halfZ) {
                if (state.vy > 0 && prevY + PLAYER_HEIGHT <= col.yMin + 0.12) {
                  state.y = col.yMin - PLAYER_HEIGHT;
                  state.vy = 0;
                } else {
                  const penX = halfX - Math.abs(dx);
                  const penZ = halfZ - Math.abs(dz);
                  if (penX < penZ) {
                    const sx = dx >= 0 ? 1 : -1;
                    state.x += sx * penX;
                    if (state.vx * sx < 0) state.vx = 0;
                  } else {
                    const sz = dz >= 0 ? 1 : -1;
                    state.z += sz * penZ;
                    if (state.vz * sz < 0) state.vz = 0;
                  }
                }
              }
            }
          }
        }
      };

      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let elapsed = 0;
      let hudSyncTimer = 0;
      let promptSyncTimer = 0;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const s = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (s === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const applyDamageToSpirit = (knockX: number, knockZ: number): boolean => {
        const hasShield = shopRef.current.equipped.charm === 'knight_crest';
        if (hasShield && state.shieldCooldown <= 0) {
          state.shieldCooldown = 22;
          state.invulnTimer = 1.25;
          audioEngine.playPulse();
          spawnBurst3D(state.x, state.y + 0.8, state.z, 0x9ed4ff, 18, 3.0);
          addPopup(state.x, state.y + 1.5, state.z, 'Knight Crest Guard!', '#9ed4ff');
          return false;
        }
        state.petals = Math.max(0, state.petals - 1);
        state.invulnTimer = 1.6;
        state.vx += knockX;
        state.vz += knockZ;
        state.vy = 5.0;
        audioEngine.playHit();
        spawnBurst3D(state.x, state.y + 0.7, state.z, 0xff73a3, 14, 2.8);
        emitSnapshot();
        if (state.petals <= 0) {
          inputRef.current.left = false;
          inputRef.current.right = false;
          inputRef.current.forward = false;
          inputRef.current.backward = false;
          inputRef.current.jumpHeld = false;
          onPhaseRef.current('GAME_OVER');
          emitSnapshot();
          return true;
        }
        return false;
      };

      const tick = () => {
        if (disposed) return;
        try {
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          elapsed += dt;

        // Update pooled 3D sparkle bursts
        let burstUpdated = false;
        for (let i = 0; i < BURST_POOL; i++) {
          if (burstLife[i] <= 0) continue;
          burstLife[i] -= dt;
          if (burstLife[i] <= 0) {
            burstPos[i * 3 + 1] = -999;
          } else {
            burstPos[i * 3] += burstVel[i * 3] * dt;
            burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
            burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
            burstVel[i * 3] *= 0.94;
            burstVel[i * 3 + 1] -= 4.2 * dt;
            burstVel[i * 3 + 2] *= 0.94;
          }
          burstUpdated = true;
        }
        if (burstUpdated) {
          (burstGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          (burstGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
        }

        if (phaseRef.current === 'PLAYING') {
          state.elapsedSeconds += dt;
          state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
          state.crystalBoostTimer = Math.max(0, state.crystalBoostTimer - dt);
          state.extraAirJumpTimer = Math.max(0, state.extraAirJumpTimer - dt);
          state.flyingTimer = Math.max(0, state.flyingTimer - dt);
          state.invulnTimer = Math.max(0, state.invulnTimer - dt);
          state.wardShieldTimer = Math.max(0, state.wardShieldTimer - dt);
          state.glitterBurstTimer = Math.max(0, state.glitterBurstTimer - dt);
          state.shieldCooldown = Math.max(0, state.shieldCooldown - dt);

          const equippedPower = shopRef.current.equipped.power;
          const equippedCharm = shopRef.current.equipped.charm;
          const hasDragon = equippedPower === 'super_dragon_wings';
          const hasPhoenix = equippedPower === 'super_phoenix_wings';
          const hasFairyAura = equippedPower === 'super_fairy_sparkle';
          const hasBoots = equippedCharm === 'wind_boots';
          const hasPixieWand = equippedCharm === 'fairy_sparkle_wand';
          const isWinged = hasDragon || hasPhoenix;
          const isFlying = state.flyingTimer > 0;

          if (hasPhoenix && state.petals < state.maxPetals) {
            state.phoenixRegenTimer += dt;
            if (state.phoenixRegenTimer >= 18) {
              state.phoenixRegenTimer = 0;
              state.petals = Math.min(state.maxPetals, state.petals + 1);
              spawnBurst3D(state.x, state.y + 0.8, state.z, 0xff9c64, 16, 2.8);
              audioEngine.playBlossom();
              addPopup(state.x, state.y + 1.5, state.z, 'Phoenix Petal Restored!', '#ffb884');
              emitSnapshot();
            }
          } else {
            state.phoenixRegenTimer = 0;
          }

          if (state.glitterBurstTimer > 0 && Math.random() < 0.65) {
            spawnBurst3D(
              state.x,
              state.y + 0.75,
              state.z,
              Math.random() > 0.5 ? 0xffe885 : 0xff9ee8,
              2,
              1.6
            );
          }

          // Update moving platforms & their solid slab colliders
          for (const mp of movingPlatforms) {
            mp.prevX = mp.x;
            mp.prevY = mp.y;
            mp.x = mp.baseX + Math.sin(elapsed * mp.speed + mp.phase) * mp.dx;
            mp.y = mp.baseY + Math.cos(elapsed * mp.speed + mp.phase) * mp.dy;
            mp.group.position.set(mp.x, mp.y, mp.z);
            mp.collider.x = mp.x;
            mp.collider.yMin = mp.y - 0.52;
            mp.collider.yMax = mp.y - 0.08;
          }

          const speedMult =
            (hasBoots ? 1.14 : 1.0) *
            (state.crystalBoostTimer > 0 ? 1.3 : 1.0) *
            (hasDragon ? 1.18 : 1.0) *
            (isFlying ? 1.24 : 1.0);

          const inp = inputRef.current;
          const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
          const moveZ = (inp.backward ? 1 : 0) - (inp.forward ? 1 : 0);
          const len = Math.hypot(moveX, moveZ);
          const normX = len > 0 ? moveX / len : 0;
          const normZ = len > 0 ? moveZ / len : 0;

          const topSpeed = 7.4 * speedMult;
          const accel = state.onGround ? 38 : 24;
          state.vx = THREE.MathUtils.damp(state.vx, normX * topSpeed, accel * 0.25, dt);
          state.vz = THREE.MathUtils.damp(state.vz, normZ * topSpeed, accel * 0.25, dt);

          if (len > 0.05) {
            state.movePhase += dt * 11 * speedMult;
            const targetYaw = Math.atan2(normX, normZ);
            let diff = targetYaw - state.facingYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            state.facingYaw += diff * Math.min(1, dt * 11);
          }

          // Check Wind Streams
          let inWind = false;
          for (const ws of windStreams) {
            if (
              Math.hypot(state.x - ws.x, state.z - ws.z) < ws.radius &&
              state.y >= ws.yBot - 0.3 &&
              state.y <= ws.yTop
            ) {
              inWind = true;
              break;
            }
          }

          // Vertical physics, flying, wind updrafts & gliding
          if (isFlying) {
            const targetVy = inp.jumpHeld ? 4.8 : -0.5;
            state.vy = THREE.MathUtils.damp(state.vy, targetVy, 6, dt);
            state.gliding = true;
          } else if (inWind && (inp.jumpHeld || !state.onGround)) {
            state.vy = THREE.MathUtils.damp(state.vy, 5.6, 5.2, dt);
            state.gliding = true;
            if (Math.random() < 0.35) {
              spawnBurst3D(state.x, state.y + 0.3, state.z, 0xa7fff0, 1, 1.4);
            }
          } else {
            const glideActive = !state.onGround && state.vy < 0 && (inp.jumpHeld || isWinged);
            state.gliding = glideActive;
            const glideMaxFall = hasPhoenix ? -1.4 : hasDragon ? -1.6 : hasBoots ? -2.2 : -2.6;
            const gravity = glideActive ? (isWinged ? 6.5 : 9.8) : 21.8;
            state.vy -= gravity * dt;
            if (glideActive && state.vy < glideMaxFall) state.vy = glideMaxFall;
          }

          const prevY = state.y;
          state.x += state.vx * dt;
          state.z += state.vz * dt;
          state.y += state.vy * dt;

          const cx = pathCenterX(state.z);
          state.x = clamp(state.x, cx - 5.1, cx + 5.1);
          state.z = clamp(state.z, -TRAIL_LENGTH - 3.5, 2.2);

          // Resolve solid object & side/underside platform collisions first!
          resolveSolidCollisions(prevY);

          // Re-clamp trail bounds safely after push-out
          const cxAfter = pathCenterX(state.z);
          state.x = clamp(state.x, cxAfter - 5.1, cxAfter + 5.1);

          // Floor, static platforms & moving platform top landing
          let floorY = groundHeightAt(state.x, state.z);
          for (const plat of platforms) {
            if (
              Math.abs(state.x - plat.x) <= plat.rx &&
              Math.abs(state.z - plat.z) <= plat.rz &&
              prevY >= plat.y - 0.35 &&
              state.vy <= 0.5
            ) {
              floorY = Math.max(floorY, plat.y);
            }
          }
          for (const mp of movingPlatforms) {
            if (
              Math.abs(state.x - mp.x) <= mp.rx &&
              Math.abs(state.z - mp.z) <= mp.rz &&
              prevY >= mp.y - 0.42 &&
              state.vy <= 0.5
            ) {
              if (state.y <= mp.y + 0.12) {
                state.x += mp.x - mp.prevX;
                state.y += mp.y - mp.prevY;
              }
              floorY = Math.max(floorY, mp.y);
            }
          }

          const maxAirJumps =
            equippedPower === 'super_sky_leap' || state.extraAirJumpTimer > 0 ? 3 : 2;
          if (state.y <= floorY) {
            state.y = floorY;
            state.vy = 0;
            state.onGround = true;
            state.coyoteTime = 0.12;
            state.jumpsLeft = maxAirJumps;
          } else {
            state.onGround = false;
            state.coyoteTime = Math.max(0, state.coyoteTime - dt);
          }

          // Bouncy Glow Mushrooms (bounce from cap above stem!)
          for (const bm of bounceMushrooms) {
            const d = Math.hypot(state.x - bm.x, state.z - bm.z);
            if (d < 0.96 && state.y >= bm.y + 0.32 && state.y <= bm.y + 1.05 && state.vy <= 1.2) {
              state.vy = inp.jumpHeld ? 14.8 : 13.0;
              state.onGround = false;
              state.jumpsLeft = maxAirJumps;
              bm.bounceAnim = 1;
              audioEngine.playBounce();
              spawnBurst3D(bm.x, bm.y + 0.6, bm.z, 0x8cf8e8, 10, 2.2);
            }
            if (bm.bounceAnim > 0) {
              bm.bounceAnim = Math.max(0, bm.bounceAnim - dt * 4);
              const squash = 1 + Math.sin(bm.bounceAnim * Math.PI) * 0.35;
              bm.mesh.scale.set(squash, 1 / squash, squash);
            }
          }

          // Golden Sky Rings
          for (const sr of skyRings) {
            sr.cooldown = Math.max(0, sr.cooldown - dt);
            sr.mesh.rotation.z += dt * 1.4;
            if (
              sr.cooldown <= 0 &&
              Math.hypot(state.x - sr.x, state.z - sr.z) < 1.65 &&
              Math.abs(state.y + 0.7 - sr.y) < 1.55
            ) {
              sr.cooldown = 2.0;
              state.vy = Math.max(state.vy, 9.2);
              state.vz -= 5.5;
              state.crystalBoostTimer = Math.max(state.crystalBoostTimer, 3.0);
              audioEngine.playSkyRing();
              spawnBurst3D(sr.x, sr.y, sr.z, 0xffe485, 14, 2.6);
              addPopup(sr.x, sr.y + 1.2, sr.z, 'Wind Ring Boost!', '#ffe485');
            }
          }

          // Collectibles & Magnet Aura
          const hasCosmicMagnet = equippedPower === 'super_star_magnet';
          const hasFireflyCharm = equippedCharm === 'firefly_sprite';
          const pullR = hasCosmicMagnet ? 6.2 : hasFireflyCharm ? 4.2 : isFlying ? 5.2 : 2.1;
          const pullSpeed = hasCosmicMagnet ? 11.0 : hasFireflyCharm ? 8.2 : 5.8;
          for (const c of collectibles) {
            if (c.collected) continue;
            c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.8 + c.phase) * 0.16;
            c.mesh.rotation.y += dt * 2.1;
            const dx = state.x - c.x;
            const dy = state.y + 0.7 - c.mesh.position.y;
            const dz = state.z - c.z;
            const dist = Math.hypot(dx, dy, dz);
            if (dist < pullR && dist > 0.05) {
              c.x += (dx / dist) * pullSpeed * dt;
              c.z += (dz / dist) * pullSpeed * dt;
              c.baseY += (dy / dist) * pullSpeed * dt;
              c.mesh.position.x = c.x;
              c.mesh.position.z = c.z;
            }
            if (dist < 1.08) {
              c.collected = true;
              c.mesh.visible = false;
              if (c.kind === 'orb') {
                state.orbsCollected++;
                awardDew(5);
                audioEngine.playChime(state.orbsCollected % 4);
                spawnBurst3D(c.x, c.baseY, c.z, 0x9effef, 8, 2.0);
              } else if (c.kind === 'blossom') {
                state.blossomsCollected++;
                if (state.petals < state.maxPetals) state.petals++;
                awardDew(15);
                audioEngine.playBlossom();
                spawnBurst3D(c.x, c.baseY, c.z, 0xffd87a, 14, 2.5);
                addPopup(c.x, c.baseY + 0.85, c.z, 'Sun Blossom +15 Dew', '#ffd67a');
              } else if (c.kind === 'crystal') {
                state.crystalsCollected++;
                state.crystalBoostTimer = 6.5 + (hasPixieWand ? 2.5 : 0);
                awardDew(20);
                audioEngine.playCrystal();
                spawnBurst3D(c.x, c.baseY, c.z, 0xcfa6ff, 16, 2.8);
                addPopup(c.x, c.baseY + 0.85, c.z, 'Prism Surge! +20 Dew', '#94f2ff');
              } else if (c.kind === 'starseed') {
                state.starseedsCollected++;
                state.extraAirJumpTimer = 10.0;
                state.jumpsLeft = Math.max(state.jumpsLeft, 3);
                awardDew(30);
                audioEngine.playStarSeed();
                spawnBurst3D(c.x, c.baseY, c.z, 0xd4f4ff, 18, 3.0);
                addPopup(c.x, c.baseY + 0.85, c.z, 'Star Seed! +30 Dew', '#e6b8ff');
              } else if (c.kind === 'flyingflower') {
                state.flyingFlowers++;
                awardDew(25);
                audioEngine.playFlyActivate();
                spawnBurst3D(c.x, c.baseY, c.z, 0xffb8ec, 16, 2.8);
                addPopup(c.x, c.baseY + 0.85, c.z, 'Flying Flower (Press F) +25 Dew', '#ff9ef0');
              } else if (c.kind === 'highjump') {
                state.highJumpCharges = Math.min(15, state.highJumpCharges + 5);
                awardDew(20);
                audioEngine.playHighJump();
                spawnBurst3D(c.x, c.baseY, c.z, 0x9efce7, 14, 2.5);
                addPopup(c.x, c.baseY + 0.85, c.z, '+5 Sky Leap Charges! +20 Dew', '#7cfce7');
              }
              emitSnapshot();
            }
          }

          // Trash Auto-Pickup
          for (const t of trashItems) {
            if (t.collected) continue;
            if (Math.hypot(state.x - t.x, state.z - t.z) < 1.38 && Math.abs(state.y - t.y) < 1.6) {
              collectTrash(t);
            }
          }

          // Lantern Auto-Lighting
          for (const l of lanterns) {
            if (!l.lit && Math.hypot(state.x - l.x, state.z - l.z) < 2.2) {
              awakenLantern(l);
            }
          }

          // Magical Pop-up Creatures
          for (const c of creatures) {
            const distHome = Math.hypot(c.homeX - state.x, c.z - state.z);
            const wantEmerge = distHome < 12.5 || (c.emergedOnce && distHome < 20) ? 1 : 0;
            c.emerge = THREE.MathUtils.damp(c.emerge, wantEmerge, 4.5, dt);
            if (c.blessTimer > 0) c.blessTimer = Math.max(0, c.blessTimer - dt);

            if (!c.emergedOnce && c.emerge > 0.3) {
              c.emergedOnce = true;
              audioEngine.playCreaturePop(c.kind);
              spawnBurst3D(c.homeX, c.homeY + 0.6, c.z, 0xffd6f6, 10, 2.0);
            }

            c.mesh.scale.setScalar(Math.max(0.01, c.emerge));
            const bob =
              c.kind === 'fairy'
                ? 0.55 + Math.sin(elapsed * 3.0 + c.phase) * 0.25
                : Math.abs(Math.sin(elapsed * 3.2 + c.phase)) * 0.14;
            c.x = c.homeX + Math.sin(elapsed * 1.4 + c.phase) * 0.65 * c.emerge;
            c.y = c.homeY - (1 - c.emerge) * 0.75 + bob;
            c.mesh.position.set(c.x, c.y, c.z);
            c.mesh.rotation.y = Math.atan2(state.x - c.x, state.z - c.z);

            const wingL = c.mesh.getObjectByName('wingL');
            const wingR = c.mesh.getObjectByName('wingR');
            if (wingL && wingR) {
              const flap = Math.sin(elapsed * 12 + c.phase) * 0.38;
              wingL.rotation.z = flap;
              wingR.rotation.z = -flap;
            }

            if (
              !c.blessed &&
              c.emerge > 0.55 &&
              Math.hypot(c.x - state.x, c.z - state.z) < 1.8 &&
              Math.abs(c.y - state.y) < 1.8
            ) {
              blessCreature(c);
            }
          }

          // Pop-up Forest Bad Guys
          for (const b of baddies) {
            const distHome = Math.hypot(b.homeX - state.x, b.z - state.z);
            const wantEmerge = distHome < 12.0 || (b.emergedOnce && distHome < 20) ? 1 : 0;
            b.emerge = THREE.MathUtils.damp(b.emerge, wantEmerge, 5.0, dt);

            if (!b.emergedOnce && b.emerge > 0.32) {
              b.emergedOnce = true;
              audioEngine.playBaddiePop();
              spawnBurst3D(b.homeX, b.homeY + 0.5, b.z, 0xff8aa8, 8, 1.8);
            }

            if (b.stunTimer > 0) {
              b.stunTimer = Math.max(0, b.stunTimer - dt);
              b.mesh.scale.setScalar(0.68);
              b.mesh.rotation.y += dt * 4.5;
              continue;
            }

            b.mesh.scale.setScalar(Math.max(0.01, b.emerge));
            const prevBx = b.x;
            b.x = b.homeX + Math.sin(elapsed * b.speed + b.phase) * b.patrolRange * b.emerge;
            b.y = b.homeY - (1 - b.emerge) * 0.75;
            b.mesh.position.set(b.x, b.y, b.z);
            if (Math.abs(b.x - prevBx) > 0.002) {
              b.mesh.rotation.y = b.x > prevBx ? Math.PI / 2 : -Math.PI / 2;
            }

            if (b.emerge < 0.55) continue;

            const distB = Math.hypot(state.x - b.x, state.z - b.z);
            if (distB < 1.05 && Math.abs(state.y - b.y) < 1.1) {
              if (state.wardShieldTimer > 0) {
                b.stunTimer = 4.0;
                spawnBurst3D(b.x, b.y + 0.6, b.z, 0xffe896, 12, 2.4);
                continue;
              }
              if (hasDragon && (!state.onGround || Math.hypot(state.vx, state.vz) > 5.8)) {
                b.stunTimer = 6.5;
                if (!b.pacifiedOnce) {
                  b.pacifiedOnce = true;
                  awardDew(15);
                  addPopup(b.x, b.y + 1.1, b.z, '+15 Dew · Dragon Dash!', '#ff9b6b');
                  emitSnapshot();
                }
                audioEngine.playStomp();
                spawnBurst3D(b.x, b.y + 0.6, b.z, 0xff8654, 14, 2.6);
                continue;
              }
              if (state.vy < -0.5 && prevY >= b.y + 0.35) {
                b.stunTimer = 6.0;
                state.vy = 8.4;
                state.jumpsLeft = Math.max(state.jumpsLeft, 1);
                if (!b.pacifiedOnce) {
                  b.pacifiedOnce = true;
                  awardDew(15);
                  addPopup(b.x, b.y + 1.1, b.z, '+15 Dew · Imp Stomped!', '#ffe194');
                  emitSnapshot();
                }
                audioEngine.playStomp();
                spawnBurst3D(b.x, b.y + 0.6, b.z, 0xffe194, 14, 2.6);
                continue;
              }
              if (state.invulnTimer <= 0) {
                const dead = applyDamageToSpirit((state.x - b.x || 1) * 4.5, 4.5);
                if (dead) return;
              }
            }
          }

          // Thorn Wisps Patrol & Collision
          for (const w of wisps) {
            if (w.stunTimer > 0) {
              w.stunTimer = Math.max(0, w.stunTimer - dt);
              w.mesh.scale.setScalar(0.72);
              w.mesh.rotation.y += dt * 1.2;
            } else {
              w.mesh.scale.setScalar(1);
              w.x = w.homeX + Math.sin(elapsed * w.speed + w.phase) * w.range;
              w.y = groundHeightAt(w.x, w.z) + 0.78 + Math.sin(elapsed * 3.5 + w.phase) * 0.14;
              w.mesh.position.set(w.x, w.y, w.z);
              w.mesh.rotation.y += dt * 3.2;

              if (
                Math.hypot(state.x - w.x, state.z - w.z) < 0.96 &&
                Math.abs(state.y + 0.55 - w.y) < 0.95
              ) {
                if (state.wardShieldTimer > 0) {
                  w.stunTimer = 3.5;
                  spawnBurst3D(w.x, w.y, w.z, 0xffe896, 12, 2.4);
                } else if (state.vy < -1.0 && state.y > w.y - 0.1) {
                  w.stunTimer = 4.5;
                  state.vy = 8.2;
                  audioEngine.playStomp();
                  spawnBurst3D(w.x, w.y, w.z, 0xffe194, 12, 2.4);
                  addPopup(w.x, w.y + 1.0, w.z, 'Wisp Pacified!', '#ffe194');
                } else if (state.invulnTimer <= 0) {
                  const dead = applyDamageToSpirit((state.x - w.x || 1) * 3.5, 4.5);
                  if (dead) return;
                }
              }
            }
          }

          // Trail & Fairy Aura sparkles
          if (
            (Math.hypot(state.vx, state.vz) > 2.4 || state.crystalBoostTimer > 0 || hasFairyAura) &&
            Math.random() < (hasFairyAura ? 0.45 : 0.2)
          ) {
            spawnBurst3D(
              state.x,
              state.y + 0.45,
              state.z,
              hasFairyAura ? 0xff9ef0 : state.crystalBoostTimer > 0 ? 0xffe18c : 0x7cfce7,
              1,
              0.8
            );
          }

          // SANCTUARY SPIRIT TREE VICTORY CHECK!
          if (
            !state.sanctuaryAwakened &&
            Math.hypot(state.x - sanctX, state.z - (SANCTUARY_Z + 1.2)) < 4.35
          ) {
            state.sanctuaryAwakened = true;
            sanctuaryTree.runeMat.color.setHex(0xffe894);
            sanctuaryTree.runeMat.emissive.setHex(0xffc947);
            sanctuaryTree.runeMat.emissiveIntensity = 1.9;
            sanctuaryTree.cyanFoliageMat.emissiveIntensity = 1.15;
            sanctuaryTree.goldFoliageMat.emissiveIntensity = 1.15;
            sanctuaryTree.ringMat.color.setHex(0xffe894);
            sanctuaryTree.pointLight.color.setHex(0xffe894);
            sanctuaryTree.pointLight.intensity = 5.4;

            awardDew(120);
            audioEngine.playLantern();
            window.setTimeout(() => audioEngine.playPulse(), 300);
            spawnBurst3D(sanctX, sanctY + 3.4, SANCTUARY_Z, 0xffe494, 40, 4.8);
            addPopup(sanctX, sanctY + 4.8, SANCTUARY_Z, 'Sanctuary Tree Awakened! +120 Dew', '#ffe494');
            window.setTimeout(() => {
              if (phaseRef.current === 'PLAYING') {
                inputRef.current.left = false;
                inputRef.current.right = false;
                inputRef.current.forward = false;
                inputRef.current.backward = false;
                inputRef.current.jumpHeld = false;
                onPhaseRef.current('VICTORY');
                emitSnapshot();
              }
            }, 1450);
          }

          // Dynamic Biome + Smooth Seasonal Weather Crossfade (parity with Levels 1–4!)
          const progressFrac = clamp(-state.z / TRAIL_LENGTH, 0, 0.999);
          const biomeIdx = Math.min(3, Math.floor(progressFrac * 4));
          const biomeSpec = BIOME_SPECS_3D[biomeIdx];
          currentBiomeName = biomeSpec.name;

          const seasonIndex =
            state.elapsedSeconds < 12
              ? 0
              : (1 + Math.floor((state.elapsedSeconds - 12) / 18)) % SEASON_STEPS_3D.length;
          const activeSeason = SEASON_STEPS_3D[seasonIndex];
          currentSeasonLabel = activeSeason.label;

          if (currentWeatherMode !== activeSeason.mode) {
            currentWeatherMode = activeSeason.mode;
            if (activeSeason.mode === 'RAIN') weatherMat.map = rainStreakTex;
            else if (activeSeason.mode === 'LEAVES') weatherMat.map = leafTex;
            else weatherMat.map = softGlowTex;
            weatherMat.needsUpdate = true;
          }

          // Smoothly blend sky, fog, side backdrop tint & audio weights
          _seasonSkyTint.setHex(activeSeason.skyTint);
          _seasonFogTint.setHex(activeSeason.fogTint);
          _targetSky.setHex(biomeSpec.sky).lerp(_seasonSkyTint, activeSeason.mode === 'SUNNY' ? 0.25 : 0.62);
          _targetFog.setHex(biomeSpec.fog).lerp(_seasonFogTint, activeSeason.mode === 'SUNNY' ? 0.25 : 0.62);
          _targetHemi.setHex(biomeSpec.hemiSky);
          _targetSun.setHex(biomeSpec.sun);

          const colorLerp = Math.min(1, dt * 1.4);
          skyColor.lerp(_targetSky, colorLerp);
          fogColor.lerp(_targetFog, colorLerp);
          (scene.fog as THREE.FogExp2).color.copy(fogColor);
          hemi.color.lerp(_targetHemi, colorLerp);
          sunLight.color.lerp(_targetSun, colorLerp);
          sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, 1.95 * activeSeason.sunMult, 1.8, dt);

          _backdropTint.setHex(0xffffff).lerp(_targetHemi, 0.28);
          for (let i = 0; i < sideBackdropMats.length; i++) {
            sideBackdropMats[i].color.lerp(_backdropTint, colorLerp);
          }

          const wLerp = Math.min(1, dt * 1.2);
          smoothedWeights.leaves = THREE.MathUtils.lerp(smoothedWeights.leaves, activeSeason.weights.leaves, wLerp);
          smoothedWeights.rain = THREE.MathUtils.lerp(smoothedWeights.rain, activeSeason.weights.rain, wLerp);
          smoothedWeights.flurry = THREE.MathUtils.lerp(smoothedWeights.flurry, activeSeason.weights.flurry, wLerp);
          smoothedWeights.snow = THREE.MathUtils.lerp(smoothedWeights.snow, activeSeason.weights.snow, wLerp);
          smoothedWeights.sunny = THREE.MathUtils.lerp(smoothedWeights.sunny ?? 0, activeSeason.weights.sunny ?? 0, wLerp);
          audioEngine.updateWeatherAudio(smoothedWeights);

          const targetWeatherOpacity =
            activeSeason.mode === 'SUNNY'
              ? 0.22
              : activeSeason.mode === 'LEAVES'
                ? 0.65
                : activeSeason.mode === 'RAIN'
                  ? 0.62
                  : 0.72;
          weatherMat.opacity = THREE.MathUtils.damp(weatherMat.opacity, targetWeatherOpacity, 2.0, dt);
          if (activeSeason.mode === 'RAIN') {
            weatherMat.color.setHex(0xb8ecff);
            weatherMat.size = 0.28;
          } else if (activeSeason.mode === 'LEAVES') {
            weatherMat.color.setHex(0xffb86b);
            weatherMat.size = 0.34;
          } else if (activeSeason.mode === 'SNOW') {
            weatherMat.color.setHex(0xffffff);
            weatherMat.size = 0.26;
          } else if (activeSeason.mode === 'FLURRY') {
            weatherMat.color.setHex(0xe8c4ff);
            weatherMat.size = 0.28;
          } else {
            weatherMat.color.setHex(0xffe89c);
            weatherMat.size = 0.22;
          }
        }

        // Update Spirit Rig Transform & Accessories
        spiritRoot.position.set(state.x, state.y, state.z);
        spiritRoot.rotation.y = state.facingYaw;
        spiritRoot.visible = state.invulnTimer <= 0 || Math.floor(elapsed * 16) % 2 === 0;

        animateSpiritAccessories(spiritRig, shopRef.current.equipped, dt, elapsed, {
          isFlying: state.flyingTimer > 0 || state.gliding,
          isMoving: Math.hypot(state.vx, state.vz) > 0.65 && state.onGround,
          movePhase: state.movePhase,
          wardShieldActive: state.wardShieldTimer > 0,
        });

        const baseFloorY = groundHeightAt(state.x, state.z);
        contactShadow.position.set(state.x, baseFloorY + 0.04, state.z);
        const hAbove = Math.max(0, state.y - baseFloorY);
        const shScale = Math.max(0.42, 1 - hAbove * 0.22);
        contactShadow.scale.set(shScale, shScale, 1);

        // Animate Wind Stream Updraft Rings, Water Strips & Auroras
        for (const ws of windStreams) {
          ws.rings.forEach((ring, rIdx) => {
            const cycle = (elapsed * 0.85 + rIdx / 3) % 1;
            ring.position.y = cycle * 6.5;
            (ring.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.6;
          });
        }
        waterStrips.forEach((ws, idx) => {
          (ws.material as THREE.MeshBasicMaterial).opacity = 0.34 + Math.sin(elapsed * 4 + idx) * 0.1;
        });
        auroraRibbons.forEach((rib, idx) => {
          rib.position.y = 21 + idx * 2.2 + Math.sin(elapsed * 0.6 + idx * 1.4) * 0.65;
          (rib.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(elapsed * 0.8 + idx) * 0.06;
        });

        // Animate Stone Rune Arches glow decay
        for (const a of stoneArches) {
          a.glow = Math.max(0.25, a.glow - dt * 0.14);
          a.runeMat.emissiveIntensity = 0.42 + a.glow * 1.35;
        }

        // Animate Butterflies gently
        for (const bf of butterflies) {
          const d = Math.hypot(bf.homeX - state.x, bf.homeZ - state.z);
          const lift = d < 3.5 ? 0.9 : 0;
          bf.mesh.position.set(
            bf.homeX + Math.sin(elapsed * 1.8 + bf.phase) * 0.9,
            bf.homeY + lift + Math.cos(elapsed * 2.4 + bf.phase) * 0.35,
            bf.homeZ + Math.cos(elapsed * 1.5 + bf.phase) * 0.7
          );
          const wL = bf.mesh.getObjectByName('bWingL');
          const wR = bf.mesh.getObjectByName('bWingR');
          if (wL && wR) {
            const fl = Math.sin(elapsed * 15 + bf.phase) * 0.65;
            wL.rotation.y = fl;
            wR.rotation.y = -fl;
          }
        }

        // Pulse Shockwave Ring expansion
        if (state.pulseTimer > 0) {
          state.pulseTimer = Math.max(0, state.pulseTimer - dt);
          const p = 1 - state.pulseTimer / 0.55;
          pulseRing.scale.setScalar(0.8 + p * 7.5);
          (pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
          if (state.pulseTimer <= 0) pulseRing.visible = false;
        }

        // Animate Sunbeams gently
        sunbeams.forEach((b, idx) => {
          const mat = b.material as THREE.MeshBasicMaterial;
          const baseOp = currentWeatherMode === 'RAIN' ? 0.025 : 0.075;
          mat.opacity = baseOp + Math.sin(elapsed * 1.1 + idx) * 0.02;
        });

        // Animate Sick Animal rings & Trash auras
        for (const a of sickAnimals) {
          if (a.helped) continue;
          const r = a.mesh.getObjectByName('animalRing');
          if (r) {
            const s = 1 + Math.sin(elapsed * 4 + a.id) * 0.08;
            r.scale.set(s, s, 1);
          }
        }
        for (const t of trashItems) {
          if (t.collected) continue;
          const aura = t.mesh.getObjectByName('trashAura');
          if (aura) {
            const s = 1 + Math.sin(elapsed * 3.5 + t.id) * 0.1;
            aura.scale.set(s, s, 1);
          }
        }

        // Move ambient seasonal weather cloud with player
        if (weatherMat.opacity > 0.02) {
          const wp = weatherGeo.attributes.position as THREE.BufferAttribute;
          const fallSpeed =
            currentWeatherMode === 'RAIN' ? 12.5 : currentWeatherMode === 'LEAVES' ? 2.4 : 3.0;
          const driftX = currentWeatherMode === 'RAIN' ? -2.2 : 1.1;
          for (let i = 0; i < weatherCount; i++) {
            let px = wp.getX(i) + Math.sin(elapsed * 1.3 + i) * driftX * dt;
            let py = wp.getY(i) - fallSpeed * dt;
            if (py < -2) {
              py = 12;
              px = (Math.random() - 0.5) * 24;
            }
            wp.setX(i, px);
            wp.setY(i, py);
          }
          wp.needsUpdate = true;
          weatherPoints.position.set(state.x, Math.max(0, state.y - 1.5), state.z - 6);
        }

        // Update floating popups
        for (let i = popups.length - 1; i >= 0; i--) {
          popups[i].life -= dt;
          popups[i].y += dt * 0.85;
          if (popups[i].life <= 0) popups.splice(i, 1);
        }

        // Follow Camera behind Spirit with guaranteed terrain floor clearance!
        const targetCamX = state.x * 0.72 + pathCenterX(state.z - 4) * 0.28;
        const targetCamZ = state.z + 6.8;
        const camGroundY = groundHeightAt(targetCamX, targetCamZ);
        const targetCamY = Math.max(state.y + 3.45, camGroundY + 1.65);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 5.0, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 6.0, dt);

        const lookX = state.x * 0.62 + pathCenterX(state.z - 6) * 0.38;
        const lookY = state.y + 1.05;
        const lookZ = state.z - 7.2;
        camera.lookAt(lookX, lookY, lookZ);

        // Camera-to-Spirit Sightline Occlusion Fading
        _segStart.copy(camera.position);
        _segEnd.set(state.x, state.y + 0.95, state.z);
        _segDir.subVectors(_segEnd, _segStart);
        const segLenSq = Math.max(0.01, _segDir.lengthSq());
        const segLen = Math.sqrt(segLenSq);

        _hitProps.clear();
        _occRay.set(_segStart, _toProp.copy(_segDir).divideScalar(segLen));
        _occRay.near = 0.05;
        _occRay.far = segLen;
        const occHits = _occRay.intersectObjects(_occTargets, false);
        for (let i = 0; i < occHits.length; i++) {
          const prop = meshToProp.get(occHits[i].object);
          if (prop) _hitProps.add(prop);
        }

        for (let i = 0; i < occludables.length; i++) {
          const occ = occludables[i];
          _propCenter.copy(occ.group.position).add(occ.centerOffset);
          _toProp.subVectors(_propCenter, _segStart);
          const tProj = clamp(_toProp.dot(_segDir) / segLenSq, 0, 1);
          _closestPt.copy(_segStart).addScaledVector(_segDir, tProj);
          const distToRay = _closestPt.distanceTo(_propCenter);
          const inCorridor = tProj > 0.02 && tProj < 0.98 && distToRay < occ.radius + 0.72;

          const wantFade = _hitProps.has(occ) || inCorridor ? occ.minOpacity : 1.0;
          if (Math.abs(occ.fade - wantFade) > 0.008) {
            occ.fade = THREE.MathUtils.damp(occ.fade, wantFade, 11, dt);
            const faded = occ.fade < 0.96;
            for (let m = 0; m < occ.materials.length; m++) {
              const st = occ.materials[m];
              st.mat.opacity = st.baseOpacity * occ.fade;
              const nextTransparent = faded || st.baseTransparent;
              const nextDepthWrite = !faded && st.baseDepthWrite;
              if (st.mat.transparent !== nextTransparent || st.mat.depthWrite !== nextDepthWrite) {
                st.mat.transparent = nextTransparent;
                st.mat.depthWrite = nextDepthWrite;
                st.mat.needsUpdate = true;
              }
            }
          }
        }

        const targetFov = state.crystalBoostTimer > 0 || state.flyingTimer > 0 ? 62 : 56;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
          camera.updateProjectionMatrix();
        }

        sunLight.position.set(state.x + 14, state.y + 24, state.z + 8);
        sunLight.target.position.set(state.x, state.y, state.z - 6);

        renderer.render(scene, camera);

        promptSyncTimer += dt;
        if (promptSyncTimer >= 0.06) {
          promptSyncTimer = 0;
          const cw = container.clientWidth || initW;
          const ch = container.clientHeight || initH;
          const nextPrompts: ProjectedPrompt[] = [];

          for (const a of sickAnimals) {
            if (a.helped) continue;
            const d = Math.hypot(a.x - state.x, a.z - state.z);
            if (d < 13 && a.z < camera.position.z - 1) {
              _projVec.set(a.x, a.y + 1.15, a.z).project(camera);
              if (_projVec.z > -1 && _projVec.z < 1) {
                nextPrompts.push({
                  id: `animal-${a.id}`,
                  x: (_projVec.x * 0.5 + 0.5) * cw,
                  y: (-_projVec.y * 0.5 + 0.5) * ch,
                  label: isTouchRef.current ? `Tap · Help ${a.name}` : `H · Help ${a.name}`,
                  kind: 'animal',
                  animalId: a.id,
                });
              }
            }
          }
          for (let i = 0; i < popups.length; i++) {
            const p = popups[i];
            _projVec.set(p.x, p.y, p.z).project(camera);
            if (_projVec.z > -1 && _projVec.z < 1) {
              nextPrompts.push({
                id: `pop-${i}-${p.text}`,
                x: (_projVec.x * 0.5 + 0.5) * cw,
                y: (-_projVec.y * 0.5 + 0.5) * ch,
                label: p.text,
                kind: 'popup',
                color: p.color,
              });
            }
          }
          setPrompts(nextPrompts);
        }

        hudSyncTimer += dt;
        if (hudSyncTimer >= 0.14) {
          hudSyncTimer = 0;
          emitSnapshot();
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
        } catch (err) {
          console.error('Level 5 3D render error:', err);
          disposed = true;
          cancelAnimationFrame(frameId);
          clearTimeout(frameId);
          setWebglUnavailable(true);
        }
      };

      tick();

      const resizeObserver = new ResizeObserver(() => {
        if (disposed || !container) return;
        const w = Math.max(320, container.clientWidth);
        const h = Math.max(240, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        canvas.removeEventListener('pointerdown', handleCanvasClick);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        trailTex.dispose();
        barkTex.dispose();
        frostingTex.dispose();
        softGlowTex.dispose();
        rainStreakTex.dispose();
        leafTex.dispose();
        sideMaskTex.dispose();
        loadedBackdropTextures.forEach((tex) => tex.dispose());
        disposeObject3D(scene);
        if (scene.environment) scene.environment.dispose();
        renderer.dispose();
      };
    }, []);

    return (
      <div className="relative h-full w-full overflow-hidden bg-[#153b3b]">
        {webglUnavailable ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-[#eafbf8]">
            <p className="max-w-md rounded-xl border border-[#c4a16a]/60 bg-[#0d241b]/90 px-5 py-4 text-sm">
              3D forest rendering is currently unavailable on this browser. Please refresh or choose another forest realm.
            </p>
          </div>
        ) : (
          <div ref={containerRef} className="h-full w-full" style={{ touchAction: 'none' }} />
        )}

        {/* Projected 3D->2D Interactive Animal Help Badges & Floating Popups */}
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {prompts.map((p) =>
            p.kind === 'animal' ? (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  if (p.animalId !== undefined) {
                    actionsRef.current?.clickAnimalById(p.animalId);
                  }
                }}
                style={{ left: `${p.x}px`, top: `${p.y}px`, transform: 'translate(-50%, -100%)' }}
                className="pointer-events-auto absolute whitespace-nowrap rounded-lg border border-[#ffb8d8]/85 bg-[#1a0b1a]/90 px-2.5 py-1 text-[11px] font-semibold text-[#ffe3f2] shadow-[0_4px_12px_rgba(0,0,0,0.55)] hover:brightness-110"
              >
                ♥ {p.label}
              </button>
            ) : (
              <div
                key={p.id}
                style={{
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  transform: 'translate(-50%, -100%)',
                  color: p.color ?? '#ffe494',
                }}
                className="absolute whitespace-nowrap text-xs font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
              >
                {p.label}
              </div>
            )
          )}
        </div>
      </div>
    );
  }
);

Level5Viewport.displayName = 'Level5Viewport';

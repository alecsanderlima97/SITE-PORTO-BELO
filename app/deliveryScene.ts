/* Fluxo de frete da Porto Belo em 3D, guiado pelo scroll:
   base -> coleta -> carregamento -> estrada -> destino -> entrega.
   Ilustração representativa: veículos e locais simplificados. */
import type * as ThreeNS from 'three';

type Three = typeof ThreeNS;

export type SceneHandles = {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  labels: Record<string, HTMLElement>;
  getProgress: () => number;
  onProgress: (p: number) => void;
  reduceMotion: boolean;
};

export const STEP_AT = [0, 0.15, 0.3, 0.5, 0.7, 0.84];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const range = (p: number, a: number, b: number) =>
  clamp((p - a) / (b - a), 0, 1);

export function buildScene(THREE: Three, h: SceneHandles): () => void {
  const { stage, canvas, labels } = h;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const HQ = !window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, HQ ? 2 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const SKY = 0xc3d2e6;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 30, 80);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  /* ---------- Texturas procedurais ---------- */
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const TS = HQ ? 2 : 1;
  const makeCanvas = (w: number, hh: number) => {
    const c = document.createElement('canvas');
    c.width = w * TS;
    c.height = hh * TS;
    const g = c.getContext('2d')!;
    g.scale(TS, TS);
    return [c, g] as const;
  };
  const toTex = (c: HTMLCanvasElement, rx = 1, ry = 1) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const noise = (
    g: CanvasRenderingContext2D,
    w: number,
    hh: number,
    n: number,
    color: string,
    a: number,
  ) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${color},${rand() * a})`;
      g.fillRect(rand() * w, rand() * hh, 2, 2);
    }
  };

  const grassTex = (() => {
    const [c, g] = makeCanvas(512, 512);
    g.fillStyle = '#5d7a45';
    g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, 14000, '35,55,25', 0.35);
    noise(g, 512, 512, 8000, '150,170,90', 0.22);
    return toTex(c, 30, 30);
  })();
  const concreteTex = (() => {
    const [c, g] = makeCanvas(512, 512);
    g.fillStyle = '#b9bcc0';
    g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, 16000, '80,85,90', 0.22);
    noise(g, 512, 512, 6000, '240,240,240', 0.2);
    g.strokeStyle = 'rgba(90,95,100,0.35)';
    for (let x = 0; x <= 512; x += 128) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 512);
      g.moveTo(0, x);
      g.lineTo(512, x);
      g.stroke();
    }
    return toTex(c, 6, 3);
  })();
  const roadTex = (() => {
    const [c, g] = makeCanvas(512, 128);
    g.fillStyle = '#34373c';
    g.fillRect(0, 0, 512, 128);
    noise(g, 512, 128, 6000, '0,0,0', 0.3);
    noise(g, 512, 128, 3000, '200,200,200', 0.1);
    g.fillStyle = 'rgba(245,205,80,0.9)';
    for (let x = 0; x < 512; x += 64) g.fillRect(x, 62, 34, 4);
    g.fillStyle = 'rgba(240,240,240,0.75)';
    g.fillRect(0, 6, 512, 3);
    g.fillRect(0, 119, 512, 3);
    return toTex(c, 40, 1);
  })();
  const cardboardTex = (() => {
    const [c, g] = makeCanvas(128, 128);
    g.fillStyle = '#c89a5c';
    g.fillRect(0, 0, 128, 128);
    noise(g, 128, 128, 1400, '120,80,40', 0.25);
    g.fillStyle = 'rgba(225,200,150,0.85)';
    g.fillRect(56, 0, 16, 128);
    return toTex(c);
  })();
  const signTex = (text: string, bg: string, fg: string, sub?: string) => {
    const [c, g] = makeCanvas(512, 128);
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 128);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = fg;
    g.font = '800 54px Arial, Helvetica, sans-serif';
    g.fillText(text, 256, sub ? 52 : 66);
    if (sub) {
      g.font = '700 22px Arial, Helvetica, sans-serif';
      g.fillText(sub, 256, 98);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  // Lateral do baú: branco, faixa vermelha e marca.
  const bauSideTex = (() => {
    const [c, g] = makeCanvas(512, 192);
    g.fillStyle = '#f4f6f9';
    g.fillRect(0, 0, 512, 192);
    g.fillStyle = '#e5303d';
    g.fillRect(0, 128, 512, 22);
    g.fillStyle = '#0f2a55';
    g.fillRect(0, 152, 512, 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 52px Arial, Helvetica, sans-serif';
    g.fillStyle = '#0f2a55';
    g.fillText('PORTO', 190, 70);
    g.fillStyle = '#e5303d';
    g.fillText('BELO', 360, 70);
    g.font = '700 18px Arial, Helvetica, sans-serif';
    g.fillStyle = '#0f2a55';
    g.fillText('TRANSPORTES', 256, 108);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  })();

  const std = (o: ThreeNS.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial(o);
  const mats = {
    grass: std({ map: grassTex, roughness: 1 }),
    concrete: std({ map: concreteTex, roughness: 0.95 }),
    road: std({ map: roadTex, roughness: 0.95 }),
    white: std({ color: 0xf1f3f6, roughness: 0.45, metalness: 0.15 }),
    bauSide: std({ map: bauSideTex, roughness: 0.5 }),
    navy: std({ color: 0x0f2a55, roughness: 0.5, metalness: 0.25 }),
    red: std({ color: 0xe5303d, roughness: 0.45, metalness: 0.2 }),
    dark: std({ color: 0x23272d, roughness: 0.6, metalness: 0.4 }),
    tire: std({ color: 0x18191b, roughness: 0.9 }),
    steel: std({ color: 0xa7afb8, roughness: 0.35, metalness: 0.6 }),
    glass: std({ color: 0x1c2a3a, roughness: 0.12, metalness: 0.6 }),
    light: std({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 0.8 }),
    wall: std({ color: 0xdfe3e8, roughness: 0.85 }),
    wallWarm: std({ color: 0xe9dfcf, roughness: 0.85 }),
    door: std({ color: 0x3b4552, roughness: 0.7, metalness: 0.3 }),
    box: std({ map: cardboardTex, roughness: 0.85 }),
    pallet: std({ color: 0xa07a4c, roughness: 0.9 }),
    yellow: std({ color: 0xf0b429, roughness: 0.5, metalness: 0.2 }),
    leaf: std({ color: 0x4f7d45, roughness: 0.9, flatShading: true }),
    trunk: std({ color: 0x7a5c3e, roughness: 0.9 }),
    green: std({
      color: 0x19b55b,
      emissive: 0x19b55b,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }),
  };

  const add = <T extends ThreeNS.Object3D>(
    m: T,
    parent: ThreeNS.Object3D = scene,
  ) => {
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (
    w: number,
    hh: number,
    d: number,
    mat: ThreeNS.Material | ThreeNS.Material[],
    x: number,
    y: number,
    z: number,
    parent: ThreeNS.Object3D = scene,
  ) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat), parent);
    m.position.set(x, y, z);
    return m;
  };
  const cyl = (
    r: number,
    hh: number,
    mat: ThreeNS.Material,
    x: number,
    y: number,
    z: number,
    parent: ThreeNS.Object3D = scene,
    seg = 16,
  ) => {
    const m = add(
      new THREE.Mesh(new THREE.CylinderGeometry(r, r, hh, seg), mat),
      parent,
    );
    m.position.set(x, y, z);
    return m;
  };
  const plane = (
    w: number,
    d: number,
    mat: ThreeNS.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const sign = (
    text: string,
    bg: string,
    fg: string,
    w: number,
    x: number,
    y: number,
    z: number,
    sub?: string,
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w / 4),
      new THREE.MeshBasicMaterial({ map: signTex(text, bg, fg, sub) }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  /* ---------- Mundo ---------- */
  const ROAD_Z = 1.2;
  const BASE_X = -30;
  const PICK_X = 0;
  const DEST_X = 62;

  plane(300, 140, mats.grass, 20, 0, -10);
  plane(160, 3.6, mats.road, 20, 0.02, ROAD_Z);
  // calçada / pátios
  plane(160, 1.2, mats.concrete, 20, 0.015, ROAD_Z - 2.4);
  plane(16, 8, mats.concrete, BASE_X, 0.018, -4);
  plane(16, 8, mats.concrete, PICK_X, 0.018, -4);
  plane(14, 8, mats.concrete, DEST_X, 0.018, -4);

  // Base Porto Belo
  box(10, 4.2, 6, mats.wall, BASE_X, 2.1, -8.5);
  box(10.4, 0.3, 6.4, mats.navy, BASE_X, 4.35, -8.5);
  box(4.2, 3.2, 0.1, mats.door, BASE_X + 1.8, 1.6, -5.45);
  sign(
    'PORTO BELO',
    '#0f2a55',
    '#ffffff',
    5.2,
    BASE_X - 2.2,
    3.3,
    -5.44,
    'TRANSPORTES',
  );

  // Local de coleta (galpão)
  box(12, 5, 7, mats.wall, PICK_X, 2.5, -9.5);
  box(12.6, 0.35, 7.6, mats.navy, PICK_X, 5.17, -9.5);
  for (let i = 0; i < 2; i++)
    box(3.4, 3.6, 0.1, mats.door, PICK_X - 3 + i * 4.6, 1.8, -5.95);
  box(12, 0.9, 1.4, mats.concrete, PICK_X, 0.45, -5.3);
  sign('COLETA', '#e5303d', '#ffffff', 4, PICK_X, 4.2, -5.94);

  // Destino (loja do cliente)
  box(10, 3.8, 6.5, mats.wallWarm, DEST_X, 1.9, -9);
  box(10.6, 0.35, 7, mats.red, DEST_X, 3.98, -9);
  box(2.4, 2.8, 0.1, mats.door, DEST_X - 1.2, 1.4, -5.7);
  box(3.2, 1.6, 0.1, mats.glass, DEST_X + 2.4, 1.9, -5.7);
  const awning = box(10.2, 0.12, 1.4, mats.navy, DEST_X, 3.1, -5.1);
  awning.rotation.x = 0.2;
  sign('DESTINO', '#0f2a55', '#ffffff', 4, DEST_X, 3.6, -5.69);

  // Cenário de estrada: árvores e postes
  const trees: { x: number; z: number; s: number }[] = [];
  for (let x = -50; x <= 90; x += 3.2) {
    const near = (cx: number, w: number) => Math.abs(x - cx) < w;
    if (!near(BASE_X, 8) && !near(PICK_X, 9) && !near(DEST_X, 8))
      trees.push({
        x: x + rand() * 1.5,
        z: -6 - rand() * 4,
        s: 0.8 + rand() * 0.6,
      });
    trees.push({
      x: x + rand() * 2,
      z: 14 + rand() * 8,
      s: 0.8 + rand() * 0.7,
    });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.6, 8);
  trunkGeo.translate(0, 0.8, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.trunk, trees.length);
  const crowns = new THREE.InstancedMesh(crownGeo, mats.leaf, trees.length);
  const dummy = new THREE.Object3D();
  trees.forEach((t, i) => {
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, rand() * 3, 0);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, 2.2 * t.s, t.z);
    dummy.scale.set(t.s * 1.1, t.s * 1.4, t.s * 1.1);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  trunks.castShadow = crowns.castShadow = true;
  scene.add(trunks, crowns);
  for (let x = -40; x <= 85; x += 12) {
    cyl(0.06, 4, mats.steel, x, 2, ROAD_Z - 2.6);
    box(1, 0.08, 0.1, mats.steel, x + 0.45, 3.95, ROAD_Z - 2.6);
    box(0.3, 0.06, 0.2, mats.light, x + 0.9, 3.9, ROAD_Z - 2.6);
  }

  /* ---------- Caixas ---------- */
  const BOX = 0.62;
  const boxGeo = new THREE.BoxGeometry(BOX, BOX * 0.85, BOX);
  const makeBox = () => add(new THREE.Mesh(boxGeo, mats.box));
  const pallet = (x: number, z: number) => {
    box(1.5, 0.14, 1.2, mats.pallet, x, 0.07, z);
  };

  /* ---------- Caminhão baú ---------- */
  const BAU_L = 4.6;
  const BAU_X = -0.9; // centro do baú em relação ao caminhão
  const wheels: ThreeNS.Object3D[] = [];
  const truck = new THREE.Group();
  scene.add(truck);
  const wheel = (x: number, z: number, r = 0.46) => {
    const g = new THREE.Group();
    g.position.set(x, r, z);
    truck.add(g);
    const t = add(
      new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.34, 20), mats.tire),
      g,
    );
    t.rotation.x = Math.PI / 2;
    const hub = add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.36, 12),
        mats.steel,
      ),
      g,
    );
    hub.rotation.x = Math.PI / 2;
    wheels.push(g);
  };
  box(6.6, 0.28, 1.4, mats.dark, -0.3, 0.8, 0, truck);
  // cabine
  const cab = new THREE.Group();
  cab.position.set(2.45, 0, 0);
  truck.add(cab);
  box(1.5, 1.7, 2.2, mats.white, 0, 1.85, 0, cab);
  box(0.06, 0.7, 1.9, mats.glass, 0.76, 2.2, 0, cab);
  [-1, 1].forEach((s) =>
    box(0.8, 0.55, 0.04, mats.glass, 0.15, 2.25, s * 1.1, cab),
  );
  box(1.52, 0.18, 2.22, mats.red, 0, 1.15, 0, cab);
  box(0.12, 0.3, 2.0, mats.dark, 0.78, 1.15, 0, cab);
  [-0.7, 0.7].forEach((z) =>
    box(0.06, 0.16, 0.3, mats.light, 0.79, 1.45, z, cab),
  );
  // baú (lateral com marca, traseira aberta por portas)
  const bau = new THREE.Group();
  bau.position.set(BAU_X, 2.15, 0);
  truck.add(bau);
  const BAU_H = 2.4;
  const BAU_W = 2.3;
  box(BAU_L, 0.08, BAU_W, mats.white, 0, BAU_H / 2, 0, bau);
  box(BAU_L, 0.08, BAU_W, mats.white, 0, -BAU_H / 2 + 0.04, 0, bau);
  box(0.08, BAU_H, BAU_W, mats.white, BAU_L / 2, 0, 0, bau);
  [-1, 1].forEach((s) => {
    const side = box(
      BAU_L,
      BAU_H,
      0.06,
      [
        mats.white,
        mats.white,
        mats.white,
        mats.white,
        mats.bauSide,
        mats.white,
      ],
      0,
      0,
      s * (BAU_W / 2),
      bau,
    );
    if (s < 0) side.rotation.y = Math.PI;
  });
  const doors = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(-BAU_L / 2, 0, s * (BAU_W / 2));
    bau.add(hinge);
    box(
      0.06,
      BAU_H - 0.1,
      BAU_W / 2,
      mats.white,
      0,
      0,
      -s * (BAU_W / 4),
      hinge,
    );
    box(0.08, 0.2, BAU_W / 2, mats.red, -0.01, -0.55, -s * (BAU_W / 4), hinge);
    return { hinge, s };
  });
  [2.45, -1.6, -2.6].forEach((x) => [-1, 1].forEach((s) => wheel(x, s * 1.0)));

  const driveTruck = (x: number) => {
    const dx = x - truck.position.x;
    truck.position.set(x, 0, ROAD_Z);
    wheels.forEach((w) => {
      w.rotation.z -= dx / 0.46;
    });
  };
  const setDoors = (open: number) => {
    doors.forEach(({ hinge, s }) => {
      hinge.rotation.y = s * open * (Math.PI * 0.55);
    });
  };

  /* ---------- Empilhadeira ---------- */
  const forklift = new THREE.Group();
  scene.add(forklift);
  box(1.5, 0.8, 1.0, mats.yellow, -0.3, 0.7, 0, forklift);
  box(0.9, 0.08, 1.0, mats.dark, -0.45, 1.95, 0, forklift);
  [-1, 1].forEach((s) =>
    box(0.06, 1.2, 0.06, mats.dark, -0.8, 1.35, s * 0.45, forklift),
  );
  [
    [0.25, 0.32],
    [-0.75, 0.32],
  ].forEach(([x, r]) =>
    [-1, 1].forEach((s) => {
      const t = add(
        new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.2, 14), mats.tire),
        forklift,
      );
      t.rotation.x = Math.PI / 2;
      t.position.set(x, r, s * 0.5);
    }),
  );
  const mast = new THREE.Group();
  mast.position.set(0.55, 0, 0);
  forklift.add(mast);
  [-1, 1].forEach((s) =>
    box(0.08, 2.4, 0.08, mats.dark, 0, 1.2, s * 0.3, mast),
  );
  const carriage = new THREE.Group();
  mast.add(carriage);
  [-1, 1].forEach((s) =>
    box(0.9, 0.05, 0.1, mats.steel, 0.45, 0.1, s * 0.22, carriage),
  );

  /* ---------- Carga ---------- */
  const N_BOX = 6;
  // posições no pátio da coleta (dois paletes, três caixas cada)
  const pickSpots = Array.from({ length: N_BOX }, (_, i) => {
    const p = i < 3 ? 0 : 1;
    const k = i % 3;
    return V(
      PICK_X - 1.2 + p * 2.6 + (k === 2 ? 0 : (k - 0.5) * 0.66),
      0.14 + BOX * 0.425 + (k === 2 ? BOX * 0.85 : 0),
      -3.6,
    );
  });
  pallet(PICK_X - 1.2, -3.6);
  pallet(PICK_X + 1.4, -3.6);
  // posições dentro do baú (relativas ao caminhão)
  const truckSlots = Array.from({ length: N_BOX }, (_, i) =>
    V(
      BAU_X + 1.6 - Math.floor(i / 2) * 0.7,
      1.0 + BOX * 0.425 + 0.02,
      (i % 2 ? 1 : -1) * 0.4,
    ),
  );
  // entrega: palete diante da porta do destino
  const DEST_N = N_BOX;
  pallet(DEST_X - 1.2, -4.1);
  pallet(DEST_X + 0.5, -4.1);
  const destSpots = Array.from({ length: DEST_N }, (_, i) => {
    const p = i < 3 ? 0 : 1;
    const k = i % 3;
    return V(
      DEST_X - 1.2 + p * 1.7 + (k === 2 ? 0 : (k - 0.5) * 0.66),
      0.14 + BOX * 0.425 + (k === 2 ? BOX * 0.85 : 0),
      -4.1,
    );
  });
  const boxes = Array.from({ length: N_BOX }, () => makeBox());

  // arco de transporte de uma caixa
  const arcPos = (
    out: ThreeNS.Vector3,
    a: ThreeNS.Vector3,
    b: ThreeNS.Vector3,
    t: number,
    hgt: number,
  ) => {
    out.lerpVectors(a, b, t);
    out.y += Math.sin(t * Math.PI) * hgt;
    return out;
  };

  // Marcador de entrega concluída
  const check = new THREE.Group();
  scene.add(check);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.09, 12, 40),
    mats.green,
  );
  check.add(ring);
  const tickA = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.32, 0.1),
    mats.green,
  );
  tickA.position.set(-0.14, -0.06, 0);
  tickA.rotation.z = 0.8;
  const tickB = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.6, 0.1),
    mats.green,
  );
  tickB.position.set(0.1, 0.06, 0);
  tickB.rotation.z = -0.62;
  check.add(tickA, tickB);
  check.position.set(DEST_X - 0.4, 3.0, -4.1);

  /* ---------- Luz ---------- */
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x4d5a40, 1.1));
  const sun = new THREE.DirectionalLight(0xfff3df, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(HQ ? 2048 : 1024, HQ ? 2048 : 1024);
  const sc = sun.shadow.camera;
  sc.left = -16;
  sc.right = 16;
  sc.top = 16;
  sc.bottom = -16;
  sc.near = 1;
  sc.far = 60;
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  /* ---------- Tamanho ---------- */
  let narrow = false;
  const resize = () => {
    const w = stage.clientWidth;
    const hh = stage.clientHeight;
    if (!w || !hh) return;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    narrow = camera.aspect < 1;
    camera.fov = narrow ? 58 : 38;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  if (HQ) stage.addEventListener('pointermove', onMove);

  /* ---------- Câmera ---------- */
  type Shot = [number, number[], number[]] | [number, 'truck'];
  const TRUCK0 = BASE_X + 2;
  const TRUCK_PICK = PICK_X + 3.4; // traseira do baú alinhada com os paletes
  const TRUCK_DEST = DEST_X + 3.4;
  const SHOTS: Shot[] = [
    [0.0, [BASE_X - 9, 7, 13], [BASE_X + 1, 1.5, -2]],
    [0.06, 'truck'],
    [0.13, 'truck'],
    [0.18, [PICK_X - 8, 6.5, 11], [PICK_X + 1, 1.2, -2]],
    [0.24, [PICK_X - 7.5, 4.2, 6.5], [PICK_X + 0.5, 1.3, -1.6]],
    [0.44, [PICK_X - 6.5, 4.6, 7.5], [PICK_X + 1.2, 1.4, -1]],
    [0.5, 'truck'],
    [0.62, 'truck'],
    [0.68, [DEST_X - 10, 6, 12], [DEST_X + 1, 1.3, -2]],
    [0.76, [DEST_X - 7, 4.2, 7], [DEST_X + 0.6, 1.3, -2.2]],
    [0.92, [DEST_X - 6.5, 4.6, 7.5], [DEST_X + 0.5, 1.5, -2.6]],
    [1.0, [DEST_X - 9, 7.5, 12], [DEST_X + 0.5, 1.6, -3.5]],
  ];
  const resolveShot = (s: Shot): [number[], number[]] => {
    if (s[1] === 'truck') {
      const x = truck.position.x;
      return [
        [x - 8.5, 5.2, 10],
        [x + 0.5, 1.4, ROAD_Z],
      ];
    }
    return [s[1], (s as [number, number[], number[]])[2]];
  };
  const camPos = new THREE.Vector3();
  const camTgt = new THREE.Vector3();
  const placeCamera = (p: number) => {
    let i = 1;
    while (i < SHOTS.length - 1 && p > SHOTS[i][0]) i++;
    const A = SHOTS[i - 1];
    const B = SHOTS[i];
    const t = smooth(clamp((p - A[0]) / (B[0] - A[0] || 1), 0, 1));
    const [aPos, aTgt] = resolveShot(A);
    const [bPos, bTgt] = resolveShot(B);
    camPos.set(
      lerp(aPos[0], bPos[0], t),
      lerp(aPos[1], bPos[1], t),
      lerp(aPos[2], bPos[2], t),
    );
    camTgt.set(
      lerp(aTgt[0], bTgt[0], t),
      lerp(aTgt[1], bTgt[1], t),
      lerp(aTgt[2], bTgt[2], t),
    );
    if (narrow) {
      const dir = camPos.clone().sub(camTgt).multiplyScalar(1.45);
      camPos.copy(camTgt).add(dir);
    }
    camera.position.set(
      camPos.x + pointer.x * 0.7,
      camPos.y - pointer.y * 0.4,
      camPos.z,
    );
    camera.lookAt(camTgt);
    sun.position.set(camTgt.x + 8, 18, camTgt.z + 10);
    sun.target.position.copy(camTgt);
  };

  /* ---------- Etiquetas ---------- */
  const tmp = new THREE.Vector3();
  const label = (key: string, on: boolean, x: number, y: number, z: number) => {
    const el = labels[key];
    if (!el) return;
    el.classList.toggle('is-on', on);
    if (!on) return;
    tmp.set(x, y, z).project(camera);
    if (tmp.z > 1) {
      el.classList.remove('is-on');
      return;
    }
    const w = stage.clientWidth;
    const hh = stage.clientHeight;
    el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * hh - 14).toFixed(1)}px) translate(-50%, -100%)`;
  };

  /* ---------- Quadro a quadro ---------- */
  let shown = h.reduceMotion ? h.getProgress() : 0;
  let visible = true;
  let raf = 0;
  let last = performance.now();
  const v = new THREE.Vector3();
  const base = new THREE.Vector3();
  const LOAD0 = 0.24;
  const LOAD_STEP = 0.032;
  const UNLOAD0 = 0.76;
  const UNLOAD_STEP = 0.024;

  const frame = (now: number) => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const target = h.getProgress();
    shown += (target - shown) * (h.reduceMotion ? 1 : Math.min(1, dt * 4));
    if (Math.abs(target - shown) < 0.0003) shown = target;
    const P = shown;
    h.onProgress(P);

    // 1-2. sai da base e chega à coleta
    const toPick = smooth(range(P, 0.03, 0.17));
    const toDest = smooth(range(P, 0.5, 0.72));
    driveTruck(
      lerp(TRUCK0, TRUCK_PICK, toPick) + (TRUCK_DEST - TRUCK_PICK) * toDest,
    );
    setDoors(
      smooth(range(P, 0.19, 0.23)) * (1 - smooth(range(P, 0.45, 0.49))) +
        smooth(range(P, 0.72, 0.75)) * (1 - smooth(range(P, 0.92, 0.95))),
    );

    // 3. carregamento e 5. descarga
    let liftTarget: ThreeNS.Vector3 | null = null;
    let liftT = 0;
    const rear = V(
      truck.position.x + BAU_X - BAU_L / 2 - 0.5,
      1.0 + BOX * 0.425 + 0.02,
      ROAD_Z,
    );
    // pátio -> porta traseira (arco) -> posição no baú (reta), e o inverso na descarga
    const viaRear = (
      out: ThreeNS.Vector3,
      spot: ThreeNS.Vector3,
      slot: ThreeNS.Vector3,
      t: number,
    ) => {
      if (t < 0.65) return arcPos(out, spot, rear, t / 0.65, 1.0);
      return out.lerpVectors(rear, slot, (t - 0.65) / 0.35);
    };
    boxes.forEach((b, i) => {
      const loadT = smooth(
        range(P, LOAD0 + i * LOAD_STEP, LOAD0 + (i + 1) * LOAD_STEP - 0.004),
      );
      const u = N_BOX - 1 - i; // descarrega primeiro a caixa mais perto da porta
      const unloadT = smooth(
        range(
          P,
          UNLOAD0 + u * UNLOAD_STEP,
          UNLOAD0 + (u + 1) * UNLOAD_STEP - 0.003,
        ),
      );
      const slot = truckSlots[i].clone().add(truck.position);
      if (unloadT > 0) {
        viaRear(v, destSpots[u], slot, 1 - unloadT);
        if (unloadT < 1) {
          liftTarget = v.clone();
          liftT = unloadT;
        }
      } else if (loadT >= 1) {
        v.copy(slot);
      } else {
        viaRear(v, pickSpots[i], slot, loadT);
        if (loadT > 0) {
          liftTarget = v.clone();
          liftT = loadT;
        }
      }
      b.position.copy(v);
    });

    // empilhadeira acompanha a caixa da vez
    const atDest = P > 0.6;
    const parkX = atDest ? DEST_X + 4.5 : PICK_X - 5.5;
    if (liftTarget) {
      const lt = liftTarget as ThreeNS.Vector3;
      forklift.position.set(lt.x - 1.4, 0, lt.z - 0.1);
      carriage.position.y = Math.sin(liftT * Math.PI) * 0.6 + lt.y - 0.6;
    } else {
      forklift.position.set(parkX, 0, -3.3);
      carriage.position.y = 0;
    }
    forklift.rotation.y = 0;

    // 6. confirmação
    const done = smooth(range(P, 0.93, 0.98));
    check.visible = done > 0.01;
    check.scale.setScalar(Math.max(done, 0.01));
    check.rotation.y = now / 900;

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
    placeCamera(P);
    base.copy(truck.position);
    label('base', P < 0.07, BASE_X - 2.2, 4.6, -5.4);
    label('pickup', P > 0.12 && P < 0.24, PICK_X, 5.6, -6);
    label('load', P > 0.25 && P < 0.46, base.x + BAU_X, 4.2, ROAD_Z);
    label('route', P > 0.51 && P < 0.68, base.x + BAU_X, 4.2, ROAD_Z);
    label('dest', P > 0.69 && P < 0.78, DEST_X, 4.8, -5.7);
    label('done', P > 0.95, DEST_X - 0.4, 3.9, -4.1);

    renderer.render(scene, camera);
  };

  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    { rootMargin: '80px' },
  );
  io.observe(stage);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    stage.removeEventListener('pointermove', onMove);
    renderer.dispose();
  };
}

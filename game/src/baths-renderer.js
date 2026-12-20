// baths-renderer.js — First-person Three.js renderer for the flooded Vesper Baths.
// Renders glazed teal-black tiles, Fresnel-feathered volumetric lamp cone, glowing light pools,
// fake water reflections, sculpted bone-white Poolkeeper, winged moths, live arcs & lift doors.

import * as THREE from 'three';
import { TILE, TILE_SIZE, WALL_HEIGHT } from './vesper-baths.js';

const stdMat = (color, roughness = 0.5, metalness = 0.15, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const basicMat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

function makeTex(size, drawFn, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawFn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildTextures() {
  const wallTex = makeTex(256, (ctx, s) => {
    ctx.fillStyle = '#091920';
    ctx.fillRect(0, 0, s, s);
    const rw = s / 4, rh = s / 8;
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= 4; c++) {
        const v = 24 + ((r * 19 + c * 37) & 19);
        ctx.fillStyle = `rgb(${v},${v + 40},${v + 50})`;
        ctx.fillRect(c * rw + off + 3, r * rh + 3, rw - 6, rh - 6);
        ctx.fillStyle = 'rgba(195,245,250,0.16)';
        ctx.fillRect(c * rw + off + 4, r * rh + 4, rw - 8, 4);
      }
    }
    const g = ctx.createLinearGradient(0, s * 0.56, 0, s);
    g.addColorStop(0, 'rgba(4,12,16,0)');
    g.addColorStop(1, 'rgba(3,10,14,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, s * 0.56, s, s * 0.44);
    ctx.fillStyle = 'rgba(218,166,82,0.56)';
    ctx.fillRect(0, 14, s, 7);
    ctx.fillStyle = 'rgba(18,34,40,0.52)';
    for (let x = 24; x < s; x += 64) ctx.fillRect(x, 22, 6, s * 0.52);
  });

  const floorTex = makeTex(256, (ctx, s) => {
    ctx.fillStyle = '#0b1e25';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) {
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = ((x / 32 + y / 32) % 2 === 0) ? '#183a44' : '#0e252d';
        ctx.fillRect(x + 2, y + 2, 28, 28);
      }
    }
  }, 14, 14);

  const faceTex = makeTex(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s * 0.5, s * 0.44, 18, s * 0.5, s * 0.5, s * 0.54);
    g.addColorStop(0, '#fffcf5'); g.addColorStop(0.76, '#eee6d6'); g.addColorStop(1, '#acb6b5');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#050b0e';
    ctx.beginPath();
    ctx.ellipse(s * 0.36, s * 0.43, 20, 32, -0.06, 0, Math.PI * 2);
    ctx.ellipse(s * 0.64, s * 0.43, 20, 32, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(12,20,24,0.34)';
    ctx.beginPath();
    ctx.ellipse(s * 0.5, s * 0.67, 8, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,28,32,0.76)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(s * 0.65, s * 0.12); ctx.lineTo(s * 0.6, s * 0.32); ctx.lineTo(s * 0.68, s * 0.56); ctx.lineTo(s * 0.61, s * 0.84);
    ctx.stroke();
  });

  const glowTex = makeTex(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.28, 'rgba(255,244,214,0.85)');
    g.addColorStop(0.62, 'rgba(255,204,116,0.28)'); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

  const mothTex = makeTex(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = '#ffe5a8';
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.44); ctx.quadraticCurveTo(s * 0.12, s * 0.08, s * 0.06, s * 0.42); ctx.quadraticCurveTo(s * 0.18, s * 0.72, s * 0.46, s * 0.58);
    ctx.moveTo(s * 0.5, s * 0.44); ctx.quadraticCurveTo(s * 0.88, s * 0.08, s * 0.94, s * 0.42); ctx.quadraticCurveTo(s * 0.82, s * 0.72, s * 0.54, s * 0.58);
    ctx.fill();
    ctx.fillStyle = '#5c401a';
    ctx.fillRect(s * 0.47, s * 0.34, s * 0.06, s * 0.34);
  });
  mothTex.wrapS = mothTex.wrapT = THREE.ClampToEdgeWrapping;

  const rippleTex = makeTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(170,215,224,0.45)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2); ctx.stroke();
  });

  const dawnTex = makeTex(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0.0, '#2a4654');
    g.addColorStop(0.32, '#8b6e4e');
    g.addColorStop(0.65, '#f4b558');
    g.addColorStop(1.0, '#fff4cf');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const rg = ctx.createRadialGradient(s * 0.5, s * 0.62, 10, s * 0.5, s * 0.62, s * 0.52);
    rg.addColorStop(0, 'rgba(255,250,224,0.95)');
    rg.addColorStop(0.55, 'rgba(255,198,98,0.45)');
    rg.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, s, s);
  });
  dawnTex.wrapS = dawnTex.wrapT = THREE.ClampToEdgeWrapping;

  return { wallTex, floorTex, faceTex, glowTex, mothTex, rippleTex, dawnTex };
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addGlow(parent, map, color, size, opacity, x = 0, y = 0, z = 0) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.position.set(x, y, z); sp.scale.set(size, size, 1);
  parent.add(sp);
  return sp;
}

function addReflect(parent, map, color, size, opacity, x = 0, y = 0, z = 0) {
  return addMesh(parent, new THREE.PlaneGeometry(size, size), basicMat(color, { map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }), x, y, z, -Math.PI * 0.5);
}

function buildVolumetricConeMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xffc96b) }, uOpacity: { value: 0.34 } },
    vertexShader: `varying vec3 vN;varying vec3 vV;varying vec2 vUv;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.0);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 uColor;uniform float uOpacity;varying vec3 vN;varying vec3 vV;varying vec2 vUv;void main(){float rim=pow(abs(dot(normalize(vN),normalize(vV))),2.3);float fade=smoothstep(0.0,0.26,vUv.y)*smoothstep(1.0,0.14,vUv.y);gl_FragColor=vec4(uColor,rim*fade*uOpacity);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

function buildPoolkeeperRig(faceTex) {
  const root = new THREE.Group();
  const cloakMat = stdMat(0x0c1920, 0.34, 0.28);
  const boneMat = stdMat(0xf8f3e8, 0.2, 0.05, { emissive: 0x5c564a, emissiveIntensity: 0.72 });
  const faceMat = stdMat(0xffffff, 0.18, 0.04, { map: faceTex, emissive: 0x6b6355, emissiveIntensity: 0.7 });

  addMesh(root, new THREE.CylinderGeometry(0.18, 0.34, 2.02, 10), cloakMat, 0, 0.92, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addMesh(root, new THREE.BoxGeometry(0.19, 1.25, 0.06), cloakMat, Math.cos(a) * 0.28, 0.56, Math.sin(a) * 0.28, 0.06, -a);
  }
  addMesh(root, new THREE.BoxGeometry(0.7, 0.23, 0.27), cloakMat, 0, 1.94, 0.03);
  addMesh(root, new THREE.CylinderGeometry(0.065, 0.09, 0.3, 8), boneMat, 0, 2.14, 0.08, 0.18);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.38, 0.15);
  addMesh(headPivot, new THREE.SphereGeometry(0.24, 16, 14), faceMat, 0, 0, 0.02, 0, -Math.PI * 0.5).scale.set(0.84, 1.28, 0.84);
  addMesh(headPivot, new THREE.ConeGeometry(0.24, 0.56, 8), cloakMat, 0, -0.04, -0.15, -0.32).scale.set(1, 1, 0.7);
  root.add(headPivot);

  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.38, 1.96, 0.04);
    addMesh(shoulder, new THREE.CylinderGeometry(0.058, 0.05, 0.68, 8), cloakMat, 0, -0.33, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.66;
    addMesh(elbow, new THREE.CylinderGeometry(0.046, 0.036, 0.76, 8), boneMat, 0, -0.36, 0);
    const hand = new THREE.Group();
    hand.position.y = -0.74;
    addMesh(hand, new THREE.BoxGeometry(0.12, 0.18, 0.046), boneMat);
    for (let f = -1.5; f <= 1.5; f += 1) addMesh(hand, new THREE.CylinderGeometry(0.013, 0.008, 0.27, 5), boneMat, f * 0.036, -0.2, 0.014, 0.14, 0, f * 0.17);
    elbow.add(hand); shoulder.add(elbow); root.add(shoulder);
    return { shoulder, elbow, hand };
  };
  return { root, headPivot, leftArm: buildArm(-1), rightArm: buildArm(1) };
}

function buildViewLamp() {
  const group = new THREE.Group();
  const brass = stdMat(0xc29450, 0.32, 0.78), iron = stdMat(0x16242a, 0.48, 0.65), lensMat = basicMat(0xffd584);
  addMesh(group, new THREE.CylinderGeometry(0.045, 0.052, 0.26, 16), iron, 0, 0, 0, Math.PI * 0.5);
  addMesh(group, new THREE.CylinderGeometry(0.062, 0.049, 0.068, 16), brass, 0, 0, -0.14, Math.PI * 0.5);
  addMesh(group, new THREE.TorusGeometry(0.056, 0.008, 8, 16), brass, 0, 0, -0.175);
  addMesh(group, new THREE.CircleGeometry(0.054, 16), lensMat, 0, 0, -0.173, 0, Math.PI);
  const crankPivot = new THREE.Group();
  crankPivot.position.set(0.056, -0.008, 0.02);
  addMesh(crankPivot, new THREE.BoxGeometry(0.012, 0.075, 0.014), brass, 0, -0.032, 0);
  addMesh(crankPivot, new THREE.CylinderGeometry(0.012, 0.012, 0.042, 8), brass, 0.02, -0.065, 0, 0, 0, Math.PI * 0.5);
  group.add(crankPivot);
  group.position.set(0.38, -0.29, -0.54); group.rotation.set(0.04, 0.14, 0);
  return { group, crankPivot, lensMat };
}

export function createBathsRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x061318);
  scene.fog = new THREE.FogExp2(0x061318, 0.035);
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 75);
  scene.add(camera);

  const tex = buildTextures();
  scene.add(new THREE.HemisphereLight(0x45899c, 0x0b1f27, 1.12));
  const skylight = new THREE.DirectionalLight(0x62acc0, 0.44);
  skylight.position.set(6, 16, 8);
  scene.add(skylight);

  const spotLight = new THREE.SpotLight(0xffbe55, 14.5, 34, 0.44, 0.64, 1.05);
  spotLight.position.set(0.18, -0.1, -0.16);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -0.03, -10);
  camera.add(spotLight, spotTarget);
  spotLight.target = spotTarget;

  const coneGeo = new THREE.ConeGeometry(2.15, 11.5, 28, 1, true);
  coneGeo.translate(0, -5.75, 0); coneGeo.rotateX(Math.PI * 0.5);
  const beamConeMat = buildVolumetricConeMat();
  const beamCone = addMesh(camera, coneGeo, beamConeMat, 0.24, -0.2, -0.45);
  const viewLamp = buildViewLamp();
  camera.add(viewLamp.group);

  const lampPoolLight = new THREE.PointLight(0xffc360, 7.6, 14, 1.22);
  const accentLight = new THREE.PointLight(0xe63946, 4.4, 15, 1.28);
  scene.add(lampPoolLight, accentLight);
  const lampPoolSprite = addGlow(scene, tex.glowTex, 0xffd585, 4.4, 0.94);
  const lampReflect = addReflect(scene, tex.glowTex, 0xffbe55, 5.6, 0.68);
  const keeperRig = buildPoolkeeperRig(tex.faceTex);
  scene.add(keeperRig.root);
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  let wingState = null;
  const dummy = new THREE.Object3D();

  function disposeGroup(group) {
    while (group.children.length) {
      const ch = group.children[0];
      group.remove(ch);
      ch.traverse?.((n) => {
        n.geometry?.dispose();
        if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
        else n.material?.dispose();
      });
    }
  }

  function makeInstanced(geo, mat, list, placeFn) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((item, i) => {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      placeFn(item, dummy, i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    worldGroup.add(im);
    return im;
  }

  function loadWing(baths, nightConfig) {
    disposeGroup(worldGroup);
    scene.fog.density = nightConfig.haunting.id === 'steam_surge' ? 0.058 : 0.034;

    const span = baths.size * TILE_SIZE;
    const wallMat = stdMat(0x8cbcc6, 0.48, 0.18, { map: tex.wallTex });
    const pillarMat = stdMat(0x9ecbd4, 0.4, 0.2, { map: tex.wallTex });
    const curbMat = stdMat(0x2f5560, 0.48, 0.16), pipeMat = stdMat(0x4b5c60, 0.44, 0.68);
    const brassMat = stdMat(0xc2924a, 0.36, 0.76), glassMat = stdMat(0xb2e6ec, 0.12, 0.75, { emissive: 0x21444c });

    const walls = [], pillars = [], walkways = [], lintels = [], pipes = [], rails = [];
    for (let gz = 0; gz < baths.size; gz++) {
      for (let gx = 0; gx < baths.size; gx++) {
        const t = baths.getTile(gx, gz), pos = baths.tileCenter(gx, gz);
        if (t === TILE.WALL) walls.push(pos);
        else if (t === TILE.PILLAR) pillars.push(pos);
        else {
          if (t === TILE.WALKWAY || t === TILE.GLASS || t === TILE.LIFT) {
            walkways.push({ pos, glass: t === TILE.GLASS });
            if (baths.getTile(gx, gz - 1) === TILE.WATER && (gx + gz) % 2 === 0) rails.push({ x: pos.x, z: pos.z - TILE_SIZE * 0.44 });
          }
          if ((gx + gz) % 4 === 0) pipes.push({ x: pos.x, z: pos.z, ry: (gz % 2) * Math.PI * 0.5 });
          const lr = (baths.getTile(gx - 1, gz) === TILE.WALL || baths.getTile(gx - 1, gz) === TILE.PILLAR) && (baths.getTile(gx + 1, gz) === TILE.WALL || baths.getTile(gx + 1, gz) === TILE.PILLAR);
          const fb = (baths.getTile(gx, gz - 1) === TILE.WALL || baths.getTile(gx, gz - 1) === TILE.PILLAR) && (baths.getTile(gx, gz + 1) === TILE.WALL || baths.getTile(gx, gz + 1) === TILE.PILLAR);
          if (lr && !fb) lintels.push({ x: pos.x, z: pos.z, ry: 0 });
          else if (fb && !lr) lintels.push({ x: pos.x, z: pos.z, ry: Math.PI * 0.5 });
        }
      }
    }

    const curbH = baths.waterY + 0.14;
    makeInstanced(new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, TILE_SIZE), wallMat, walls, (p, d) => d.position.set(p.x, WALL_HEIGHT * 0.5, p.z));
    makeInstanced(new THREE.BoxGeometry(TILE_SIZE * 0.52, WALL_HEIGHT, TILE_SIZE * 0.52), pillarMat, pillars, (p, d) => d.position.set(p.x, WALL_HEIGHT * 0.5, p.z));
    makeInstanced(new THREE.BoxGeometry(TILE_SIZE, 0.96, TILE_SIZE * 0.58), pillarMat, lintels, (l, d) => { d.position.set(l.x, WALL_HEIGHT - 0.48, l.z); d.rotation.y = l.ry; });
    makeInstanced(new THREE.BoxGeometry(TILE_SIZE * 0.96, curbH, TILE_SIZE * 0.96), curbMat, walkways, (w, d) => d.position.set(w.pos.x, curbH * 0.5, w.pos.z));
    makeInstanced(new THREE.CylinderGeometry(0.08, 0.08, TILE_SIZE * 1.6, 8), pipeMat, pipes, (p, d) => { d.position.set(p.x, WALL_HEIGHT - 0.24, p.z); d.rotation.set(0, p.ry, Math.PI * 0.5); });
    makeInstanced(new THREE.BoxGeometry(TILE_SIZE * 0.72, 0.055, 0.055), brassMat, rails, (r, d) => d.position.set(r.x, curbH + 0.62, r.z));

    const shards = [];
    for (const w of walkways) if (w.glass) for (let k = 0; k < 5; k++) shards.push({ x: w.pos.x + Math.cos(k * 1.3) * 0.7, z: w.pos.z + Math.sin(k * 1.3) * 0.7, a: k * 1.7 });
    makeInstanced(new THREE.ConeGeometry(0.15, 0.05, 3), glassMat, shards, (s, d) => { d.position.set(s.x, curbH + 0.03, s.z); d.rotation.set(0.1, s.a, 0.08); });

    addMesh(worldGroup, new THREE.PlaneGeometry(span, span), stdMat(0xffffff, 0.75, 0.12, { map: tex.floorTex }), 0, 0, 0, -Math.PI * 0.5);
    addMesh(worldGroup, new THREE.PlaneGeometry(span, span), stdMat(0x09242e, 0.08, 0.68, { transparent: true, opacity: 0.84 }), 0, baths.waterY, 0, -Math.PI * 0.5);
    addMesh(worldGroup, new THREE.PlaneGeometry(span, span), stdMat(0x0b1c23, 0.88, 0.1), 0, WALL_HEIGHT, 0, Math.PI * 0.5);

    const breakerNodes = baths.breakers.map((br) => {
      const grp = new THREE.Group(); grp.position.set(br.x, 0, br.z);
      addMesh(grp, new THREE.BoxGeometry(0.66, 1.88, 0.4), pipeMat, 0, 0.94, 0);
      addMesh(grp, new THREE.BoxGeometry(0.52, 0.74, 0.44), curbMat, 0, 1.32, 0);
      const bulbMat = basicMat(0xe64848);
      addMesh(grp, new THREE.SphereGeometry(0.11, 10, 8), bulbMat, 0, 1.88, 0.15);
      const halo = addGlow(grp, tex.glowTex, 0xff5a36, 1.5, 0.75, 0, 1.88, 0.2);
      const refl = addReflect(grp, tex.glowTex, 0xff5a36, 2.8, 0.36, 0, baths.waterY + 0.03, 0);
      worldGroup.add(grp);
      return { br, bulbMat, halo, refl };
    });

    const emColor = nightConfig.haunting.id === 'red_emergency' ? 0xe63946 : 0xf04850;
    const emergencyNodes = baths.emergencies.map((em) => {
      const grp = new THREE.Group(); grp.position.set(em.x, 0, em.z);
      addMesh(grp, new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), pipeMat, 0, WALL_HEIGHT - 0.5, 0);
      const bulbMat = basicMat(emColor);
      addMesh(grp, new THREE.SphereGeometry(0.16, 10, 8), bulbMat, 0, WALL_HEIGHT - 1.02, 0);
      const halo = addGlow(grp, tex.glowTex, emColor, 2.5, em.lit ? 0.88 : 0, 0, WALL_HEIGHT - 1.02, 0);
      const refl = addReflect(grp, tex.glowTex, emColor, 4.4, em.lit ? 0.52 : 0, 0, baths.waterY + 0.025, 0);
      worldGroup.add(grp);
      return { em, bulbMat, halo, refl };
    });

    const arcMat = new THREE.LineBasicMaterial({ color: 0x8ef9ff, transparent: true, opacity: 0.96 });
    const liveNodes = baths.liveTiles.map((lt) => {
      const grp = new THREE.Group(); grp.position.set(lt.x, 0, lt.z);
      const wy = baths.waterY;
      const pts = [new THREE.Vector3(-0.22, WALL_HEIGHT, 0), new THREE.Vector3(-0.08, WALL_HEIGHT * 0.55, 0.14), new THREE.Vector3(0.08, wy + 0.38, 0.05), new THREE.Vector3(0.14, wy + 0.03, 0)];
      addMesh(grp, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.034, 6, false), stdMat(0x0b1215, 0.35, 0.2));
      const bolts = [
        0.14, wy + 0.18, 0, 0.28, wy + 0.32, 0.1, 0.28, wy + 0.32, 0.1, 0.44, wy + 0.12, 0.2, 0.44, wy + 0.12, 0.2, 0.62, wy + 0.05, 0.16,
        0.14, wy + 0.18, 0, -0.02, wy + 0.28, 0.16, -0.02, wy + 0.28, 0.16, -0.2, wy + 0.09, 0.28, -0.2, wy + 0.09, 0.28, -0.36, wy + 0.04, 0.2,
        0.14, wy + 0.18, 0, 0.06, wy + 0.34, -0.14, 0.06, wy + 0.34, -0.14, 0.22, wy + 0.06, -0.28,
      ];
      const arcGeo = new THREE.BufferGeometry();
      arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(bolts, 3));
      const arcLines = new THREE.LineSegments(arcGeo, arcMat);
      grp.add(arcLines);
      const arcSprite = addGlow(grp, tex.glowTex, 0x9cfcff, 1.85, 0.96, 0.14, wy + 0.18, 0);
      const waterHalo = addReflect(grp, tex.glowTex, 0x52eeff, 3.0, 0.62, 0.1, wy + 0.04, 0);
      worldGroup.add(grp);
      return { lt, arcLines, arcSprite, waterHalo };
    });

    baths.valves.forEach((v) => {
      const grp = new THREE.Group(); grp.position.set(v.x, 0, v.z);
      addMesh(grp, new THREE.CylinderGeometry(0.08, 0.08, WALL_HEIGHT, 8), pipeMat, 0, WALL_HEIGHT * 0.5, 0);
      addMesh(grp, new THREE.TorusGeometry(0.24, 0.036, 8, 16), brassMat, 0, 1.38, 0.14);
      worldGroup.add(grp);
    });

    const mothMat = basicMat(0xffdf8c, { map: tex.mothTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const collectMoths = baths.moths.map((m) => {
      const grp = new THREE.Group(); grp.position.set(m.x, m.y, m.z);
      const wing = addMesh(grp, new THREE.PlaneGeometry(0.46, 0.34), mothMat);
      worldGroup.add(grp);
      return { m, grp, wing };
    });

    // Service Lift: heavy riveted iron double doors, golden dawn shaft & clutching porcelain hand.
    const liftGrp = new THREE.Group(); liftGrp.position.set(baths.lift.x, 0, baths.lift.z);
    const doorMat = stdMat(0x1a2b33, 0.4, 0.74);
    addMesh(liftGrp, new THREE.BoxGeometry(2.9, 0.5, 0.48), brassMat, 0, 3.12, 1.0);
    addMesh(liftGrp, new THREE.BoxGeometry(0.36, 3.2, 0.54), pipeMat, -1.38, 1.6, 1.0);
    addMesh(liftGrp, new THREE.BoxGeometry(0.36, 3.2, 0.54), pipeMat, 1.38, 1.6, 1.0);
    const leftDoor = addMesh(liftGrp, new THREE.BoxGeometry(1.26, 3.06, 0.18), doorMat, -0.63, 1.52, 1.0);
    const rightDoor = addMesh(liftGrp, new THREE.BoxGeometry(1.26, 3.06, 0.18), doorMat, 0.63, 1.52, 1.0);
    for (const door of [leftDoor, rightDoor]) {
      for (const ry of [-0.85, 0, 0.85]) addMesh(door, new THREE.BoxGeometry(1.22, 0.09, 0.24), brassMat, 0, ry, 0);
      addMesh(door, new THREE.BoxGeometry(0.09, 2.98, 0.24), brassMat, door === leftDoor ? 0.59 : -0.59, 0, 0);
    }
    const liftBeaconMat = basicMat(0xe63946);
    addMesh(liftGrp, new THREE.SphereGeometry(0.14, 10, 8), liftBeaconMat, 0, 3.38, 1.15);
    const dawnGlowMat = basicMat(0xffffff, { map: tex.dawnTex, transparent: true, opacity: 0 });
    addMesh(liftGrp, new THREE.PlaneGeometry(5.8, 4.8), dawnGlowMat, 0, 2.0, 3.1, 0, Math.PI);
    const dawnHalo = addGlow(liftGrp, tex.glowTex, 0xffcc6b, 5.2, 0, 0, 1.85, 2.55);
    const dawnFloor = addReflect(liftGrp, tex.glowTex, 0xffc864, 4.4, 0, 0, baths.waterY + 0.18, 0.25);

    // Sculpted bone-white porcelain hand & curled fingers gripping the closing lift door edge!
    const gripMat = stdMat(0xf8f3e8, 0.22, 0.05, { emissive: 0x5c5344, emissiveIntensity: 0.72 });
    const gripHand = new THREE.Group();
    gripHand.visible = false;
    gripHand.position.set(0.58, 0.02, -0.02);
    addMesh(gripHand, new THREE.BoxGeometry(0.11, 0.2, 0.18), gripMat, 0.03, 0, 0.01);
    for (let f = 0; f < 4; f++) {
      const fy = 0.072 - f * 0.048;
      addMesh(gripHand, new THREE.CylinderGeometry(0.014, 0.01, 0.2, 6), gripMat, -0.04, fy, -0.08, 0.08, 0, Math.PI * 0.5 + (f - 1.5) * 0.05);
      addMesh(gripHand, new THREE.CylinderGeometry(0.011, 0.006, 0.12, 5), gripMat, -0.14, fy - 0.005, -0.1, 0, 0.35, Math.PI * 0.42);
    }
    addMesh(gripHand, new THREE.CylinderGeometry(0.015, 0.01, 0.15, 6), gripMat, -0.01, 0.11, -0.05, 0.18, 0, Math.PI * 0.28);
    leftDoor.add(gripHand);
    worldGroup.add(liftGrp);

    const mothCount = nightConfig.haunting.id === 'moth_swarm' ? 170 : 105;
    const ambMoths = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.17), mothMat, mothCount);
    const ambData = Array.from({ length: mothCount }, (_, i) => ({ angle: (i / mothCount) * Math.PI * 2, rad: 0.38 + (i % 13) * 0.22, yOff: -0.65 + ((i * 7) % 15) * 0.11, speed: 1.3 + (i % 7) * 0.34 }));
    worldGroup.add(ambMoths);

    const steamSprites = Array.from({ length: nightConfig.haunting.id === 'steam_surge' ? 24 : 12 }, (_, i) => {
      const sp = addGlow(worldGroup, tex.glowTex, 0x457d8a, 3.8, nightConfig.haunting.id === 'steam_surge' ? 0.2 : 0.1, ((i * 19) % 11 - 5) * TILE_SIZE, baths.waterY + 1.1 + (i % 3) * 0.45, ((i * 13) % 11 - 5) * TILE_SIZE);
      sp.scale.set(4.0, 2.3, 1);
      return { sp, baseY: sp.position.y, phase: i * 0.9 };
    });

    const ripples = Array.from({ length: 6 }, (_, i) => ({
      mesh: addMesh(worldGroup, new THREE.PlaneGeometry(1, 1), basicMat(0xffffff, { map: tex.rippleTex, transparent: true, opacity: 0.14, depthWrite: false }), 0, baths.waterY + 0.028, 0, -Math.PI * 0.5),
      age: i * 0.4, maxAge: 2.4, x: 0, z: 0,
    }));

    const flareVisuals = Array.from({ length: 6 }, () => {
      const grp = new THREE.Group(); grp.visible = false;
      addMesh(grp, new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6), basicMat(0xffa66e), 0, 0, 0, 0, 0, Math.PI * 0.5);
      const glow = addGlow(grp, tex.glowTex, 0xff773d, 2.4, 0.94);
      const refl = addReflect(grp, tex.glowTex, 0xff6e38, 4.4, 0.56, 0, -0.02, 0);
      worldGroup.add(grp);
      return { grp, glow, refl };
    });

    wingState = { baths, nightConfig, breakerNodes, emergencyNodes, liveNodes, collectMoths, leftDoor, rightDoor, liftBeaconMat, dawnGlowMat, dawnHalo, dawnFloor, gripHand, ambMoths, ambData, steamSprites, ripples, flareVisuals };
  }

  function renderFrame(state, timeSec) {
    if (!wingState) return;
    const { player, keeper, registry, baths, nightConfig, mode, escapeStage } = state;

    if (escapeStage) {
      camera.position.set(escapeStage.camX, escapeStage.camY, escapeStage.camZ);
      camera.rotation.order = 'YXZ'; camera.rotation.set(escapeStage.pitch, escapeStage.yaw, 0);
      viewLamp.group.visible = beamCone.visible = lampPoolSprite.visible = lampReflect.visible = false;
      spotLight.intensity = 1.6;
      lampPoolLight.color.setHex(0xffe096); lampPoolLight.intensity = 8.2; lampPoolLight.position.set(baths.lift.x, 1.85, baths.lift.z + 1.55);
      accentLight.color.setHex(0xffd47a); accentLight.intensity = 7.2; accentLight.position.set(baths.lift.x + 0.1, 1.7, baths.lift.z + 0.35);
    } else {
      const bob = Math.sin(player.bobPhase) * (player.sprinting ? 0.05 : 0.022);
      camera.position.set(player.x, player.y + bob, player.z);
      camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, Math.cos(player.bobPhase * 0.5) * 0.01);
      viewLamp.group.visible = mode === 'play';
      viewLamp.group.position.set(0.38 + Math.cos(player.bobPhase * 0.5) * 0.01, -0.29 + Math.abs(bob) * 0.4, -0.54);
      viewLamp.crankPivot.rotation.x = player.crankAngle;
      viewLamp.lensMat.color.setHex(player.lampOn ? nightConfig.lens.color : 0x243438);

      const lampPool = registry.pools.find((p) => p.id === registry.lampPoolId);
      const lampOn = Boolean(lampPool?.active);
      const bright = lampOn ? (lampPool.effectiveBrightness ?? lampPool.brightness) : 0;
      spotLight.color.setHex(nightConfig.lens.color); spotLight.angle = nightConfig.lens.spotAngle; spotLight.distance = nightConfig.lens.throwDist * 1.6;
      spotLight.intensity = lampOn ? 14.5 * Math.min(1.5, bright * 0.85) : 0;

      beamCone.visible = lampOn;
      if (lampOn) {
        beamConeMat.uniforms.uColor.value.setHex(nightConfig.lens.color);
        const len = Math.max(3.2, Math.min(12.0, player.lampHit.dist * 0.94));
        const rs = Math.tan(nightConfig.lens.spotAngle) * (len / 4.2);
        beamCone.scale.set(rs, rs, len / 11.5);
        beamConeMat.uniforms.uOpacity.value = 0.32 + Math.min(0.14, bright * 0.07);
      }

      lampPoolLight.color.setHex(nightConfig.lens.color); lampPoolLight.intensity = lampOn ? 7.8 * bright : 0;
      lampPoolLight.position.set(player.lampHit.x + (player.lampHit.nx || 0) * 0.4, player.lampHit.y + (player.lampHit.ny || 0) * 0.25, player.lampHit.z + (player.lampHit.nz || 0) * 0.4);
      lampPoolSprite.visible = lampReflect.visible = lampOn;
      if (lampOn) {
        lampPoolSprite.material.color.setHex(nightConfig.lens.color); lampPoolSprite.position.copy(lampPoolLight.position);
        const s = (lampPool.effectiveRadius ?? 3.8) * 1.28; lampPoolSprite.scale.set(s, s, 1);
        lampReflect.material.color.setHex(nightConfig.lens.color);
        lampReflect.material.opacity = Math.min(0.76, 0.48 * nightConfig.flood.reflectBoost * Math.min(1.3, bright));
        lampReflect.position.set(player.lampHit.x, baths.waterY + 0.032, player.lampHit.z);
        const rs = (lampPool.effectiveRadius ?? 4.0) * 1.38 / 5.6; lampReflect.scale.set(rs, rs, 1);
      }

      let bestAccent = null, bestDist = Infinity;
      for (const p of registry.pools) {
        if (!p.active || p.kind === 'lamp_spot') continue;
        const d = Math.hypot(p.x - player.x, p.z - player.z);
        if (d < bestDist) { bestDist = d; bestAccent = p; }
      }
      if (bestAccent && bestDist < 22) {
        accentLight.color.setHex(bestAccent.color);
        accentLight.intensity = 4.6 * (bestAccent.effectiveBrightness ?? bestAccent.brightness);
        accentLight.position.set(bestAccent.x, Math.max(baths.waterY + 0.5, bestAccent.y || 1.8), bestAccent.z);
      } else accentLight.intensity = 0;
    }

    keeperRig.root.position.set(keeper.x, baths.waterY - 0.2, keeper.z);
    keeperRig.root.rotation.y = keeper.yaw;
    keeperRig.headPivot.rotation.set(0.08 - keeper.reachAmount * 0.14, 0, keeper.headTilt);
    const stride = Math.sin(keeper.stridePhase) * Math.min(1, keeper.speedNow * 0.35);
    keeperRig.rightArm.shoulder.rotation.set(-keeper.reachAmount * 1.48 - stride * 0.22, 0, keeper.reachAmount * 0.12);
    keeperRig.rightArm.elbow.rotation.x = -0.18 - keeper.reachAmount * 0.14;
    keeperRig.leftArm.shoulder.rotation.set(keeper.state === 'LUNGE_PLAYER' ? -1.25 : -0.16 + stride * 0.28, 0, 0);
    keeperRig.leftArm.elbow.rotation.x = -0.25;
    keeperRig.rightArm.shoulder.visible = !(escapeStage?.handInGap);
    keeperRig.leftArm.shoulder.visible = !(escapeStage?.handInGap);
    wingState.gripHand.visible = Boolean(escapeStage?.handInGap);

    for (const n of wingState.breakerNodes) {
      const sp = n.br.restored ? 1 : (0.55 + 0.45 * Math.sin(timeSec * 16 + n.br.index * 2.1));
      const col = n.br.restored ? 0xffd479 : 0xe63946;
      n.bulbMat.color.setHex(col); n.halo.material.color.setHex(col); n.refl.material.color.setHex(col);
      n.halo.material.opacity = n.br.restored ? 0.78 : 0.65 * sp;
      n.refl.material.opacity = n.br.restored ? 0.45 : 0.3 * sp;
    }
    for (const n of wingState.emergencyNodes) {
      const col = n.em.lit ? (nightConfig.haunting.id === 'red_emergency' ? 0xe63946 : 0xf04850) : 0x1e2c30;
      n.bulbMat.color.setHex(col); n.halo.material.opacity = n.em.lit ? 0.88 : 0;
      n.refl.material.opacity = n.em.lit ? 0.52 * nightConfig.flood.reflectBoost : 0;
    }
    for (const n of wingState.liveNodes) {
      const pulse = 0.5 + 0.5 * Math.abs(Math.sin(timeSec * 12 + n.lt.phase));
      n.arcSprite.material.opacity = 0.55 + pulse * 0.45; n.arcLines.visible = pulse > 0.3;
      n.arcLines.rotation.y = Math.sin(timeSec * 19 + n.lt.phase) * 0.32;
      n.waterHalo.material.opacity = 0.38 + pulse * 0.36;
    }
    for (const n of wingState.collectMoths) {
      n.grp.visible = !n.m.collected;
      if (!n.m.collected) {
        n.grp.position.y = n.m.y + Math.sin(timeSec * 3.2 + n.m.phase) * 0.14;
        n.grp.rotation.y = timeSec * 1.4 + n.m.phase;
        n.wing.scale.x = 0.72 + Math.abs(Math.sin(timeSec * 14 + n.m.phase)) * 0.45;
      }
    }

    const doorClosed = escapeStage ? escapeStage.doorClosed : (baths.lift.unlocked ? 0.08 : 1.0);
    const gapOff = 0.63 + (1 - doorClosed) * 0.9;
    wingState.leftDoor.position.x = -gapOff; wingState.rightDoor.position.x = gapOff;
    wingState.liftBeaconMat.color.setHex(baths.lift.unlocked || escapeStage ? 0xffe08a : 0xe63946);
    wingState.dawnGlowMat.opacity = escapeStage ? 0.99 : (baths.lift.unlocked ? 0.34 : 0);
    wingState.dawnHalo.material.opacity = escapeStage ? 0.94 : (baths.lift.unlocked ? 0.38 : 0);
    wingState.dawnFloor.material.opacity = escapeStage ? 0.72 : (baths.lift.unlocked ? 0.25 : 0);

    const flarePools = registry.pools.filter((p) => p.kind === 'flare' && p.active);
    wingState.flareVisuals.forEach((fv, idx) => {
      const fp = flarePools[idx]; fv.grp.visible = Boolean(fp);
      if (fp) {
        fv.grp.position.set(fp.x, fp.y, fp.z);
        const fb = fp.effectiveBrightness ?? fp.brightness;
        fv.glow.scale.set(1.9 + fb * 0.5, 1.9 + fb * 0.5, 1);
        fv.refl.material.opacity = Math.min(0.72, 0.36 * fb * nightConfig.flood.reflectBoost);
      }
    });

    const activePools = registry.pools.filter((p) => p.active && (p.effectiveBrightness ?? p.brightness) > 0.15);
    const fallback = { x: player.lampHit.x, y: Math.max(1.2, player.lampHit.y), z: player.lampHit.z };
    for (let i = 0; i < wingState.ambData.length; i++) {
      const md = wingState.ambData[i], host = activePools.length ? activePools[i % activePools.length] : fallback;
      const ang = md.angle + timeSec * md.speed, r = md.rad * (host.kind === 'lamp_spot' ? 0.95 : 0.72);
      dummy.position.set(host.x + Math.cos(ang) * r, Math.max(baths.waterY + 0.35, (host.y || 1.4) + md.yOff + Math.sin(ang * 2.1) * 0.22), host.z + Math.sin(ang) * r);
      dummy.rotation.set(Math.sin(timeSec * 18 + i) * 0.5, camera.rotation.y + Math.sin(ang) * 0.4, Math.cos(timeSec * 14 + i) * 0.3);
      const sc = host.kind === 'lamp_spot' ? 1.25 : 0.92; dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix(); wingState.ambMoths.setMatrixAt(i, dummy.matrix);
    }
    wingState.ambMoths.instanceMatrix.needsUpdate = true;

    for (const s of wingState.steamSprites) s.sp.position.y = s.baseY + Math.sin(timeSec * 0.65 + s.phase) * 0.32;
    for (let i = 0; i < wingState.ripples.length; i++) {
      const rp = wingState.ripples[i];
      rp.age = (rp.age + 0.016) % rp.maxAge;
      if (rp.age < 0.025) { const anc = i % 2 === 0 ? keeper : player.lampHit; rp.x = anc.x + Math.sin(timeSec * 2 + i) * 0.4; rp.z = anc.z + Math.cos(timeSec * 2 + i) * 0.4; }
      const t = rp.age / rp.maxAge; rp.mesh.position.set(rp.x, baths.waterY + 0.028, rp.z);
      rp.mesh.scale.set(0.35 + t * 1.1, 0.35 + t * 1.1, 1); rp.mesh.material.opacity = (1 - t) * 0.14;
    }
    renderer.render(scene, camera);
  }

  return {
    scene, camera, renderer, loadWing, renderFrame,
    resize() { camera.aspect = window.innerWidth / Math.max(1, window.innerHeight); camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight, false); },
    dispose() { disposeGroup(worldGroup); Object.values(tex).forEach((t) => t.dispose()); renderer.dispose(); },
  };
}

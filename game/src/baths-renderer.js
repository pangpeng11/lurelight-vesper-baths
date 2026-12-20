// baths-renderer.js — First-person Three.js renderer for the flooded Vesper Baths.
// Dark-charcoal + amber + bone-white palette: subway tiles, soft volumetric beam cone,
// sculpted matte Poolkeeper with continuous escape-door arm, dynamo lamp & abandoned props.

import * as THREE from 'three';
import { TILE, TILE_SIZE, WALL_HEIGHT } from './vesper-baths.js';

const { BoxGeometry: Box, CylinderGeometry: Cyl, PlaneGeometry: Pln, SphereGeometry: Sph, TorusGeometry: Tor, ConeGeometry: Cone, Group: Grp, Vector3: V3 } = THREE;
const { sin, cos, abs, min, max, hypot, PI } = Math, HPI = PI * 0.5;
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const stdM = (c, r = 0.5, m = 0.12, ex = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...ex });
const basM = (c, ex = {}) => new THREE.MeshBasicMaterial({ color: c, ...ex });
const addM = (p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
const boxM = (p, w, h, d, m, x, y, z, rx, ry, rz) => addM(p, new Box(w, h, d), m, x, y, z, rx, ry, rz);
const cylM = (p, a, b, h, s, m, x, y, z, rx, ry, rz) => addM(p, new Cyl(a, b, h, s), m, x, y, z, rx, ry, rz);
const sphM = (p, r, w, h, m, x, y, z, rx, ry, rz) => addM(p, new Sph(r, w, h), m, x, y, z, rx, ry, rz);
const glowSp = (p, map, color, sz, op, x = 0, y = 0, z = 0) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity: op, ...ADD })); s.position.set(x, y, z); s.scale.set(sz, sz, 1); p.add(s); return s; };
const reflPln = (p, map, color, sz, op, x = 0, y = 0, z = 0) => addM(p, new Pln(sz, sz), basM(color, { map, opacity: op, ...ADD }), x, y, z, -HPI);
const placeLimb = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(1, 1, max(0.05, a.distanceTo(b))); };

export function createBathsRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(min(window.devicePixelRatio || 1, 2)); renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.54;

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x262422); scene.fog = new THREE.FogExp2(0x262422, 0.018);
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / max(1, window.innerHeight), 0.1, 75); scene.add(camera);
  const tex = buildBathTextures();
  scene.add(new THREE.HemisphereLight(0xc2bcb0, 0x5a5750, 3.4));
  const sky = new THREE.DirectionalLight(0xb8b3a9, 1.05); sky.position.set(5, 16, 7); scene.add(sky);

  const spot = new THREE.SpotLight(0xffc35e, 12.8, 36, 0.46, 0.65, 1), spotTgt = new THREE.Object3D();
  scene.add(spot, spotTgt); spot.target = spotTgt;

  const beam = buildVolumetricBeam(tex.glow); scene.add(beam.group, beam.motes);
  const lamp = buildDynamoLamp(tex.glow); camera.add(lamp.group);
  const poolLt = new THREE.PointLight(0xffc664, 6.4, 17, 1.15), accLt = new THREE.PointLight(0xe5a43e, 4.2, 16, 1.2);
  const fillLt = new THREE.PointLight(0xd8cdb8, 1.5, 10, 1.4); scene.add(poolLt, accLt, fillLt); // local bounce so dark walks stay readable
  const poolSp = glowSp(scene, tex.glow, 0xffd788, 3.9, 0.42), poolRf = reflPln(scene, tex.refl, 0xf2b44e, 5.4, 0.2);

  const kr = buildPoolkeeperRig(tex.face); scene.add(kr.root, kr.escArm.group);
  const world = new Grp(); scene.add(world);
  let wing = null;
  const dummy = new THREE.Object3D(), [vTip, vHit, vDir, vSide, vUp, vSh, vElb, vCuff, vWr] = Array.from({ length: 9 }, () => new V3());

  const disposeGroup = (g) => { while (g.children.length) { const ch = g.children[0]; g.remove(ch); ch.traverse?.((n) => { n.geometry?.dispose(); (Array.isArray(n.material) ? n.material : [n.material]).forEach((m) => m?.dispose()); }); } };
  const inst = (geo, mat, list, fn) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); fn(it, dummy, i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.instanceMatrix.needsUpdate = true; world.add(im);
  };

  function loadWing(baths, cfg) {
    disposeGroup(world);
    const hid = cfg.haunting.id, span = baths.size * TILE_SIZE, wy = baths.waterY, curbH = wy + 0.14;
    scene.fog.density = hid === 'steam_surge' ? 0.04 : 0.018;

    const wt = cfg.wing.wallTint, wLum = ((wt >> 16 & 255) + (wt >> 8 & 255) + (wt & 255)) / 3, wScale = 0.84 + (wLum - 31) * 0.013;
    const wallM = stdM(new THREE.Color(0xe6e1d6).multiplyScalar(wScale).getHex(), 0.5, 0.1, { map: tex.wall }), pilM = stdM(new THREE.Color(0xefe9dd).multiplyScalar(wScale).getHex(), 0.46, 0.12, { map: tex.wall });
    const curbM = stdM(0x74726e, 0.62, 0.1, { map: tex.curb }), pipeM = stdM(0x5c5b59, 0.48, 0.45), brassM = stdM(0xc8984c, 0.36, 0.65);
    const pm = { locker: stdM(0x4c4b49, 0.58, 0.34), dark: stdM(0x343436, 0.54, 0.38), wood: stdM(0x5c4c3c, 0.76, 0.06), towel: stdM(0xc8c2b4, 0.9, 0.03), bottle: stdM(0xdc9e3e, 0.2, 0.2, { emissive: 0x4d300b, emissiveIntensity: 0.45 }), tile: stdM(0x827f78, 0.5, 0.1), shoe: stdM(0x342d26, 0.68, 0.12), brass: brassM };

    const walls = [], pillars = [], walks = [], lintels = [], pipes = [], rails = [];
    const solid = (x, z) => { const t = baths.getTile(x, z); return t === TILE.WALL || t === TILE.PILLAR; };
    for (let gz = 0; gz < baths.size; gz++) for (let gx = 0; gx < baths.size; gx++) {
      const t = baths.getTile(gx, gz), pos = baths.tileCenter(gx, gz);
      if (t === TILE.WALL) walls.push(pos);
      else if (t === TILE.PILLAR) pillars.push(pos);
      else {
        if (t === TILE.WALKWAY || t === TILE.GLASS || t === TILE.LIFT) { walks.push({ pos, glass: t === TILE.GLASS }); if (baths.getTile(gx, gz - 1) === TILE.WATER && (gx + gz) % 2 === 0) rails.push({ x: pos.x, z: pos.z - TILE_SIZE * 0.44 }); }

        const lr = solid(gx - 1, gz) && solid(gx + 1, gz), fb = solid(gx, gz - 1) && solid(gx, gz + 1);
        if (lr !== fb) lintels.push({ x: pos.x, z: pos.z, ry: fb ? HPI : 0 });
      }
    }

    for (let gz = 3; gz <= baths.size - 4; gz += 4) pipes.push({ x: 0, z: baths.tileCenter(baths.mid, gz).z, ry: 0, len: span - TILE_SIZE * 1.7 });
    for (let gx = 5; gx <= baths.size - 5; gx += 6) pipes.push({ x: baths.tileCenter(gx, baths.mid).x, z: 0, ry: HPI, len: span - TILE_SIZE * 1.7, drop: true });
    inst(new Box(TILE_SIZE, WALL_HEIGHT, TILE_SIZE), wallM, walls, (p, d) => d.position.set(p.x, WALL_HEIGHT * 0.5, p.z));
    inst(new Box(TILE_SIZE * 0.52, WALL_HEIGHT, TILE_SIZE * 0.52), pilM, pillars, (p, d) => d.position.set(p.x, WALL_HEIGHT * 0.5, p.z));
    inst(new Box(TILE_SIZE, 0.96, TILE_SIZE * 0.58), pilM, lintels, (l, d) => { d.position.set(l.x, WALL_HEIGHT - 0.48, l.z); d.rotation.y = l.ry; });
    inst(new Box(TILE_SIZE * 0.96, curbH, TILE_SIZE * 0.96), curbM, walks, (w, d) => d.position.set(w.pos.x, curbH * 0.5, w.pos.z));
    inst(new Cyl(0.065, 0.065, TILE_SIZE * 1.6, 8), pipeM, pipes, (p, d) => { d.position.set(p.x, WALL_HEIGHT - (p.drop ? 0.44 : 0.24), p.z); d.rotation.set(0, p.ry, HPI); d.scale.set(1, p.len / (TILE_SIZE * 1.6), 1); });
    inst(new Box(TILE_SIZE * 0.72, 0.055, 0.055), brassM, rails, (r, d) => d.position.set(r.x, curbH + 0.62, r.z));
    const shards = []; for (const w of walks) if (w.glass) for (let k = 0; k < 5; k++) shards.push({ x: w.pos.x + cos(k * 1.3) * 0.7, z: w.pos.z + sin(k * 1.3) * 0.7, a: k * 1.7 });
    inst(new Cone(0.15, 0.05, 3), stdM(0xdcd7cc, 0.16, 0.55, { emissive: 0x423e36 }), shards, (s, d) => { d.position.set(s.x, curbH + 0.03, s.z); d.rotation.set(0.1, s.a, 0.08); });

    addM(world, new Pln(span, span), stdM(0xe0ddd6, 0.74, 0.06, { map: tex.floor }), 0, 0, 0, -HPI);
    addM(world, new Pln(span, span), stdM(0x2e2c29, 0.18, 0.14, { map: tex.water, transparent: true, opacity: 0.62 }), 0, wy, 0, -HPI);
    addM(world, new Pln(span, span), stdM(0x302e2b, 0.88, 0.06), 0, WALL_HEIGHT, 0, HPI);

    const signMeshes = [];
    for (const prop of baths.props || []) { const b = buildAbandonedProp(prop, prop.kind === 'duckboard' ? wy : curbH, pm, tex.sign, tex.clock); if (b.signMesh) signMeshes.push(b.signMesh); world.add(b.grp); }

    const breakers = baths.breakers.map((br) => {
      const g = new Grp(); g.position.set(br.x, 0, br.z); boxM(g, 0.66, 1.88, 0.4, pipeM, 0, 0.94, 0); boxM(g, 0.52, 0.74, 0.44, curbM, 0, 1.32, 0);
      const bulb = basM(0xd98e2b); sphM(g, 0.11, 10, 8, bulb, 0, 1.88, 0.15);
      world.add(g); return { br, bulb, halo: glowSp(g, tex.glow, 0xeca43c, 1.45, 0.68, 0, 1.88, 0.2), refl: reflPln(g, tex.refl, 0xe89c36, 2.8, 0.22, 0, wy + 0.03, 0) };
    });
    const emCol = hid === 'ember_emergency' ? 0xd98022 : 0xe8a440;
    const emergencies = baths.emergencies.map((em) => {
      const g = new Grp(); g.position.set(em.x, 0, em.z); cylM(g, 0.05, 0.05, 1, 6, pipeM, 0, WALL_HEIGHT - 0.5, 0);
      const bulb = basM(emCol); sphM(g, 0.14, 10, 8, bulb, 0, WALL_HEIGHT - 1.02, 0);
      world.add(g); return { em, bulb, halo: glowSp(g, tex.glow, emCol, 2.1, em.lit ? 0.68 : 0, 0, WALL_HEIGHT - 1.02, 0), refl: reflPln(g, tex.refl, emCol, 3.6, em.lit ? 0.2 : 0, 0, wy + 0.025, 0) };
    });

    const spW = basM(0xfff6d8), spA = basM(0xffc95e);
    const live = baths.liveTiles.map((lt) => {
      const g = new Grp(); g.position.set(lt.x, 0, lt.z); boxM(g, 0.26, 0.34, 0.22, pipeM, -0.32, WALL_HEIGHT - 0.24, -0.14);
      const pts = [[-0.32, WALL_HEIGHT - 0.35, -0.14], [-0.22, WALL_HEIGHT * 0.6, 0.02], [-0.08, wy + 0.9, 0.1], [0.04, wy + 0.34, 0.05], [0.08, wy + 0.05, 0]].map((p) => new V3(...p));
      addM(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.036, 7, false), stdM(0x1b1b1d, 0.45, 0.22));
      cylM(g, 0.048, 0.048, 0.14, 8, brassM, 0.07, wy + 0.11, 0.02, 0.25, 0, -0.28);
      const arc = new Grp();
      [[0.52, 0.04, 0.12], [-0.44, 0.04, 0.18], [0.18, 0.05, -0.32], [-0.3, 0.05, -0.26]].forEach(([ex, ey, ez], k) => {
        let a = new V3(0.08, wy + 0.14, 0);
        for (let j = 1; j <= 3; j++) {
          const t = j / 3, jit = j < 3 ? sin(k * 7.3 + j * 2.9) * 0.07 : 0;
          const b = new V3(0.08 + (ex - 0.08) * t + jit, wy + 0.14 + (ey - 0.14) * t + (j < 3 ? 0.05 : 0), ez * t + cos(k * 5.1 + j * 2.2) * (j < 3 ? 0.05 : 0));
          const m = new THREE.Mesh(new Box(0.008, 0.008, a.distanceTo(b)), k % 2 ? spA : spW);
          m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); arc.add(m); a = b;
        }
      });
      g.add(arc); world.add(g);
      return { lt, arc, sp: glowSp(g, tex.glow, 0xffe49c, 1.45, 0.92, 0.08, wy + 0.18, 0), ring: addM(g, new Pln(1.5, 1.5), basM(0xffd072, { map: tex.ripple, opacity: 0.72, ...ADD }), 0.08, wy + 0.036, 0, -HPI), halo: reflPln(g, tex.refl, 0xf2ad3e, 2.6, 0.4, 0.08, wy + 0.03, 0) };
    });

    baths.valves.forEach((v) => { const g = new Grp(); g.position.set(v.x, 0, v.z); cylM(g, 0.08, 0.08, WALL_HEIGHT, 8, pipeM, 0, WALL_HEIGHT * 0.5, 0); addM(g, new Tor(0.24, 0.036, 8, 16), brassM, 0, 1.38, 0.14); world.add(g); });
    const mothM = basM(0xffe192, { map: tex.moth, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const moths = baths.moths.map((m) => { const g = new Grp(); g.position.set(m.x, m.y, m.z); const w = addM(g, new Pln(0.46, 0.34), mothM); world.add(g); return { m, grp: g, wing: w }; });
    const lift = buildLiftDoors(baths, tex, pipeM, brassM); world.add(lift.grp);

    const mothN = hid === 'moth_swarm' ? 84 : 52, ambMoths = new THREE.InstancedMesh(new Pln(0.16, 0.11), mothM, mothN);
    const ambData = Array.from({ length: mothN }, (_, i) => ({ a: ((i * 73) % 360) * 0.01745, r: 0.34 + ((i * 29) % 19) * 0.12, y: -0.68 + ((i * 41) % 17) * 0.095, sp: 0.9 + (i % 7) * 0.28, b: i < 18, t: 0.14 + ((i * 37) % 79) * 0.0102 }));
    world.add(ambMoths);

    const steam = Array.from({ length: hid === 'steam_surge' ? 16 : 8 }, (_, i) => { const sp = glowSp(world, tex.glow, 0x8e8a82, 3.8, hid === 'steam_surge' ? 0.14 : 0.06, ((i * 19) % 11 - 5) * TILE_SIZE, wy + 1.15 + (i % 3) * 0.45, ((i * 13) % 11 - 5) * TILE_SIZE); sp.scale.set(4.2, 2.2, 1); return { sp, y: sp.position.y, ph: i * 0.9 }; });
    const ripples = Array.from({ length: 6 }, (_, i) => ({ m: addM(world, new Pln(1, 1), basM(0xe8d5aa, { map: tex.ripple, transparent: true, opacity: 0.16, depthWrite: false }), 0, wy + 0.028, 0, -HPI), age: i * 0.4, max: 2.4, x: 0, z: 0 }));
    const flares = Array.from({ length: 6 }, () => { const g = new Grp(); g.visible = false; cylM(g, 0.035, 0.035, 0.28, 6, basM(0xffe09c), 0, 0, 0, 0, 0, HPI); world.add(g); return { g, glow: glowSp(g, tex.glow, 0xffbe52, 2.4, 0.92), refl: reflPln(g, tex.refl, 0xf2ad3e, 4.2, 0.34, 0, -0.02, 0) }; });

    wing = { signMeshes, breakers, emergencies, live, moths, lift, ambMoths, ambData, steam, ripples, flares };
  }

  function renderFrame(state, tSec) {
    if (!wing) return;
    const { player: p, keeper: k, registry: reg, baths, nightConfig: cfg, mode, escapeStage: esc } = state, wy = baths.waterY;
    for (const sm of wing.signMeshes) sm.scale.x = p.mirroredSigns ? -1 : 1;

    let lampOn = false, beamDist = 8;
    if (esc) {
      camera.position.set(esc.camX, esc.camY, esc.camZ); camera.rotation.order = 'YXZ'; camera.rotation.set(esc.pitch, esc.yaw, 0); camera.updateMatrixWorld();
      lamp.group.visible = beam.group.visible = beam.motes.visible = poolSp.visible = poolRf.visible = false;
      spot.intensity = 2.6; spot.position.set(esc.camX - 0.1, esc.camY + 0.2, esc.camZ); spotTgt.position.set(baths.lift.x - 0.25, 1.5, baths.lift.z + 1);
      poolLt.color.setHex(0xffdf9e); poolLt.intensity = 5.2; poolLt.position.set(baths.lift.x + 0.1, 2, baths.lift.z + 2.45);
      accLt.color.setHex(0xffcf7a); accLt.intensity = 3.8; accLt.position.set(baths.lift.x - 0.55, 1.75, baths.lift.z + 0.15);
      kr.faceMat.emissiveIntensity = 0.05; kr.boneMat.emissiveIntensity = 0.08;
    } else {
      kr.faceMat.emissiveIntensity = 0.16; kr.boneMat.emissiveIntensity = 0.14;
      const bob = sin(p.bobPhase) * (p.sprinting ? 0.05 : 0.022);
      camera.position.set(p.x, p.y + bob, p.z); fillLt.position.set(p.x, p.y + 0.4, p.z); fillLt.intensity = mode === 'play' ? 1.7 : 0.8; camera.rotation.order = 'YXZ'; camera.rotation.set(p.pitch, p.yaw, cos(p.bobPhase * 0.5) * 0.01); camera.updateMatrixWorld();
      lamp.group.visible = mode === 'play'; lamp.group.position.set(0.41 + cos(p.bobPhase * 0.5) * 0.008, -0.29 + abs(bob) * 0.3, -0.56);
      lamp.crank.rotation.z = p.crankAngle; lamp.lensMat.color.setHex(p.lampOn ? cfg.lens.color : 0x2e2d2b); lamp.halo.visible = Boolean(p.lampOn); lamp.group.updateMatrixWorld(true);

      const lp = reg.pools.find((x) => x.id === reg.lampPoolId), lh = p.lampHit; lampOn = Boolean(lp?.active);
      const br = lampOn ? (lp.effectiveBrightness ?? lp.brightness) : 0;
      vTip.set(mode === 'play' ? 0 : -0.66, mode === 'play' ? 0.01 : -0.44, mode === 'play' ? -0.19 : -0.42).applyMatrix4(mode === 'play' ? lamp.group.matrixWorld : camera.matrixWorld);
      vHit.set(lh.x, lh.y, lh.z); vDir.subVectors(vHit, vTip); beamDist = max(0.6, vDir.length()); vDir.divideScalar(beamDist);
      spot.position.copy(vTip); spotTgt.position.copy(vHit); spot.color.setHex(cfg.lens.color); spot.angle = cfg.lens.spotAngle; spot.distance = cfg.lens.throwDist * 1.65; spot.intensity = lampOn ? 12.8 * min(1.5, br * 0.88) : 0;

      beam.group.visible = beam.motes.visible = lampOn;
      if (lampOn) {
        const endR = max(1.05, min(2.55, Math.tan(cfg.lens.spotAngle) * beamDist * 0.5)), bm = min(1.15, 0.75 + br * 0.22);
        beam.group.position.copy(vTip); beam.group.lookAt(vHit); beam.group.scale.set(endR, endR, beamDist);
        for (const [m, op] of [[beam.coneMat, mode === 'cover' ? 0.27 : 0.31], [beam.planeMat, mode === 'cover' ? 0.16 : 0.2]]) { m.uniforms.uColor.value.setHex(cfg.lens.color); m.uniforms.uTime.value = tSec; m.uniforms.uOpacity.value = op * bm; }
        vSide.crossVectors(vDir, THREE.Object3D.DEFAULT_UP); if (vSide.lengthSq() < 0.001) vSide.set(1, 0, 0); else vSide.normalize(); vUp.crossVectors(vSide, vDir).normalize();
        beam.moteData.forEach((md, i) => {
          const t = (md.t + tSec * md.d) % 0.86 + 0.08, r = endR * t * md.r, a = md.a + tSec * md.s;
          dummy.position.copy(vTip).addScaledVector(vDir, t * beamDist).addScaledVector(vSide, cos(a) * r).addScaledVector(vUp, sin(a) * r);
          dummy.quaternion.copy(camera.quaternion); dummy.scale.setScalar((0.036 + md.z * 0.044) * (0.65 + t * 0.55)); dummy.updateMatrix(); beam.motes.setMatrixAt(i, dummy.matrix);
        });
        beam.motes.instanceMatrix.needsUpdate = true;
      }

      poolLt.color.setHex(cfg.lens.color); poolLt.intensity = lampOn ? 6.4 * br : 0; poolLt.position.set(lh.x + (lh.nx || 0) * 0.42, lh.y + (lh.ny || 0) * 0.25, lh.z + (lh.nz || 0) * 0.42);
      poolSp.visible = poolRf.visible = lampOn;
      if (lampOn) {
        const s = (lp.effectiveRadius ?? 3.8) * 1.14, rs = (lp.effectiveRadius ?? 4) * 1.35 / 5.4;
        poolSp.material.color.setHex(cfg.lens.color); poolSp.position.copy(poolLt.position); poolSp.scale.set(s * 1.18, s * 0.82, 1);
        poolRf.material.color.setHex(cfg.lens.color); poolRf.material.opacity = min(0.24, 0.17 * cfg.flood.reflectBoost * min(1.2, br));
        poolRf.position.set(lh.x, wy + 0.032, lh.z); poolRf.scale.set(rs * 1.55, rs * 0.95, 1);
      }

      let bestA = null, bestD = Infinity;
      for (const x of reg.pools) { if (!x.active || x.kind === 'lamp_spot') continue; const d = hypot(x.x - p.x, x.z - p.z); if (d < bestD) { bestD = d; bestA = x; } }
      if (bestA && bestD < 22) { accLt.color.setHex(bestA.color); accLt.intensity = 3.8 * (bestA.effectiveBrightness ?? bestA.brightness); accLt.position.set(bestA.x, max(wy + 0.5, bestA.y || 1.8), bestA.z); }
      else accLt.intensity = 0;
    }

    const dc = esc ? esc.doorClosed : (baths.lift.unlocked ? 0.08 : 1), gap = 0.63 + (1 - dc) * 0.9, L = wing.lift;
    L.left.position.x = -gap; L.right.position.x = gap; L.beacon.color.setHex(baths.lift.unlocked || esc ? 0xfff0c2 : 0x6b4d22);
    L.dawnMat.opacity = esc ? 0.98 : (baths.lift.unlocked ? 0.34 : 0); L.halo.material.opacity = esc ? 0.5 : (baths.lift.unlocked ? 0.35 : 0);
    L.floor.material.opacity = esc ? 0.5 : (baths.lift.unlocked ? 0.22 : 0); L.rays.visible = Boolean(esc);

    const st = sin(k.stridePhase) * min(1, k.speedNow * 0.35), showEsc = Boolean(esc?.handInGap);
    kr.root.position.set(k.x, wy - 0.14, k.z); kr.root.rotation.y = k.yaw; kr.head.rotation.set(0.08 - k.reachAmount * 0.1, k.headYaw || 0, k.headTilt);
    kr.rArm.sh.rotation.set(-k.reachAmount * 1.44 - st * 0.2, 0, k.reachAmount * 0.08); kr.rArm.elb.rotation.x = -0.22 - k.reachAmount * 0.16;
    kr.lArm.sh.rotation.set(k.state === 'LUNGE_PLAYER' ? -1.25 : -0.18 + st * 0.24, 0, 0.06); kr.lArm.elb.rotation.x = -0.32;
    kr.rArm.sh.visible = kr.lArm.sh.visible = !showEsc; kr.escArm.group.visible = showEsc;
    if (showEsc) {
      kr.root.updateMatrixWorld(true); kr.rArm.sh.getWorldPosition(vSh);
      const ex = baths.lift.x - gap + 0.63, ea = kr.escArm;
      vWr.set(ex + 0.04, 1.86, baths.lift.z + 1.02); vElb.set((vSh.x + vWr.x) * 0.5 + 0.08, (vSh.y + vWr.y) * 0.5 - 0.14, (vSh.z + vWr.z) * 0.5 + 0.08); vCuff.lerpVectors(vElb, vWr, 0.46);
      placeLimb(ea.up, vSh, vElb); ea.elb.position.copy(vElb); placeLimb(ea.cuff, vElb, vCuff); placeLimb(ea.fore, vCuff, vWr);
      ea.hand.position.set(ex + 0.01, 1.86, baths.lift.z + 1.0); ea.hand.rotation.set(0.05, 0, -0.04);
    }

    for (const n of wing.breakers) { const sp = n.br.restored ? 1 : (0.55 + 0.45 * sin(tSec * 16 + n.br.index * 2.1)), c = n.br.restored ? 0xffe29c : 0xd98a26; n.bulb.color.setHex(c); n.halo.material.color.setHex(c); n.refl.material.color.setHex(c); n.halo.material.opacity = n.br.restored ? 0.74 : 0.58 * sp; n.refl.material.opacity = n.br.restored ? 0.26 : 0.16 * sp; }
    for (const n of wing.emergencies) { n.bulb.color.setHex(n.em.lit ? (cfg.haunting.id === 'ember_emergency' ? 0xd98022 : 0xe8a440) : 0x262628); n.halo.material.opacity = n.em.lit ? 0.68 : 0; n.refl.material.opacity = n.em.lit ? 0.2 * cfg.flood.reflectBoost : 0; }
    for (const n of wing.live) { const q = 0.5 + 0.5 * abs(sin(tSec * 12 + n.lt.phase)); n.sp.material.opacity = 0.62 + q * 0.36; n.arc.visible = q > 0.18; n.arc.rotation.y = sin(tSec * 17 + n.lt.phase) * 0.28; n.ring.scale.setScalar(0.88 + q * 0.34); n.ring.material.opacity = 0.44 + q * 0.36; n.halo.material.opacity = 0.28 + q * 0.24; }
    for (const n of wing.moths) { n.grp.visible = !n.m.collected; if (!n.m.collected) { n.grp.position.y = n.m.y + sin(tSec * 3.2 + n.m.phase) * 0.14; n.grp.rotation.y = tSec * 1.4 + n.m.phase; n.wing.scale.x = 0.72 + abs(sin(tSec * 14 + n.m.phase)) * 0.45; } }

    const fls = reg.pools.filter((x) => x.kind === 'flare' && x.active);
    wing.flares.forEach((fv, i) => { const fp = fls[i]; fv.g.visible = Boolean(fp); if (fp) { const fb = fp.effectiveBrightness ?? fp.brightness; fv.g.position.set(fp.x, fp.y, fp.z); fv.glow.scale.set((1.9 + fb * 0.5) * 1.25, (1.9 + fb * 0.5) * 0.8, 1); fv.refl.material.opacity = min(0.42, 0.26 * fb * cfg.flood.reflectBoost); } });

    const lure = reg.pools.filter((x) => x.active && (x.kind === 'lamp_spot' || x.kind === 'flare' || x.kind === 'lift_lamp')), fb = { x: p.lampHit.x, y: max(1.2, p.lampHit.y), z: p.lampHit.z, kind: 'lamp_spot' };
    wing.ambData.forEach((md, i) => {
      if (md.b && lampOn && !esc) { const a = md.a + tSec * md.sp * 0.85, r = 0.15 + md.t * 0.65 * ((i % 3 + 1) * 0.36); dummy.position.copy(vTip).addScaledVector(vDir, md.t * beamDist).addScaledVector(vSide, cos(a) * r).addScaledVector(vUp, sin(a) * r * 0.65); }
      else { const h = lure.length ? lure[i % lure.length] : fb, a = md.a + tSec * md.sp, r = md.r * (h.kind === 'lamp_spot' ? 0.82 : 0.72); dummy.position.set(h.x + cos(a) * r, max(wy + 0.35, (h.y || 1.4) + md.y + sin(a * 2.1) * 0.2), h.z + sin(a) * r); }
      dummy.rotation.set(sin(tSec * 18 + i) * 0.5, camera.rotation.y + sin(md.a) * 0.4, cos(tSec * 14 + i) * 0.3); dummy.scale.setScalar(md.b ? 0.72 : 0.84); dummy.updateMatrix(); wing.ambMoths.setMatrixAt(i, dummy.matrix);
    });
    wing.ambMoths.instanceMatrix.needsUpdate = true;

    for (const s of wing.steam) s.sp.position.y = s.y + sin(tSec * 0.65 + s.ph) * 0.3;
    wing.ripples.forEach((rp, i) => {
      rp.age = (rp.age + 0.016) % rp.max;
      if (rp.age < 0.025) { const anc = i % 2 === 0 ? k : p.lampHit; rp.x = anc.x + sin(tSec * 2 + i) * 0.4; rp.z = anc.z + cos(tSec * 2 + i) * 0.4; }
      const t = rp.age / rp.max; rp.m.position.set(rp.x, wy + 0.028, rp.z); rp.m.scale.set(0.35 + t * 1.1, 0.35 + t * 1.1, 1); rp.m.material.opacity = (1 - t) * 0.16;
    });
    renderer.render(scene, camera);
  }

  return {
    scene, camera, renderer, loadWing, renderFrame,
    resize() { camera.aspect = window.innerWidth / max(1, window.innerHeight); camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight, false); },
    dispose() { disposeGroup(world); Object.values(tex).forEach((t) => t.dispose()); renderer.dispose(); },
  };
}

function buildVolumetricBeam(glowTex) {
  const group = new Grp(), frustum = (r0, r1) => { const g = new Cyl(r0, r1, 1, 24, 1, true); g.rotateX(-HPI); g.translate(0, 0, 0.5); return g; };
  const sMat = (v, f, c, op) => new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(c) }, uOpacity: { value: op }, uTime: { value: 0 } }, vertexShader: v, fragmentShader: f, side: THREE.DoubleSide, ...ADD });
  const coneMat = sMat(`varying vec3 vN,vV;varying float vZ,vU;void main(){vZ=position.z;vU=uv.x;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`, `uniform vec3 uColor;uniform float uOpacity,uTime;varying vec3 vN,vV;varying float vZ,vU;void main(){float e=pow(abs(dot(normalize(vN),normalize(vV))),1.45),a=smoothstep(0.,.08,vZ)*mix(1.,.26,vZ)*smoothstep(1.,.56,vZ);gl_FragColor=vec4(uColor,e*a*(.84+.16*sin(vZ*15.-uTime*1.3+vU*6.283))*uOpacity);}`, 0xffc96b, 0.27);
  group.add(new THREE.Mesh(frustum(0.06, 1), coneMat), new THREE.Mesh(frustum(0.03, 0.52), coneMat));
  const planeMat = sMat(`varying float vZ,vX;void main(){vZ=position.z;vX=abs(uv.x*2.-1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, `uniform vec3 uColor;uniform float uOpacity,uTime;varying float vZ,vX;void main(){float c=pow(smoothstep(1.,.02,vX),2.2),a=smoothstep(0.,.07,vZ)*mix(1.,.24,vZ)*smoothstep(1.,.54,vZ);gl_FragColor=vec4(uColor,c*a*(.85+.15*sin(vZ*19.-uTime*1.6+vX*5.))*uOpacity);}`, 0xffcf78, 0.16);
  for (const rz of [HPI * 0.5, -HPI * 0.5]) { const pg = new Pln(2, 1, 1, 1), pos = pg.attributes.position; for (let i = 0; i < pos.count; i++) { const z = pos.getY(i) < 0 ? 1 : 0; pos.setXYZ(i, pos.getX(i) * (z === 0 ? 0.08 : 0.92), 0, z); } pg.computeVertexNormals(); addM(group, pg, planeMat, 0, 0, 0, 0, 0, rz); }
  const motes = new THREE.InstancedMesh(new Pln(1, 1), basM(0xffe4a6, { map: glowTex, opacity: 0.62, ...ADD }), 34);
  const moteData = Array.from({ length: 34 }, (_, i) => ({ t: (i / 34) * 0.84, r: 0.14 + ((i * 7) % 11) * 0.062, a: i * 2.399, s: 0.25 + (i % 5) * 0.14, d: 0.03 + (i % 4) * 0.015, z: (i % 5) / 4 }));
  return { group, coneMat, planeMat, motes, moteData };
}

function buildPoolkeeperRig(faceTex) {
  const root = new Grp(), cloakM = stdM(0x262422, 0.88, 0.04);
  const boneMat = stdM(0xe8e1d2, 0.48, 0.04, { emissive: 0x453f36, emissiveIntensity: 0.26 });
  const escM = stdM(0xd4cbb9, 0.62, 0.05, { emissive: 0x1e1b17, emissiveIntensity: 0.14 });
  const faceMat = stdM(0xf0eadc, 0.46, 0.04, { map: faceTex, emissive: 0x484238, emissiveIntensity: 0.28 });
  const socketM = stdM(0x0b0b0c, 0.92, 0.02);

  const sg = new Cyl(0.13, 0.47, 2.24, 24, 16, false), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), t = (y + 1.12) / 2.24, ang = Math.atan2(z, x);
    const body = (1 - 0.34 * sin(t * PI) + (t < 0.24 ? (0.24 - t) * 0.66 : 0)) * (t > 0.86 ? max(0.42, 1 - (t - 0.86) * 3.4) : 1);
    const pleat = 1 + 0.13 * sin(ang * 7 + t * 2.2) * (1 - t * 0.5);
    const shoulder = t > 0.68 && t <= 0.9 ? 1 + sin((t - 0.68) / 0.22 * PI) * 0.34 : 1;
    sp.setXYZ(i, x * body * pleat * shoulder, t < 0.06 ? y + sin(ang * 5) * 0.06 : y, z * body * pleat * 0.8 + (t > 0.62 ? Math.pow(t - 0.62, 1.35) * 0.42 : 0));
  }
  sg.computeVertexNormals(); addM(root, sg, cloakM, 0, 1.12, 0);
  sphM(root, 0.3, 16, 12, cloakM, 0, 2.02, 0.05).scale.set(1.18, 0.72, 0.9); // shoulder mantle
  cylM(root, 0.052, 0.08, 0.34, 10, boneMat, 0, 2.34, 0.16, 0.32);

  const head = new Grp(); head.position.set(0, 2.58, 0.24);
  sphM(head, 0.27, 16, 14, cloakM, 0, 0.03, -0.11, -0.2).scale.set(0.92, 1.3, 0.86); // hood mass behind mask
  sphM(head, 0.21, 18, 16, faceMat, 0, 0, 0.03, 0, -HPI).scale.set(0.64, 1.3, 0.78); // porcelain mask
  for (const sx of [-1, 1]) sphM(head, 0.04, 10, 10, socketM, sx * 0.054, 0.035, 0.152).scale.set(0.55, 1.2, 0.22); // recessed sockets
  addM(head, new Cone(0.26, 0.62, 12), cloakM, 0, -0.28, -0.2, -0.42).scale.set(1.05, 1, 0.74); // hood drape
  root.add(head);

  const arm = (side) => {
    const sh = new Grp(); sh.position.set(side * 0.31, 2.06, 0.1);
    sphM(sh, 0.135, 12, 10, cloakM, 0, 0.02, 0).scale.set(1, 1.25, 1); // shoulder ball under mantle
    cylM(sh, 0.098, 0.07, 0.74, 12, cloakM, 0, -0.37, 0); // thick drenched sleeve
    const elb = new Grp(); elb.position.y = -0.74;
    sphM(elb, 0.072, 10, 8, cloakM); // elbow joint
    cylM(elb, 0.07, 0.052, 0.5, 12, cloakM, 0, -0.25, 0);
    cylM(elb, 0.045, 0.033, 0.3, 10, boneMat, 0, -0.65, 0); // pale forearm
    const h = new Grp(); h.position.y = -0.82;
    sphM(h, 0.062, 10, 8, boneMat, 0, -0.03, 0.01).scale.set(0.78, 1.3, 0.42); // palm
    for (let f = -1.5; f <= 1.5; f += 1) { // bent knuckles, fingers curling shut
      const f1 = cylM(h, 0.016, 0.012, 0.15, 7, boneMat, f * 0.03, -0.13, 0.02, 0.55, 0, f * 0.07);
      cylM(f1, 0.012, 0.008, 0.11, 6, boneMat, 0, -0.1, 0.03, 0.75);
    }
    cylM(h, 0.016, 0.01, 0.11, 7, boneMat, side * 0.055, -0.05, 0.025, 0.35, 0, side * -0.5); // thumb
    elb.add(h); sh.add(elb); root.add(sh); return { sh, elb, h };
  };

  // Escape arm: shoulder -> sleeve -> elbow -> wrist, fingers hooked round the jamb.
  const eg = new Grp(); eg.visible = false;
  const seg = (r0, r1, m) => { const g = new Cyl(r0, r1, 1, 12); g.rotateX(HPI); return new THREE.Mesh(g, m); };
  const up = seg(0.092, 0.07, cloakM), elb = new THREE.Mesh(new Sph(0.07, 10, 8), cloakM), cuff = seg(0.068, 0.054, cloakM), fore = seg(0.047, 0.035, escM);
  const hand = new Grp();
  sphM(hand, 0.07, 12, 10, escM, 0.03, 0, 0.02).scale.set(0.72, 1.45, 0.9); // palm wrapped on jamb edge
  for (let f = 0; f < 4; f++) {
    const fy = 0.078 - f * 0.052;
    cylM(hand, 0.017, 0.013, 0.17, 7, escM, -0.05, fy, -0.01, 0, 0, HPI + (f - 1.5) * 0.05); // proximal across the gap
    cylM(hand, 0.013, 0.009, 0.12, 6, escM, -0.14, fy - 0.008, -0.065, HPI * 0.88, 0, 0.25); // distal hooked back
  }
  cylM(hand, 0.017, 0.011, 0.13, 7, escM, 0.005, 0.115, -0.01, 0.3, 0, PI * 0.3); // thumb over the top
  eg.add(up, elb, cuff, fore, hand);
  return { root, head, faceMat, boneMat, lArm: arm(-1), rArm: arm(1), escArm: { group: eg, up, elb, cuff, fore, hand } };
}

function buildDynamoLamp(glowTex) {
  const g = new Grp(), br = stdM(0xc8984c, 0.34, 0.68), ir = stdM(0x2c2c30, 0.52, 0.48), lensMat = basM(0xffe2a0);
  cylM(g, 0.034, 0.038, 0.25, 14, ir, 0, 0, 0, HPI); for (const z of [-0.07, 0.01, 0.08]) addM(g, new Tor(0.039, 0.005, 6, 14), br, 0, 0, z);
  cylM(g, 0.064, 0.038, 0.078, 16, br, 0, 0, -0.15, HPI); addM(g, new Tor(0.064, 0.007, 8, 16), br, 0, 0, -0.19);
  for (const rx of [0, HPI]) addM(g, new Tor(0.058, 0.0035, 6, 14, PI), br, 0, 0, -0.195, rx, HPI);
  addM(g, new THREE.CircleGeometry(0.058, 16), lensMat, 0, 0, -0.186, 0, PI);
  const halo = glowSp(g, glowTex, 0xffd57c, 0.32, 0.82, 0, 0, -0.22);
  for (const z of [-0.09, 0.07]) boxM(g, 0.012, 0.058, 0.014, br, 0, 0.054, z);
  cylM(g, 0.013, 0.013, 0.18, 10, stdM(0x5c4834, 0.72, 0.1), 0, 0.086, -0.01, HPI);
  const cp = new Grp(); cp.position.set(-0.044, -0.004, 0.01);
  cylM(cp, 0.014, 0.014, 0.014, 10, br, 0, 0, 0, 0, 0, HPI); boxM(cp, 0.01, 0.074, 0.012, br, -0.01, -0.032, 0); cylM(cp, 0.01, 0.01, 0.042, 8, br, -0.028, -0.064, 0, 0, 0, HPI);
  g.add(cp); g.scale.setScalar(0.68); g.position.set(0.41, -0.29, -0.56); g.rotation.set(0.05, 0.25, -0.05);
  return { group: g, crank: cp, lensMat, halo };
}

function buildAbandonedProp(prop, baseY, m, signTex, clockTex) {
  const g = new Grp(); g.position.set(prop.x, baseY, prop.z); g.rotation.y = prop.ry || 0; let signMesh = null;
  if (prop.kind === 'locker') [[1.06, 1.92, 0.44, m.locker, 0, 0.96, 0], [0.46, 1.76, 0.04, m.dark, -0.26, 0.96, 0.23], [0.46, 1.76, 0.04, m.dark, 0.38, 0.94, 0.36, 0, 0.58, -0.03], [0.24, 0.46, 0.05, m.towel, 0.16, 1.06, 0.18, 0.12, 0.1, 0.08], [0.14, 0.07, 0.02, m.brass, -0.26, 1.66, 0.26]].forEach((a) => boxM(g, ...a));
  else if (prop.kind === 'bench') { for (const lx of [-0.58, 0.58]) boxM(g, 0.08, 0.46, 0.36, m.dark, lx, 0.23, 0); for (const sz of [-0.11, 0, 0.11]) boxM(g, 1.44, 0.05, 0.09, m.wood, 0, 0.48, sz); boxM(g, 0.36, 0.09, 0.28, m.towel, -0.36, 0.54, 0.02, 0, 0.16); boxM(g, 0.28, 0.26, 0.05, m.towel, -0.36, 0.37, 0.19, 0.18, 0.12); cylM(g, 0.038, 0.042, 0.22, 8, m.bottle, 0.36, 0.61, -0.04); cylM(g, 0.034, 0.038, 0.19, 8, m.bottle, 0.52, 0.54, 0.08, 0.1, 0.4, HPI); }
  else if (prop.kind === 'bucket') { cylM(g, 0.21, 0.15, 0.38, 12, m.locker, 0, 0.19, 0); addM(g, new Tor(0.21, 0.012, 6, 14), m.brass, 0, 0.38, 0, HPI); cylM(g, 0.024, 0.024, 1.54, 6, m.wood, 0.18, 0.76, -0.04, 0.08, 0, -0.24); sphM(g, 0.14, 8, 6, m.towel, 0.02, 0.28, 0).scale.set(1.1, 0.7, 1.1); }
  else if (prop.kind === 'tiles') { for (let i = 0; i < 6; i++) { const a = i * 1.12; boxM(g, 0.28 + (i % 3) * 0.08, 0.035, 0.2 + (i % 2) * 0.09, i % 2 ? m.tile : m.towel, cos(a) * 0.36, 0.02 + (i % 2) * 0.015, sin(a) * 0.3, (i % 3 - 1) * 0.14, a, (i % 2) * 0.1); } }
  else if (prop.kind === 'shoe') { boxM(g, 0.14, 0.036, 0.34, m.dark, 0, 0.018, 0); boxM(g, 0.13, 0.095, 0.2, m.shoe, 0, 0.072, 0.04, 0.08); cylM(g, 0.056, 0.06, 0.13, 8, m.shoe, 0, 0.095, -0.08); }
  else if (prop.kind === 'duckboard') { for (let s = -2; s <= 2; s++) boxM(g, 0.92, 0.035, 0.11, m.wood, 0, 0.03, s * 0.15, 0.04, 0, -0.05); boxM(g, 0.24, 0.045, 0.18, m.towel, 0.18, 0.06, -0.08, 0, 0.4); }
  else if (prop.kind === 'clock') { cylM(g, 0.3, 0.3, 0.07, 18, m.brass, 0, 2.54, 0.02, HPI); addM(g, new Pln(0.5, 0.5), stdM(0xf0eadc, 0.44, 0.08, { map: clockTex }), 0, 2.54, 0.06); }
  else if (prop.kind === 'sign') signMesh = addM(g, new Pln(0.98, 0.48), stdM(0xffffff, 0.44, 0.16, { map: signTex }), 0, 1.72, 0.04);
  return { grp: g, signMesh };
}

function buildLiftDoors(baths, tex, pipeM, brassM) {
  const g = new Grp(); g.position.set(baths.lift.x, 0, baths.lift.z);
  const dm = stdM(0x525256, 0.54, 0.18, { map: tex.door });
  boxM(g, 2.94, 0.52, 0.5, brassM, 0, 3.12, 1); boxM(g, 0.38, 3.22, 0.56, pipeM, -1.38, 1.6, 1); boxM(g, 0.38, 3.22, 0.56, pipeM, 1.38, 1.6, 1);
  const left = boxM(g, 1.26, 3.06, 0.18, dm, -0.63, 1.52, 1), right = boxM(g, 1.26, 3.06, 0.18, dm, 0.63, 1.52, 1);
  for (const d of [left, right]) { for (const ry of [-0.95, 0, 0.95]) boxM(d, 1.24, 0.085, 0.22, brassM, 0, ry, 0); boxM(d, 0.085, 3, 0.22, brassM, d === left ? 0.59 : -0.59, 0, 0); }
  const beacon = basM(0x8c6228); sphM(g, 0.14, 10, 8, beacon, 0, 3.38, 1.15);
  const dawnMat = basM(0xffffff, { map: tex.dawn, transparent: true, opacity: 0 }); addM(g, new Pln(6, 5), dawnMat, 0, 2, 3.1, 0, PI);
  const halo = glowSp(g, tex.glow, 0xffe0a0, 5, 0, 0, 1.85, 2.55), floor = reflPln(g, tex.refl, 0xf2c268, 4.8, 0, 0, baths.waterY + 0.18, 0.25);
  const rays = new Grp(); rays.visible = false; addM(rays, new Pln(2.6, 3.2), basM(0xffebc0, { map: tex.glow, opacity: 0.22, side: THREE.DoubleSide, ...ADD }), -0.1, 1.75, 0.55, 0.18, 0.32, 0.22);
  g.add(rays); return { grp: g, left, right, beacon, dawnMat, halo, floor, rays };
}

function buildBathTextures() {
  const mk = (sz, fn, rx = 1, ry = 1, w = sz, h = sz, cl = false) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = cl ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const stops = (g, arr) => { arr.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const rf = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const wall = mk(256, (c, s) => {
    rf(c, 0, 0, s, s, '#202022'); const rw = s / 6, rh = s / 12;
    for (let r = 0; r < 12; r++) for (let col = -1; col <= 6; col++) { const v = 60 + ((r * 19 + col * 37) & 23), x = col * rw + (r % 2) * rw * 0.5; rf(c, x + 2, r * rh + 2, rw - 4, rh - 4, `rgb(${v + 2},${v + 1},${v})`); rf(c, x + 3, r * rh + 3, rw - 6, 2, 'rgba(240,235,224,.14)'); }
    rf(c, 0, s * 0.62, s, s * 0.38, stops(c.createLinearGradient(0, s * 0.62, 0, s), [[0, 'rgba(24,24,26,0)'], [1, 'rgba(18,18,20,.56)']])); rf(c, 0, 12, s, 6, 'rgba(222,162,70,.56)');
  });
  const floor = mk(256, (c, s) => { rf(c, 0, 0, s, s, '#2e2c2a'); for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) rf(c, x + 2, y + 2, 28, 28, (x / 32 + y / 32) % 2 ? '#3d3b38' : '#504e4a'); }, 16, 16);
  const curb = mk(128, (c, s) => { rf(c, 0, 0, s, s, '#2c2c2f'); for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) { const v = 56 + ((x + y) & 15); rf(c, x + 2, y + 2, 28, 28, `rgb(${v + 1},${v},${v - 1})`); } }, 2, 2);
  const water = mk(256, (c, s) => { rf(c, 0, 0, s, s, '#35322e'); c.strokeStyle = 'rgba(228,222,210,.12)'; c.lineWidth = 2; for (let y = 8; y < s; y += 16) { c.beginPath(); for (let x = 0; x <= s; x += 16) c.lineTo(x, y + sin(x * 0.08 + y) * 3); c.stroke(); } }, 12, 12);
  const sign = mk(256, (c, w, h) => { rf(c, 0, 0, w, h, '#232326'); c.strokeStyle = '#dfa03a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.textAlign = 'center'; c.fillStyle = '#f2ece0'; c.font = 'bold 32px monospace'; c.fillText('2.4M DEEP', w / 2, 54); c.fillStyle = '#ebb04a'; c.font = 'bold 17px monospace'; c.fillText('KEEP LIGHT LOW', w / 2, 92); }, 1, 1, 256, 128, true);
  const clock = mk(128, (c) => { c.fillStyle = '#ded8ca'; c.beginPath(); c.arc(64, 64, 61, 0, PI * 2); c.fill(); c.strokeStyle = '#1c1c1e'; c.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; c.beginPath(); c.moveTo(64 + cos(a) * 44, 64 + sin(a) * 44); c.lineTo(64 + cos(a) * 54, 64 + sin(a) * 54); c.stroke(); } c.beginPath(); c.moveTo(64, 64); c.lineTo(92, 66); c.moveTo(64, 64); c.lineTo(72, 102); c.stroke(); }, 1, 1, 128, 128, true);
  const door = mk(256, (c, s) => { rf(c, 0, 0, s, s, '#38383c'); c.strokeStyle = '#1e1e21'; c.lineWidth = 8; c.strokeRect(18, 18, s - 36, s * 0.42); c.strokeRect(18, s * 0.52, s - 36, s * 0.4); rf(c, 24, 24, s - 48, s * 0.36, '#4c4c52'); rf(c, 24, s * 0.55, s - 48, s * 0.34, '#4c4c52'); c.fillStyle = '#c8984c'; for (let y = 14; y < s; y += 28) { c.beginPath(); c.arc(10, y, 3.2, 0, PI * 2); c.arc(s - 10, y, 3.2, 0, PI * 2); c.fill(); } c.strokeStyle = 'rgba(235,228,214,.14)'; c.lineWidth = 2; for (let x = 32; x < s - 32; x += 20) { c.beginPath(); c.moveTo(x, 28); c.lineTo(x + 8, s - 28); c.stroke(); } });
  const face = mk(256, (c, s) => { rf(c, 0, 0, s, s, stops(c.createRadialGradient(128, 108, 16, 128, 128, 138), [[0, '#eee8da'], [0.7, '#d2cab9'], [1, '#6c675e']])); for (const [ex, t] of [[97, -0.14], [159, 0.14]]) { c.fillStyle = stops(c.createRadialGradient(ex, 110, 3, ex, 110, 25), [[0, '#09090a'], [0.52, 'rgba(18,18,20,.92)'], [1, 'rgba(30,28,26,0)']]); c.beginPath(); c.ellipse(ex, 110, 13, 25, t, 0, PI * 2); c.fill(); } c.strokeStyle = 'rgba(22,21,19,.82)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(161, 31); c.lineTo(148, 87); c.lineTo(169, 143); c.lineTo(156, 215); c.stroke(); });
  const glow = mk(128, (c, s) => rf(c, 0, 0, s, s, stops(c.createRadialGradient(64, 64, 2, 64, 64, 64), [[0, 'rgba(255,252,240,1)'], [0.28, 'rgba(255,232,178,.8)'], [0.62, 'rgba(245,182,78,.24)'], [1, 'rgba(245,175,70,0)']])));
  const refl = mk(128, (c, s) => { c.clearRect(0, 0, s, s); for (let y = 14; y < 114; y += 11) { const dy = abs(y - 64) / 56, a = max(0, 1 - dy * dy) * 0.45, w = (1 - dy * 0.45) * 59; rf(c, 64 - w, y, w * 2, 3, stops(c.createLinearGradient(64 - w, y, 64 + w, y), [[0, 'rgba(245,182,78,0)'], [0.5, `rgba(255,224,158,${a.toFixed(2)})`], [1, 'rgba(245,182,78,0)']])); } });
  const moth = mk(64, (c, s) => { c.clearRect(0, 0, s, s); c.fillStyle = '#ffe4a6'; c.beginPath(); c.moveTo(32, 28); c.quadraticCurveTo(8, 5, 4, 27); c.quadraticCurveTo(12, 46, 29, 37); c.moveTo(32, 28); c.quadraticCurveTo(56, 5, 60, 27); c.quadraticCurveTo(52, 46, 35, 37); c.fill(); rf(c, 30, 22, 4, 22, '#5c401a'); }, 1, 1, 64, 64, true);
  const ripple = mk(128, (c, s) => { c.clearRect(0, 0, s, s); c.strokeStyle = 'rgba(235,212,164,.52)'; c.lineWidth = 2.6; c.beginPath(); c.arc(64, 64, 54, 0, PI * 2); c.stroke(); });
  const dawn = mk(256, (c, s) => rf(c, 0, 0, s, s, stops(c.createLinearGradient(0, 0, 0, s), [[0, '#3a3022'], [0.32, '#9c7640'], [0.68, '#e8bc6a'], [1, '#fcecc2']])), 1, 1, 256, 256, true);
  return { wall, floor, curb, water, sign, clock, door, face, glow, refl, moth, ripple, dawn };
}

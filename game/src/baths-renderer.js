// baths-renderer.js — First-person Three.js renderer, flooded Vesper Baths.
import * as THREE from 'three';
import { TILE, TILE_SIZE, WALL_HEIGHT } from './vesper-baths.js';
const { BoxGeometry: Box, CylinderGeometry: Cyl, PlaneGeometry: Pln, SphereGeometry: Sph, TorusGeometry: Tor, ConeGeometry: Cone, Group: Grp, Vector3: V3, Mesh, Color, PointLight, InstancedMesh, DoubleSide, Object3D, MeshStandardMaterial, MeshBasicMaterial } = THREE;
const { sin, cos, abs, min, max, hypot, PI } = Math, HPI = PI * .5;
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const stdM = (c, r = .5, m = .12, ex = {}) => new MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...ex });
const basM = (c, ex = {}) => new MeshBasicMaterial({ color: c, ...ex });
const addM = (p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
const boxM = (p, w, h, d, m, x, y, z, rx, ry, rz) => addM(p, new Box(w, h, d), m, x, y, z, rx, ry, rz);
const cylM = (p, a, b, h, s, m, x, y, z, rx, ry, rz) => addM(p, new Cyl(a, b, h, s), m, x, y, z, rx, ry, rz);
const sphM = (p, r, w, h, m, x, y, z, rx, ry, rz) => addM(p, new Sph(r, w, h), m, x, y, z, rx, ry, rz);
const glowSp = (p, map, color, sz, op, x = 0, y = 0, z = 0) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity: op, ...ADD })); s.position.set(x, y, z); s.scale.set(sz, sz, 1); p.add(s); return s; };
const reflPln = (p, map, color, sz, op, x = 0, y = 0, z = 0) => addM(p, new Pln(sz, sz), basM(color, { map, opacity: op, ...ADD }), x, y, z, -HPI);
const placeLimb = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); m.scale.set(1, 1, max(.05, a.distanceTo(b))); };
export function createBathsRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.27;
  const scene = new THREE.Scene(); scene.background = new Color(0x161513); scene.fog = new THREE.FogExp2(0x161513, .02);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / max(1, innerHeight), .1, 75); scene.add(camera);
  const tex = buildBathTextures();
  const hemi = new THREE.HemisphereLight(0xcfc8ba, 0x5c5952, 1.1); scene.add(hemi);
  const sky = new THREE.DirectionalLight(0xc4beb2, .28); sky.position.set(5, 16, 7); scene.add(sky);
  const spot = new THREE.SpotLight(0xffc35e, 17, 36, .46, .32, 1), spotTgt = new Object3D();
  scene.add(spot, spotTgt); spot.target = spotTgt;
  const beam = buildVolumetricBeam(tex.glow); scene.add(beam.group, beam.motes);
  const lamp = buildDynamoLamp(tex.glow); camera.add(lamp.group);
  const poolLt = new PointLight(0xffc664, 6.4, 17, 1.15), accLt = new PointLight(0xe5a43e, 4.2, 16, 1.2);
  const fillLt = new PointLight(0xd8cdb8, 2.2, 14, 1.25); scene.add(poolLt, accLt, fillLt);
  const poolSp = glowSp(scene, tex.glow, 0xffd788, 3.9, .42), poolRf = reflPln(scene, tex.refl, 0xf2b44e, 5.4, .2);
  const kr = buildPoolkeeperRig(tex.face); scene.add(kr.root, kr.escArm.group);
  const world = new Grp(); scene.add(world);
  let wing = null;
  const dummy = new Object3D(), [vTip, vHit, vDir, vSide, vUp, vSh, vElb, vCuff, vWr] = Array.from({ length: 9 }, () => new V3());
  const disposeGroup = (g) => { while (g.children.length) { const ch = g.children[0]; g.remove(ch); ch.traverse?.((n) => { n.geometry?.dispose(); (Array.isArray(n.material) ? n.material : [n.material]).forEach((m) => m?.dispose()); }); } };
  const inst = (geo, mat, list, fn) => {
    if (!list.length) return;
    const im = new InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); fn(it, dummy, i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.instanceMatrix.needsUpdate = true; world.add(im);
  };
  function loadWing(b, cfg) {
    disposeGroup(world);
    const hid = cfg.haunting.id, span = b.size * TILE_SIZE, wy = b.waterY, curbH = wy + .14;
    scene.fog.density = hid === 'steam_surge' ? .04 : .02;
    const wt = cfg.wing.wallTint, wLum = ((wt >> 16 & 255) + (wt >> 8 & 255) + (wt & 255)) / 3, wScale = .8 + (wLum - 31) * .024;
    const wallM = stdM(new Color(0xbdb5a6).multiplyScalar(wScale).getHex(), .5, .1, { map: tex.wall }), pilM = stdM(new Color(0xcac2b0).multiplyScalar(wScale).getHex(), .46, .12, { map: tex.wall });
    const curbM = stdM(0x74726e, .62, .1, { map: tex.curb }), pipeM = stdM(0x5c5b59, .48, .45), brassM = stdM(0xc8984c, .36, .65);
    const pm = { locker: stdM(0x4c4b49, .58, .34), dark: stdM(0x343436, .54, .38), wood: stdM(0x5c4c3c, .76, .06), towel: stdM(0xc8c2b4, .9, .03), bottle: stdM(0xdc9e3e, .2, .2, { emissive: 0x4d300b, emissiveIntensity: .45 }), tile: stdM(0x827f78, .5, .1), shoe: stdM(0x342d26, .68, .12), brass: brassM };
    const walls = [], pillars = [], walks = [], lintels = [], pipes = [], rails = [];
    const solid = (x, z) => { const t = b.getTile(x, z); return t === TILE.WALL || t === TILE.PILLAR; };
    for (let gz = 0; gz < b.size; gz++) for (let gx = 0; gx < b.size; gx++) {
      const t = b.getTile(gx, gz), pos = b.tileCenter(gx, gz);
      if (t === TILE.WALL) walls.push(pos);
      else if (t === TILE.PILLAR) pillars.push(pos);
      else {
        if (t === TILE.WALKWAY || t === TILE.GLASS || t === TILE.LIFT) { walks.push({ pos, glass: t === TILE.GLASS }); if (b.getTile(gx, gz - 1) === TILE.WATER && (gx + gz) % 2 === 0) rails.push({ x: pos.x, z: pos.z - TILE_SIZE * .44 }); }
        const lr = solid(gx - 1, gz) && solid(gx + 1, gz), fb = solid(gx, gz - 1) && solid(gx, gz + 1);
        if (lr !== fb) lintels.push({ x: pos.x, z: pos.z, ry: fb ? HPI : 0 });
      }
    }
    for (let gz = 3; gz <= b.size - 4; gz += 4) pipes.push({ x: 0, z: b.tileCenter(b.mid, gz).z, ry: 0, len: span - TILE_SIZE * 1.7 });
    for (let gx = 5; gx <= b.size - 5; gx += 6) pipes.push({ x: b.tileCenter(gx, b.mid).x, z: 0, ry: HPI, len: span - TILE_SIZE * 1.7, drop: true });
    inst(new Box(TILE_SIZE, WALL_HEIGHT, TILE_SIZE), wallM, walls, (p, d) => d.position.set(p.x, WALL_HEIGHT * .5, p.z));
    inst(new Box(TILE_SIZE * .52, WALL_HEIGHT, TILE_SIZE * .52), pilM, pillars, (p, d) => d.position.set(p.x, WALL_HEIGHT * .5, p.z));
    inst(new Box(TILE_SIZE, .96, TILE_SIZE * .58), pilM, lintels, (l, d) => { d.position.set(l.x, WALL_HEIGHT - .48, l.z); d.rotation.y = l.ry; });
    inst(new Box(TILE_SIZE * .96, curbH, TILE_SIZE * .96), curbM, walks, (w, d) => d.position.set(w.pos.x, curbH * .5, w.pos.z));
    inst(new Cyl(.065, .065, TILE_SIZE * 1.6, 8), pipeM, pipes, (p, d) => { d.position.set(p.x, WALL_HEIGHT - (p.drop ? .44 : .24), p.z); d.rotation.set(0, p.ry, HPI); d.scale.set(1, p.len / (TILE_SIZE * 1.6), 1); });
    inst(new Box(TILE_SIZE * .72, .055, .055), brassM, rails, (r, d) => d.position.set(r.x, curbH + .62, r.z));
    const shards = []; for (const w of walks) if (w.glass) for (let k = 0; k < 5; k++) shards.push({ x: w.pos.x + cos(k * 1.3) * .7, z: w.pos.z + sin(k * 1.3) * .7, a: k * 1.7 });
    inst(new Cone(.15, .05, 3), stdM(0xdcd7cc, .16, .55, { emissive: 0x423e36 }), shards, (s, d) => { d.position.set(s.x, curbH + .03, s.z); d.rotation.set(.1, s.a, .08); });
    addM(world, new Pln(span, span), stdM(0xa8a294, .74, .06, { map: tex.floor }), 0, 0, 0, -HPI);
    addM(world, new Pln(span, span), stdM(0x33302b, .16, .16, { map: tex.water, transparent: true, opacity: .62 }), 0, wy, 0, -HPI);
    addM(world, new Pln(span, span), stdM(0x272522, .88, .06), 0, WALL_HEIGHT, 0, HPI);
    const signMeshes = [];
    for (const prop of b.props || []) { const b = buildAbandonedProp(prop, prop.kind === 'duckboard' ? wy : curbH, pm, tex.sign, tex.clock); if (b.signMesh) signMeshes.push(b.signMesh); world.add(b.grp); }
    const breakers = b.breakers.map((br) => {
      const g = new Grp(); g.position.set(br.x, 0, br.z); boxM(g, .66, 1.88, .4, pipeM, 0, .94, 0); boxM(g, .52, .74, .44, curbM, 0, 1.32, 0);
      const bulb = basM(0xd98e2b); sphM(g, .11, 10, 8, bulb, 0, 1.88, .15);
      world.add(g); return { br, bulb, halo: glowSp(g, tex.glow, 0xeca43c, 1.45, .68, 0, 1.88, .2), refl: reflPln(g, tex.refl, 0xe89c36, 2.8, .22, 0, wy + .03, 0) };
    });
    const emCol = hid === 'ember_emergency' ? 0xd98022 : 0xe8a440;
    const emergencies = b.emergencies.map((em) => {
      const g = new Grp(); g.position.set(em.x, 0, em.z); cylM(g, .05, .05, 1, 6, pipeM, 0, WALL_HEIGHT - .5, 0);
      const bulb = basM(emCol); sphM(g, .14, 10, 8, bulb, 0, WALL_HEIGHT - 1.02, 0);
      world.add(g); return { em, bulb, halo: glowSp(g, tex.glow, emCol, 2.1, em.lit ? .68 : 0, 0, WALL_HEIGHT - 1.02, 0), refl: reflPln(g, tex.refl, emCol, 3.6, em.lit ? .2 : 0, 0, wy + .025, 0) };
    });
    const spW = basM(0xfff6d8), spA = basM(0xffc95e);
    const live = b.liveTiles.map((lt) => {
      const g = new Grp(); g.position.set(lt.x, 0, lt.z); boxM(g, .26, .34, .22, pipeM, -.32, WALL_HEIGHT - .24, -.14);
      const pts = [[-.32, WALL_HEIGHT - .35, -.14], [-.22, WALL_HEIGHT * .6, .02], [-.08, wy + .9, .1], [.04, wy + .34, .05], [.08, wy + .05, 0]].map((p) => new V3(...p));
      addM(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, .036, 7, false), stdM(0x1b1b1d, .45, .22));
      cylM(g, .048, .048, .14, 8, brassM, .07, wy + .11, .02, .25, 0, -.28);
      const arc = new Grp();
      [[.52, .04, .12], [-.44, .04, .18], [.18, .05, -.32], [-.3, .05, -.26]].forEach(([ex, ey, ez], k) => {
        let a = new V3(.08, wy + .14, 0);
        for (let j = 1; j <= 3; j++) {
          const t = j / 3, jit = j < 3 ? sin(k * 7.3 + j * 2.9) * .07 : 0;
          const b = new V3(.08 + (ex - .08) * t + jit, wy + .14 + (ey - .14) * t + (j < 3 ? .05 : 0), ez * t + cos(k * 5.1 + j * 2.2) * (j < 3 ? .05 : 0));
          const m = new Mesh(new Box(.008, .008, a.distanceTo(b)), k % 2 ? spA : spW);
          m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); arc.add(m); a = b;
        }
      });
      g.add(arc); world.add(g);
      return { lt, arc, sp: glowSp(g, tex.glow, 0xffe49c, 1.45, .92, .08, wy + .18, 0), ring: addM(g, new Pln(1.5, 1.5), basM(0xffd072, { map: tex.ripple, opacity: .72, ...ADD }), .08, wy + .036, 0, -HPI), halo: reflPln(g, tex.refl, 0xf2ad3e, 2.6, .4, .08, wy + .03, 0) };
    });
    b.valves.forEach((v) => { const g = new Grp(); g.position.set(v.x, 0, v.z); cylM(g, .08, .08, WALL_HEIGHT, 8, pipeM, 0, WALL_HEIGHT * .5, 0); addM(g, new Tor(.24, .036, 8, 16), brassM, 0, 1.38, .14); world.add(g); });
    const mothM = basM(0xffe192, { map: tex.moth, transparent: true, side: DoubleSide, depthWrite: false });
    const moths = b.moths.map((m) => { const g = new Grp(); g.position.set(m.x, m.y, m.z); const w = addM(g, new Pln(.46, .34), mothM); world.add(g); return { m, grp: g, wing: w }; });
    const lift = buildLiftDoors(b, tex, pipeM, brassM); world.add(lift.grp);
    const mothN = hid === 'moth_swarm' ? 44 : 26, ambMoths = new InstancedMesh(new Pln(.15, .11), mothM, mothN);
    const ambData = Array.from({ length: mothN }, (_, i) => ({ a: ((i * 73) % 360) * .01745, r: .34 + ((i * 29) % 19) * .12, y: -.68 + ((i * 41) % 17) * .095, sp: .9 + (i % 7) * .28, b: i < 18, t: .14 + ((i * 37) % 79) * .0102 }));
    world.add(ambMoths);
    const steam = Array.from({ length: hid === 'steam_surge' ? 16 : 10 }, (_, i) => { const sp = glowSp(world, tex.glow, 0x9a958a, 3.8, hid === 'steam_surge' ? .16 : .1, ((i * 19) % 11 - 5) * TILE_SIZE, wy + 1.15 + (i % 3) * .45, ((i * 13) % 11 - 5) * TILE_SIZE); sp.scale.set(4.6, 2.4, 1); return { sp, y: sp.position.y, ph: i * .9 }; });
    const ripples = Array.from({ length: 6 }, (_, i) => ({ m: addM(world, new Pln(1, 1), basM(0xe8d5aa, { map: tex.ripple, transparent: true, opacity: .24, depthWrite: false }), 0, wy + .028, 0, -HPI), age: i * .4, max: 2.4, x: 0, z: 0 }));
    const flares = Array.from({ length: 6 }, () => { const g = new Grp(); g.visible = false; cylM(g, .035, .035, .28, 6, basM(0xffe09c), 0, 0, 0, 0, 0, HPI); world.add(g); return { g, glow: glowSp(g, tex.glow, 0xffbe52, 2.4, .92), refl: reflPln(g, tex.refl, 0xf2ad3e, 4.2, .34, 0, -.02, 0) }; });
    wing = { signMeshes, breakers, emergencies, live, moths, lift, ambMoths, ambData, steam, ripples, flares };
  }
  function renderFrame(state, tSec) {
    if (!wing) return;
    const { player: p, keeper: k, registry: reg, baths: b, nightConfig: cfg, mode, escapeStage: esc } = state, wy = b.waterY;
    for (const sm of wing.signMeshes) sm.scale.x = p.mirroredSigns ? -1 : 1;
    let lampOn = false, beamDist = 8;
    if (esc) {
      hemi.intensity = 2.0; renderer.toneMappingExposure = 1.22;
      camera.position.set(esc.camX, esc.camY, esc.camZ); camera.rotation.order = 'YXZ'; camera.rotation.set(esc.pitch, esc.yaw, 0); camera.updateMatrixWorld();
      lamp.group.visible = beam.group.visible = beam.motes.visible = poolSp.visible = poolRf.visible = false;
      spot.intensity = 1.5; spot.position.set(esc.camX - .1, esc.camY + .2, esc.camZ); spotTgt.position.set(b.lift.x - .25, 1.5, b.lift.z + 1);
      poolLt.color.setHex(0xffdf9e); poolLt.intensity = 3.2; poolLt.position.set(b.lift.x + .1, 2, b.lift.z + 2.45);
      accLt.color.setHex(0xffcf7a); accLt.intensity = 2.2; accLt.position.set(b.lift.x - .55, 1.75, b.lift.z + .15);
      kr.faceMat.emissiveIntensity = .1; kr.boneMat.emissiveIntensity = .16;
    } else {
      kr.faceMat.emissiveIntensity = .13; kr.boneMat.emissiveIntensity = .1;
      // Cover sits a touch brighter so the room reads behind the masthead;
      // death lifts the shadows so the room survives behind the card.
      // Play keeps the darker grade the cone needs.
      hemi.intensity = mode === 'death' ? 2.7 : mode === 'cover' ? 1.05 : 1.38;
      renderer.toneMappingExposure = mode === 'death' ? 1.38 : mode === 'cover' ? 1.2 : 1.16;
      const bob = sin(p.bobPhase) * (p.sprinting ? .05 : .022);
      camera.position.set(p.x, p.y + bob, p.z); fillLt.position.set(p.x, p.y + .4, p.z); fillLt.intensity = mode === 'play' ? .65 : mode === 'death' ? 2.2 : mode === 'cover' ? .18 : .5; camera.rotation.order = 'YXZ'; camera.rotation.set(p.pitch, p.yaw, cos(p.bobPhase * .5) * .01); camera.updateMatrixWorld();
      lamp.group.visible = mode === 'play' || mode === 'cover'; lamp.group.position.set(.41 + cos(p.bobPhase * .5) * .008, -.29 + abs(bob) * .3, -.56);
      lamp.crank.rotation.z = p.crankAngle; lamp.lensMat.color.setHex(p.lampOn ? cfg.lens.color : 0x2e2d2b); lamp.halo.visible = Boolean(p.lampOn); lamp.group.updateMatrixWorld(true);
      const lp = reg.pools.find((x) => x.id === reg.lampPoolId), lh = p.lampHit; lampOn = Boolean(lp?.active);
      const br = lampOn ? (lp.effectiveBrightness ?? lp.brightness) : 0;
      vTip.set(mode === 'play' || mode === 'cover' ? 0 : -.66, mode === 'play' || mode === 'cover' ? .01 : -.44, mode === 'play' || mode === 'cover' ? -.19 : -.42).applyMatrix4(mode === 'play' || mode === 'cover' ? lamp.group.matrixWorld : camera.matrixWorld);
      vHit.set(lh.x, lh.y, lh.z); vDir.subVectors(vHit, vTip); beamDist = max(.6, vDir.length()); vDir.divideScalar(beamDist);
      spot.position.copy(vTip); spotTgt.position.copy(vHit); spot.color.setHex(cfg.lens.color); spot.angle = cfg.lens.spotAngle; spot.penumbra = mode === 'cover' ? .05 : .32; spot.distance = cfg.lens.throwDist * 1.65; spot.intensity = lampOn ? 17.5 * min(1.5, br * .88) : 0;
      beam.group.visible = beam.motes.visible = lampOn;
      if (lampOn) {
        const endR = max(1.05, min(2.55, Math.tan(cfg.lens.spotAngle) * beamDist * .5)), bm = min(1.15, .75 + br * .22);
        beam.group.position.copy(vTip); beam.group.lookAt(vHit); beam.group.scale.set(endR, endR, beamDist);
        for (const [m, op] of [[beam.coneMat, mode === 'cover' ? .19 : .36], [beam.planeMat, mode === 'cover' ? .1 : .2]]) { m.uniforms.uColor.value.setHex(cfg.lens.color); m.uniforms.uTime.value = tSec; m.uniforms.uOpacity.value = op * bm; }
        vSide.crossVectors(vDir, Object3D.DEFAULT_UP); if (vSide.lengthSq() < .001) vSide.set(1, 0, 0); else vSide.normalize(); vUp.crossVectors(vSide, vDir).normalize();
        beam.moteData.forEach((md, i) => {
          const t = (md.t + tSec * md.d) % .86 + .08, r = endR * t * md.r, a = md.a + tSec * md.s;
          dummy.position.copy(vTip).addScaledVector(vDir, t * beamDist).addScaledVector(vSide, cos(a) * r).addScaledVector(vUp, sin(a) * r);
          dummy.quaternion.copy(camera.quaternion); dummy.scale.setScalar((.036 + md.z * .044) * (.65 + t * .55)); dummy.updateMatrix(); beam.motes.setMatrixAt(i, dummy.matrix);
        });
        beam.motes.instanceMatrix.needsUpdate = true;
      }
      poolLt.color.setHex(cfg.lens.color); poolLt.intensity = lampOn ? 8.6 * br : 0; poolLt.position.set(lh.x + (lh.nx || 0) * .42, lh.y + (lh.ny || 0) * .25, lh.z + (lh.nz || 0) * .42);
      poolSp.visible = poolRf.visible = lampOn;
      if (lampOn) {
        const s = (lp.effectiveRadius ?? 3.8) * 1.14, rs = (lp.effectiveRadius ?? 4) * 1.35 / 5.4;
        poolSp.material.color.setHex(cfg.lens.color); poolSp.position.copy(poolLt.position); poolSp.scale.set(s * 1.18, s * .82, 1);
        poolRf.material.color.setHex(cfg.lens.color); poolRf.material.opacity = min(.24, .17 * cfg.flood.reflectBoost * min(1.2, br));
        poolRf.position.set(lh.x, wy + .032, lh.z); poolRf.scale.set(rs * 1.55, rs * .95, 1);
      }
      let bestA = null, bestD = Infinity;
      for (const x of reg.pools) { if (!x.active || x.kind === 'lamp_spot') continue; const d = hypot(x.x - p.x, x.z - p.z); if (d < bestD) { bestD = d; bestA = x; } }
      if (bestA && bestD < 22) { accLt.color.setHex(bestA.color); accLt.intensity = 3.8 * (bestA.effectiveBrightness ?? bestA.brightness); accLt.position.set(bestA.x, max(wy + .5, bestA.y || 1.8), bestA.z); }
      else accLt.intensity = 0;
    }
    const dc = esc ? esc.doorClosed : (b.lift.unlocked ? .08 : 1), gap = .63 + (1 - dc) * .9, L = wing.lift;
    L.left.position.x = -gap; L.right.position.x = gap; L.beacon.color.setHex(b.lift.unlocked || esc ? 0xfff0c2 : 0x6b4d22);
    L.dawnMat.opacity = esc ? .78 : (b.lift.unlocked ? .34 : 0); L.halo.material.opacity = esc ? .3 : (b.lift.unlocked ? .35 : 0);
    L.floor.material.opacity = esc ? .5 : (b.lift.unlocked ? .22 : 0); L.rays.visible = Boolean(esc);
    const st = sin(k.stridePhase) * min(1, k.speedNow * .35), showEsc = Boolean(esc?.handInGap);
    kr.root.position.set(k.x, wy - .14, k.z); kr.root.rotation.y = k.yaw; kr.head.rotation.set(.16 - k.reachAmount * .14, k.headYaw || 0, k.headTilt);
    kr.rArm.sh.rotation.set(-k.reachAmount * 1.16 - st * .2, 0, -.14 + k.reachAmount * .16); kr.rArm.elb.rotation.x = -.18 - k.reachAmount * .14;
    kr.lArm.sh.rotation.set(k.state === 'LUNGE_PLAYER' ? -1.3 : -.22 + st * .24, 0, .14); kr.lArm.elb.rotation.x = -.58;
    kr.rArm.sh.visible = kr.lArm.sh.visible = !showEsc; kr.escArm.group.visible = showEsc;
    if (showEsc) {
      kr.root.updateMatrixWorld(true); kr.rArm.sh.getWorldPosition(vSh);
      const ex = b.lift.x - gap + .63, ea = kr.escArm;
      vWr.set(ex + .04, 1.86, b.lift.z + 1.02); vElb.set((vSh.x + vWr.x) * .5 + .08, (vSh.y + vWr.y) * .5 - .14, (vSh.z + vWr.z) * .5 + .08); vCuff.lerpVectors(vElb, vWr, .46);
      placeLimb(ea.up, vSh, vElb); ea.elb.position.copy(vElb); placeLimb(ea.cuff, vElb, vCuff); placeLimb(ea.fore, vCuff, vWr);
      ea.hand.position.set(ex - .02, 1.86, b.lift.z + 1.09); ea.hand.rotation.set(.05, 0, -.04);
    }
    for (const n of wing.breakers) { const sp = n.br.restored ? 1 : (.55 + .45 * sin(tSec * 16 + n.br.index * 2.1)), c = n.br.restored ? 0xffe29c : 0xd98a26; n.bulb.color.setHex(c); n.halo.material.color.setHex(c); n.refl.material.color.setHex(c); n.halo.material.opacity = n.br.restored ? .74 : .58 * sp; n.refl.material.opacity = n.br.restored ? .26 : .16 * sp; }
    for (const n of wing.emergencies) { n.bulb.color.setHex(n.em.lit ? (cfg.haunting.id === 'ember_emergency' ? 0xd98022 : 0xe8a440) : 0x262628); n.halo.material.opacity = n.em.lit ? .68 : 0; n.refl.material.opacity = n.em.lit ? .2 * cfg.flood.reflectBoost : 0; }
    for (const n of wing.live) { const q = .5 + .5 * abs(sin(tSec * 12 + n.lt.phase)); n.sp.material.opacity = .62 + q * .36; n.arc.visible = q > .18; n.arc.rotation.y = sin(tSec * 17 + n.lt.phase) * .28; n.ring.scale.setScalar(.88 + q * .34); n.ring.material.opacity = .44 + q * .36; n.halo.material.opacity = .28 + q * .24; }
    for (const n of wing.moths) { n.grp.visible = !n.m.collected; if (!n.m.collected) { n.grp.position.y = n.m.y + sin(tSec * 3.2 + n.m.phase) * .14; n.grp.rotation.y = tSec * 1.4 + n.m.phase; n.wing.scale.x = .72 + abs(sin(tSec * 14 + n.m.phase)) * .45; } }
    const fls = reg.pools.filter((x) => x.kind === 'flare' && x.active);
    wing.flares.forEach((fv, i) => { const fp = fls[i]; fv.g.visible = Boolean(fp); if (fp) { const fb = fp.effectiveBrightness ?? fp.brightness; fv.g.position.set(fp.x, fp.y, fp.z); fv.glow.scale.set((1.9 + fb * .5) * 1.25, (1.9 + fb * .5) * .8, 1); fv.refl.material.opacity = min(.42, .26 * fb * cfg.flood.reflectBoost); } });
    const lure = reg.pools.filter((x) => x.active && (x.kind === 'lamp_spot' || x.kind === 'flare' || x.kind === 'lift_lamp')), fb = { x: p.lampHit.x, y: max(1.2, p.lampHit.y), z: p.lampHit.z, kind: 'lamp_spot' };
    wing.ambData.forEach((md, i) => {
      if (md.b && lampOn && !esc) { const a = md.a + tSec * md.sp * .85, r = .15 + md.t * .65 * ((i % 3 + 1) * .36); dummy.position.copy(vTip).addScaledVector(vDir, md.t * beamDist).addScaledVector(vSide, cos(a) * r).addScaledVector(vUp, sin(a) * r * .65); }
      else { const h = lure.length ? lure[i % lure.length] : fb, a = md.a + tSec * md.sp, r = md.r * (h.kind === 'lamp_spot' ? .82 : .72); dummy.position.set(h.x + cos(a) * r, max(wy + .35, (h.y || 1.4) + md.y + sin(a * 2.1) * .2), h.z + sin(a) * r); }
      dummy.rotation.set(sin(tSec * 18 + i) * .5, camera.rotation.y + sin(md.a) * .4, cos(tSec * 14 + i) * .3); dummy.scale.setScalar(md.b ? .72 : .84); dummy.updateMatrix(); wing.ambMoths.setMatrixAt(i, dummy.matrix);
    });
    wing.ambMoths.instanceMatrix.needsUpdate = true;
    for (const s of wing.steam) s.sp.position.y = s.y + sin(tSec * .65 + s.ph) * .3;
    wing.ripples.forEach((rp, i) => {
      rp.age = (rp.age + .016) % rp.max;
      if (rp.age < .025) { const anc = i % 2 === 0 ? k : p.lampHit; rp.x = anc.x + sin(tSec * 2 + i) * .4; rp.z = anc.z + cos(tSec * 2 + i) * .4; }
      const t = rp.age / rp.max; rp.m.position.set(rp.x, wy + .028, rp.z); rp.m.scale.set(.35 + t * 1.1, .35 + t * 1.1, 1); rp.m.material.opacity = (1 - t) * .16;
    });
    renderer.render(scene, camera);
  }
  return {
    scene, camera, renderer, loadWing, renderFrame,
    resize() { camera.aspect = innerWidth / max(1, innerHeight); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); },
    dispose() { disposeGroup(world); Object.values(tex).forEach((t) => t.dispose()); renderer.dispose(); },
  };
}
function buildVolumetricBeam(glowTex) {
  const group = new Grp(), frustum = (r0, r1) => { const g = new Cyl(r0, r1, 1, 24, 1, true); g.rotateX(-HPI); g.translate(0, 0, .5); return g; };
  const sMat = (v, f, c, op) => new THREE.ShaderMaterial({ uniforms: { uColor: { value: new Color(c) }, uOpacity: { value: op }, uTime: { value: 0 } }, vertexShader: v, fragmentShader: f, side: DoubleSide, ...ADD });
  const coneMat = sMat(`varying vec3 vN,vV;varying float vZ,vU;void main(){vZ=position.z;vU=uv.x;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`, `uniform vec3 uColor;uniform float uOpacity,uTime;varying vec3 vN,vV;varying float vZ,vU;void main(){float e=.1+.55*pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6),a=smoothstep(0.,.08,vZ)*mix(1.,.1,vZ)*smoothstep(1.,.56,vZ);gl_FragColor=vec4(uColor,e*a*(.84+.16*sin(vZ*15.-uTime*1.3+vU*6.283))*uOpacity);}`, 0xffc96b, .27);
  group.add(new Mesh(frustum(.06, 1), coneMat), new Mesh(frustum(.03, .52), coneMat));
  const planeMat = sMat(`varying float vZ,vX;void main(){vZ=position.z;vX=abs(uv.x*2.-1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, `uniform vec3 uColor;uniform float uOpacity,uTime;varying float vZ,vX;void main(){float c=pow(smoothstep(1.,.02,vX),2.2),a=smoothstep(0.,.07,vZ)*mix(1.,.24,vZ)*smoothstep(1.,.54,vZ);gl_FragColor=vec4(uColor,c*a*(.85+.15*sin(vZ*19.-uTime*1.6+vX*5.))*uOpacity);}`, 0xffcf78, .16);
  for (const rz of [HPI * .5, -HPI * .5]) { const pg = new Pln(2, 1, 1, 1), pos = pg.attributes.position; for (let i = 0; i < pos.count; i++) { const z = pos.getY(i) < 0 ? 1 : 0; pos.setXYZ(i, pos.getX(i) * (z === 0 ? .08 : .92), 0, z); } pg.computeVertexNormals(); addM(group, pg, planeMat, 0, 0, 0, 0, 0, rz); }
  const motes = new InstancedMesh(new Pln(1, 1), basM(0xffe4a6, { map: glowTex, opacity: .62, ...ADD }), 34);
  const moteData = Array.from({ length: 34 }, (_, i) => ({ t: (i / 34) * .84, r: .14 + ((i * 7) % 11) * .062, a: i * 2.399, s: .25 + (i % 5) * .14, d: .03 + (i % 4) * .015, z: (i % 5) / 4 }));
  return { group, coneMat, planeMat, motes, moteData };
}
function buildPoolkeeperRig(faceTex) {
  const root = new Grp(), cloakM = stdM(0x2b2825, .9, .04, { flatShading: true });
  const boneMat = stdM(0xe8e1d2, .48, .04, { emissive: 0x5a5348, emissiveIntensity: .3 });
  const escM = stdM(0xd4cbb9, .62, .05, { emissive: 0x1e1b17, emissiveIntensity: .16 });
  const faceMat = stdM(0xdfd6c2, .52, .04, { map: faceTex, emissive: 0x554c3e, emissiveIntensity: .13 });
  const socketM = stdM(0x060607, .95, .02), brassM = stdM(0xc8984c, .36, .65);
  // Tapered, hunched cloak: ragged flared hem, pinched waist, broad uneven shoulders.
  const sg = new Cyl(.15, .5, 2.3, 28, 18, false), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), t = (y + 1.15) / 2.3, ang = Math.atan2(z, x);
    let prof = t < .55 ? 1.2 - .88 * t : .716 + (t - .55) * 1.55;
    if (t > .9) prof *= max(.4, 1 - (t - .9) * 5.2);
    const pleat = 1 + .17 * sin(ang * 9 + t * 2.6) * (1 - t * .55);
    const lift = x > 0 && t > .72 ? (t - .72) * .34 : 0;
    sp.setXYZ(i, x * prof * pleat + sin(t * PI) * .045, (t < .05 ? y + (sin(ang * 9) + sin(ang * 4 + 1)) * .05 : y) + lift, z * prof * pleat * .76 + t * t * .36);
  }
  sg.computeVertexNormals(); addM(root, sg, cloakM, 0, 1.15, 0);
  sphM(root, .17, 14, 10, cloakM, -.36, 2.13, .15).scale.set(1.15, .78, .9);
  sphM(root, .185, 14, 10, cloakM, .37, 2.23, .17).scale.set(1.15, .82, .9);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .3; addM(root, new Cone(.07, .42, 6), cloakM, cos(a) * .5, .17, sin(a) * .38, sin(a) * .24, 0, PI + cos(a) * .24); }
  cylM(root, .062, .095, .38, 10, boneMat, 0, 2.38, .28, .38);
  const head = new Grp(); head.position.set(0, 2.62, .36);
  sphM(head, .31, 18, 14, cloakM, 0, .06, -.13, -.24).scale.set(.96, 1.36, .96);
  addM(head, new Cone(.16, .44, 12), cloakM, 0, .34, -.3, -1.1).scale.set(.9, 1, .8);
  addM(head, new Tor(.235, .036, 10, 20), cloakM, 0, .01, .13).scale.set(.84, 1.28, 1);
  sphM(head, .205, 18, 16, faceMat, 0, -.01, .07, 0, -HPI).scale.set(.54, 1.46, .72);
  boxM(head, .26, .09, .09, cloakM, 0, .15, .18, .42);
  for (const sx of [-1, 1]) {
    sphM(head, .056, 12, 12, socketM, sx * .054, sx > 0 ? .02 : .045, .19).scale.set(.44, 2.2, .3);
    sphM(head, .072, 10, 10, socketM, sx * .09, -.12, .12).scale.set(.44, 1.4, .38);
  }
  addM(head, new Cone(.115, .32, 10), boneMat, 0, -.32, .09, 0, 0, PI).scale.set(.82, 1, .72);
  boxM(head, .007, .17, .012, socketM, .012, -.19, .205, 0, 0, .06);
  addM(head, new Cone(.29, .68, 12), cloakM, 0, -.3, -.22, -.42).scale.set(1.08, 1, .76);
  root.add(head);
  const arm = (side) => {
    const sh = new Grp(); sh.position.set(side * .39, side > 0 ? 2.22 : 2.12, .17);
    sphM(sh, .165, 14, 12, cloakM, 0, .02, 0).scale.set(1, 1.28, 1);
    cylM(sh, .115, .086, .8, 14, cloakM, 0, -.4, 0);
    const elb = new Grp(); elb.position.y = -.8;
    sphM(elb, .092, 12, 10, cloakM);
    cylM(elb, .09, .064, .44, 14, cloakM, 0, -.22, 0);
    addM(elb, new Tor(.072, .021, 8, 14), cloakM, 0, -.45, 0, HPI);
    cylM(elb, .052, .04, .28, 12, boneMat, 0, -.58, 0);
    const h = new Grp(); h.position.y = -.74;
    sphM(h, .078, 12, 10, boneMat, 0, -.03, .01).scale.set(.88, 1.38, .46);
    for (let f = -1.5; f <= 1.5; f += 1) {
      sphM(h, .027, 8, 8, boneMat, f * .04, -.1, .025);
      const f1 = cylM(h, .022, .018, .16, 8, boneMat, f * .041, -.18, .035, .5, 0, f * .09);
      const f2 = cylM(f1, .018, .014, .13, 7, boneMat, 0, -.115, .04, .85);
      cylM(f2, .014, .008, .1, 7, boneMat, 0, -.095, .035, .7);
    }
    const th = cylM(h, .023, .017, .13, 8, boneMat, side * .068, -.06, .03, .35, 0, side * -.55);
    cylM(th, .017, .011, .1, 7, boneMat, 0, -.1, .03, .8);
    elb.add(h); sh.add(elb); root.add(sh); return { sh, elb, h };
  };
  const eg = new Grp(); eg.visible = false;
  const seg = (r0, r1, m) => { const g = new Cyl(r0, r1, 1, 12); g.rotateX(HPI); return new Mesh(g, m); };
  const up = seg(.125, .092, cloakM), elb = new Mesh(new Sph(.092, 12, 10), cloakM), cuff = seg(.09, .066, cloakM), fore = seg(.054, .04, escM);
  const hand = new Grp();
  sphM(hand, .082, 12, 10, escM, .03, 0, .02).scale.set(.78, 1.5, .95);
  for (let f = 0; f < 4; f++) {
    const fy = .085 - f * .057;
    sphM(hand, .028, 8, 8, escM, -.035, fy, .005);
    const f1 = cylM(hand, .023, .018, .18, 8, escM, -.08, fy, -.01, 0, 0, HPI + (f - 1.5) * .06);
    const f2 = cylM(f1, .018, .014, .13, 7, escM, 0, -.12, .03, .8);
    cylM(f2, .014, .008, .1, 7, escM, 0, -.1, .03, .65);
  }
  cylM(hand, .023, .015, .14, 8, escM, .005, .125, -.01, .3, 0, PI * .3);
  eg.add(up, elb, cuff, fore, hand);
  return { root, head, faceMat, boneMat, lArm: arm(-1), rArm: arm(1), escArm: { group: eg, up, elb, cuff, fore, hand } };
}
function buildDynamoLamp(glowTex) {
  const g = new Grp(), br = stdM(0xc8984c, .34, .68), ir = stdM(0x2c2c30, .52, .48), lensMat = basM(0xffe2a0);
  cylM(g, .034, .038, .25, 14, ir, 0, 0, 0, HPI); for (const z of [-.07, .01, .08]) addM(g, new Tor(.039, .005, 6, 14), br, 0, 0, z);
  cylM(g, .064, .038, .078, 16, br, 0, 0, -.15, HPI); addM(g, new Tor(.064, .007, 8, 16), br, 0, 0, -.19);
  for (const rx of [0, HPI]) addM(g, new Tor(.058, .0035, 6, 14, PI), br, 0, 0, -.195, rx, HPI);
  addM(g, new THREE.CircleGeometry(.058, 16), lensMat, 0, 0, -.186, 0, PI);
  const halo = glowSp(g, glowTex, 0xffd57c, .32, .82, 0, 0, -.22);
  for (const z of [-.09, .07]) boxM(g, .012, .058, .014, br, 0, .054, z);
  cylM(g, .013, .013, .18, 10, stdM(0x5c4834, .72, .1), 0, .086, -.01, HPI);
  const cp = new Grp(); cp.position.set(-.044, -.004, .01);
  cylM(cp, .014, .014, .014, 10, br, 0, 0, 0, 0, 0, HPI); boxM(cp, .01, .074, .012, br, -.01, -.032, 0); cylM(cp, .01, .01, .042, 8, br, -.028, -.064, 0, 0, 0, HPI);
  g.add(cp); g.scale.setScalar(.68); g.position.set(.41, -.29, -.56); g.rotation.set(.05, .25, -.05);
  return { group: g, crank: cp, lensMat, halo };
}
function buildAbandonedProp(prop, baseY, m, signTex, clockTex) {
  const g = new Grp(); g.position.set(prop.x, baseY, prop.z); g.rotation.y = prop.ry || 0; let signMesh = null;
  if (prop.kind === 'locker') [[1.06, 1.92, .44, m.locker, 0, .96, 0], [.46, 1.76, .04, m.dark, -.26, .96, .23], [.46, 1.76, .04, m.dark, .38, .94, .36, 0, .58, -.03], [.24, .46, .05, m.towel, .16, 1.06, .18, .12, .1, .08], [.14, .07, .02, m.brass, -.26, 1.66, .26]].forEach((a) => boxM(g, ...a));
  else if (prop.kind === 'bench') { for (const lx of [-.58, .58]) boxM(g, .08, .46, .36, m.dark, lx, .23, 0); for (const sz of [-.11, 0, .11]) boxM(g, 1.44, .05, .09, m.wood, 0, .48, sz); boxM(g, .36, .09, .28, m.towel, -.36, .54, .02, 0, .16); boxM(g, .28, .26, .05, m.towel, -.36, .37, .19, .18, .12); cylM(g, .038, .042, .22, 8, m.bottle, .36, .61, -.04); cylM(g, .034, .038, .19, 8, m.bottle, .52, .54, .08, .1, .4, HPI); }
  else if (prop.kind === 'bucket') { cylM(g, .21, .15, .38, 12, m.locker, 0, .19, 0); addM(g, new Tor(.21, .012, 6, 14), m.brass, 0, .38, 0, HPI); cylM(g, .024, .024, 1.54, 6, m.wood, .18, .76, -.04, .08, 0, -.24); }
  else if (prop.kind === 'tiles') { for (let i = 0; i < 6; i++) { const a = i * 1.12; boxM(g, .28 + (i % 3) * .08, .035, .2 + (i % 2) * .09, i % 2 ? m.tile : m.towel, cos(a) * .36, .02 + (i % 2) * .015, sin(a) * .3, (i % 3 - 1) * .14, a, (i % 2) * .1); } }
  else if (prop.kind === 'shoe') { boxM(g, .14, .036, .34, m.dark, 0, .018, 0); boxM(g, .13, .095, .2, m.shoe, 0, .072, .04, .08); }
  else if (prop.kind === 'duckboard') { for (let s = -2; s <= 2; s++) boxM(g, .92, .035, .11, m.wood, 0, .03, s * .15, .04, 0, -.05); boxM(g, .24, .045, .18, m.towel, .18, .06, -.08, 0, .4); }
  else if (prop.kind === 'clock') { cylM(g, .3, .3, .07, 18, m.brass, 0, 2.54, .02, HPI); addM(g, new Pln(.5, .5), stdM(0xf0eadc, .44, .08, { map: clockTex }), 0, 2.54, .06); }
  else if (prop.kind === 'sign') signMesh = addM(g, new Pln(.98, .48), stdM(0xffffff, .44, .16, { map: signTex }), 0, 1.72, .04);
  return { grp: g, signMesh };
}
function buildLiftDoors(b, tex, pipeM, brassM) {
  const g = new Grp(); g.position.set(b.lift.x, 0, b.lift.z);
  const dm = stdM(0x525256, .54, .18, { map: tex.door });
  boxM(g, 2.94, .52, .5, brassM, 0, 3.12, 1); boxM(g, .38, 3.22, .56, pipeM, -1.38, 1.6, 1); boxM(g, .38, 3.22, .56, pipeM, 1.38, 1.6, 1);
  const left = boxM(g, 1.26, 3.06, .18, dm, -.63, 1.52, 1), right = boxM(g, 1.26, 3.06, .18, dm, .63, 1.52, 1);
  for (const d of [left, right]) { for (const ry of [-.95, 0, .95]) boxM(d, 1.24, .085, .22, brassM, 0, ry, 0); boxM(d, .085, 3, .22, brassM, d === left ? .59 : -.59, 0, 0); }
  const beacon = basM(0x8c6228); sphM(g, .14, 10, 8, beacon, 0, 3.38, 1.15);
  const dawnMat = basM(0xffffff, { map: tex.dawn, transparent: true, opacity: 0 }); addM(g, new Pln(6, 5), dawnMat, 0, 2, 3.1, 0, PI);
  const halo = glowSp(g, tex.glow, 0xffe0a0, 5, 0, 0, 1.85, 2.55), floor = reflPln(g, tex.refl, 0xf2c268, 4.8, 0, 0, b.waterY + .18, .25);
  const rays = new Grp(); rays.visible = false; addM(rays, new Pln(2.6, 3.2), basM(0xffebc0, { map: tex.glow, opacity: .22, side: DoubleSide, ...ADD }), -.1, 1.75, .55, .18, .32, .22);
  g.add(rays); return { grp: g, left, right, beacon, dawnMat, halo, floor, rays };
}
function buildBathTextures() {
  const mk = (sz, fn, rx = 1, ry = 1, w = sz, h = sz, cl = false) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = cl ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const stops = (g, arr) => { arr.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const rf = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const wall = mk(256, (c, s) => {
    rf(c, 0, 0, s, s, '#2a2a2c'); const rw = s / 6, rh = s / 12;
    for (let r = 0; r < 12; r++) for (let col = -1; col <= 6; col++) { const v = 74 + ((r * 19 + col * 37) & 27), x = col * rw + (r % 2) * rw * .5; rf(c, x + 2, r * rh + 2, rw - 4, rh - 4, `rgb(${v + 2},${v + 1},${v})`); rf(c, x + 3, r * rh + 3, rw - 6, 2, 'rgba(240,235,224,.16)'); }
    rf(c, 0, s * .62, s, s * .38, stops(c.createLinearGradient(0, s * .62, 0, s), [[0, 'rgba(24,24,26,0)'], [1, 'rgba(18,18,20,.44)']])); rf(c, 0, 12, s, 6, 'rgba(222,162,70,.56)');
  });
  const floor = mk(256, (c, s) => { rf(c, 0, 0, s, s, '#3a3835'); for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) rf(c, x + 2, y + 2, 28, 28, (x / 32 + y / 32) % 2 ? '#4c4a46' : '#615e58'); }, 16, 16);
  const curb = mk(128, (c, s) => { rf(c, 0, 0, s, s, '#363639'); for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) { const v = 68 + ((x + y) & 15); rf(c, x + 2, y + 2, 28, 28, `rgb(${v + 1},${v},${v - 1})`); } }, 2, 2);
  const water = mk(256, (c, s) => { rf(c, 0, 0, s, s, '#45423d'); c.strokeStyle = 'rgba(232,226,214,.2)'; c.lineWidth = 2; for (let y = 8; y < s; y += 16) { c.beginPath(); for (let x = 0; x <= s; x += 16) c.lineTo(x, y + sin(x * .08 + y) * 3); c.stroke(); } }, 12, 12);
  const sign = mk(256, (c, w, h) => { rf(c, 0, 0, w, h, '#232326'); c.strokeStyle = '#dfa03a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.textAlign = 'center'; c.fillStyle = '#f2ece0'; c.font = 'bold 32px monospace'; c.fillText('2.4M DEEP', w / 2, 54); c.fillStyle = '#ebb04a'; c.font = 'bold 17px monospace'; c.fillText('KEEP LIGHT LOW', w / 2, 92); }, 1, 1, 256, 128, true);
  const clock = mk(128, (c) => { c.fillStyle = '#ded8ca'; c.beginPath(); c.arc(64, 64, 61, 0, PI * 2); c.fill(); c.strokeStyle = '#1c1c1e'; c.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; c.beginPath(); c.moveTo(64 + cos(a) * 44, 64 + sin(a) * 44); c.lineTo(64 + cos(a) * 54, 64 + sin(a) * 54); c.stroke(); } c.beginPath(); c.moveTo(64, 64); c.lineTo(92, 66); c.moveTo(64, 64); c.lineTo(72, 102); c.stroke(); }, 1, 1, 128, 128, true);
  const door = mk(256, (c, s) => { rf(c, 0, 0, s, s, '#38383c'); c.strokeStyle = '#1e1e21'; c.lineWidth = 8; c.strokeRect(18, 18, s - 36, s * .42); c.strokeRect(18, s * .52, s - 36, s * .4); rf(c, 24, 24, s - 48, s * .36, '#4c4c52'); rf(c, 24, s * .55, s - 48, s * .34, '#4c4c52'); c.fillStyle = '#c8984c'; for (let y = 14; y < s; y += 28) { c.beginPath(); c.arc(10, y, 3.2, 0, PI * 2); c.arc(s - 10, y, 3.2, 0, PI * 2); c.fill(); } });
  const face = mk(256, (c, s) => { rf(c, 0, 0, s, s, stops(c.createRadialGradient(128, 104, 14, 128, 128, 140), [[0, '#c4b99f'], [.58, '#8d8471'], [.85, '#4c473e'], [1, '#24221d']])); for (const [ex, ey, t] of [[96, 100, -.2], [160, 114, .14]]) { c.fillStyle = stops(c.createRadialGradient(ex, ey, 3, ex, ey, 46), [[0, '#030304'], [.62, 'rgba(6,6,8,.98)'], [1, 'rgba(24,22,20,0)']]); c.beginPath(); c.ellipse(ex, ey, 14, 47, t, 0, PI * 2); c.fill(); } c.strokeStyle = 'rgba(20,19,17,.9)'; c.lineWidth = 3; c.beginPath(); c.moveTo(130, 150); c.lineTo(124, 196); c.lineTo(133, 228); c.moveTo(161, 31); c.lineTo(148, 87); c.lineTo(169, 143); c.lineTo(156, 215); c.stroke(); });
  const glow = mk(128, (c, s) => rf(c, 0, 0, s, s, stops(c.createRadialGradient(64, 64, 2, 64, 64, 64), [[0, 'rgba(255,252,240,1)'], [.28, 'rgba(255,232,178,.8)'], [.62, 'rgba(245,182,78,.24)'], [1, 'rgba(245,175,70,0)']])));
  const refl = mk(128, (c, s) => { c.clearRect(0, 0, s, s); for (let y = 14; y < 114; y += 11) { const dy = abs(y - 64) / 56, a = max(0, 1 - dy * dy) * .45, w = (1 - dy * .45) * 59; rf(c, 64 - w, y, w * 2, 3, stops(c.createLinearGradient(64 - w, y, 64 + w, y), [[0, 'rgba(245,182,78,0)'], [.5, `rgba(255,224,158,${a.toFixed(2)})`], [1, 'rgba(245,182,78,0)']])); } });
  const moth = mk(64, (c, s) => { c.clearRect(0, 0, s, s); c.fillStyle = '#ffe4a6'; c.beginPath(); c.moveTo(32, 28); c.quadraticCurveTo(8, 5, 4, 27); c.quadraticCurveTo(12, 46, 29, 37); c.moveTo(32, 28); c.quadraticCurveTo(56, 5, 60, 27); c.quadraticCurveTo(52, 46, 35, 37); c.fill(); rf(c, 30, 22, 4, 22, '#5c401a'); }, 1, 1, 64, 64, true);
  const ripple = mk(128, (c, s) => { c.clearRect(0, 0, s, s); c.strokeStyle = 'rgba(235,212,164,.52)'; c.lineWidth = 2.6; c.beginPath(); c.arc(64, 64, 54, 0, PI * 2); c.stroke(); });
  const dawn = mk(256, (c, s) => rf(c, 0, 0, s, s, stops(c.createLinearGradient(0, 0, 0, s), [[0, '#241c11'], [.34, '#6e5226'], [.7, '#b98c44'], [1, '#e8cf96']])), 1, 1, 256, 256, true);
  return { wall, floor, curb, water, sign, clock, door, face, glow, refl, moth, ripple, dawn };
}

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const AREA = 16;
const speeds = { stroll: 1.2, bounce: 1.6, zoom: 3.2, wobble: 1 };

export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 2;
  skyCanvas.height = 256;
  const sky = skyCanvas.getContext("2d");
  const grad = sky.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#3a8dff");
  grad.addColorStop(0.55, "#8fd3ff");
  grad.addColorStop(1, "#e8f7ff");
  sky.fillStyle = grad;
  sky.fillRect(0, 0, 2, 256);
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTexture;
  scene.fog = new THREE.Fog("#cfeee0", 70, 170);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  camera.position.set(0, 6, 14);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2.1;
  controls.minDistance = 4;
  controls.maxDistance = 60;

  scene.add(new THREE.HemisphereLight("#ffffff", "#dddddd", 2.2));
  const sun = new THREE.DirectionalLight("#ffffff", 1.6);
  sun.position.set(10, 20, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64), new THREE.MeshStandardMaterial({ color: "#8cc96b", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  function flat(w, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  function roundRect(w, d, r, mat, x, y, z) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 + r, -d / 2);
    sh.lineTo(w / 2 - r, -d / 2);
    sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    sh.lineTo(w / 2, d / 2 - r);
    sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    sh.lineTo(-w / 2 + r, d / 2);
    sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    sh.lineTo(-w / 2, -d / 2 + r);
    sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 8), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  const lanes = [-28, -14, 0, 14, 28];
  const pathMat = new THREE.MeshStandardMaterial({ color: "#efdcb4", roughness: 1 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: "#e2c995", roughness: 1 });
  const lawnMat = new THREE.MeshStandardMaterial({ color: "#a6dc82", roughness: 1 });
  for (const c of lanes) {
    roundRect(100, 3.8, 1.9, edgeMat, 0, 0.008, c);
    roundRect(3.8, 100, 1.9, edgeMat, c, 0.009, 0);
    roundRect(100, 3.2, 1.6, pathMat, 0, 0.012, c);
    roundRect(3.2, 100, 1.6, pathMat, c, 0.013, 0);
  }
  const plaza = new THREE.CircleGeometry(2.6, 32);
  for (const x of lanes) for (const z of lanes) {
    const m = new THREE.Mesh(plaza, pathMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.015, z);
    scene.add(m);
  }

  const blocks = [-35, -21, -7, 7, 21, 35];
  for (const bx of blocks) for (const bz of blocks) roundRect(9.6, 9.6, 2.4, lawnMat, bx, 0.005, bz);

  const trunkMat = new THREE.MeshStandardMaterial({ color: "#9a6b4b", roughness: 1 });
  const leafMats = ["#5cbf6a", "#74cf6e", "#4fae66", "#8fd46f"].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const flowerMats = ["#ff8fab", "#ffd23f", "#ffffff", "#c79bff"].map(c => new THREE.MeshStandardMaterial({ color: c }));
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.2, 10);
  const ball = new THREE.SphereGeometry(1, 20, 14);
  const petal = new THREE.SphereGeometry(0.12, 8, 6);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  function tree(x, z, shadow = true) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.6;
    trunk.castShadow = shadow;
    g.add(trunk);
    const mat = pick(leafMats);
    for (const [ox, oy, oz, r] of [[0, 1.9, 0, 0.95], [0.45, 1.6, 0.2, 0.65], [-0.4, 1.65, -0.2, 0.7]]) {
      const b = new THREE.Mesh(ball, mat);
      b.position.set(ox, oy, oz);
      b.scale.setScalar(r);
      b.castShadow = shadow;
      g.add(b);
    }
    g.scale.setScalar(0.85 + Math.random() * 0.4);
    g.position.set(x, 0, z);
    scene.add(g);
  }

  function bush(x, z) {
    const mat = pick(leafMats);
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(ball, mat);
      b.position.set(x + (k - 1) * 0.45, 0.35, z + (Math.random() - 0.5) * 0.3);
      b.scale.setScalar(0.45 + Math.random() * 0.15);
      scene.add(b);
    }
  }

  function flowers(x, z) {
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(petal, pick(flowerMats));
      f.position.set(x + (Math.random() - 0.5) * 1.6, 0.1, z + (Math.random() - 0.5) * 1.6);
      scene.add(f);
    }
  }

  for (const bx of blocks) for (const bz of blocks) {
    for (const [ox, oz] of [[-3.9, -3.9], [3.9, -3.9], [-3.9, 3.9], [3.9, 3.9]]) tree(bx + ox, bz + oz);
    for (const [ox, oz] of [[0, -4.1], [0, 4.1]]) bush(bx + ox, bz + oz);
    for (const [ox, oz] of [[-4.1, 0], [4.1, 0]]) flowers(bx + ox, bz + oz);
  }

  const hillMats = ["#7fc163", "#91cc71", "#6fb35a"].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + Math.random() * 0.1;
    const r = 70 + Math.random() * 25;
    const hill = new THREE.Mesh(ball, pick(hillMats));
    const sz = 10 + Math.random() * 12;
    hill.scale.set(sz * 1.6, sz * 0.55, sz);
    hill.position.set(Math.cos(a) * r, -1, Math.sin(a) * r);
    hill.rotation.y = -a;
    scene.add(hill);
  }
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 52 + Math.random() * 16;
    tree(Math.cos(a) * r, Math.sin(a) * r, false);
  }

  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 });
  const puff = new THREE.SphereGeometry(1, 16, 12);
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const sz = 1.6 + Math.random() * 1.6;
      m.scale.set(sz * 1.3, sz, sz);
      m.position.set(k * 1.9 - n, Math.random() * 0.8, Math.random() * 1.2);
      cloud.add(m);
    }
    cloud.position.set(Math.random() * 120 - 60, 18 + Math.random() * 10, Math.random() * 120 - 60);
    cloud.userData.speed = 0.6 + Math.random() * 0.8;
    scene.add(cloud);
    clouds.push(cloud);
  }

  const places = new Map();
  const geos = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 20),
    cone: new THREE.ConeGeometry(0.5, 1, 20),
    sphere: new THREE.SphereGeometry(0.5, 20, 14),
  };

  const pendingHearts = new Map();
  let nearPlace = null;
  let onNear = null;

  function setHearts(id, n) {
    pendingHearts.set(id, n);
    const pl = places.get(id);
    if (!pl || pl.count === n) return;
    pl.count = n;
    const ctx = pl.heartCanvas.getContext("2d");
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.beginPath();
    ctx.roundRect(38, 10, 180, 76, 38);
    ctx.fill();
    ctx.font = "700 54px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ff4d6d";
    ctx.fillText("\u2665 " + n, 128, 50);
    pl.heartTex.needsUpdate = true;
  }

  function addPlace(row, owner) {
    if (places.has(row.id)) return;
    const group = new THREE.Group();
    for (const p of row.parts) {
      const mesh = new THREE.Mesh(geos[p.shape] || geos.box, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.8 }));
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.set(p.w, p.h, p.shape === "box" ? p.d : p.w);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    const tag = label(row.name);
    tag.scale.set(4, 1, 1);
    tag.position.y = 9.6;
    group.add(tag);
    const float = new THREE.Group();
    const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTexture(owner?.svg) }));
    face.scale.set(2.2, 2.2, 1);
    float.add(face);
    if (owner?.name) {
      const who = label(owner.name);
      who.scale.set(3, 0.75, 1);
      who.position.y = 1.5;
      float.add(who);
    }
    const heartCanvas = document.createElement("canvas");
    heartCanvas.width = 256;
    heartCanvas.height = 96;
    const heartTex = new THREE.CanvasTexture(heartCanvas);
    const hearts = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, depthWrite: false }));
    hearts.scale.set(2.4, 0.9, 1);
    hearts.position.y = -1.5;
    float.add(hearts);
    float.position.y = 11.6;
    group.add(float);
    group.position.set(row.x, 0, row.z);
    group.scale.setScalar(0.01);
    scene.add(group);
    places.set(row.id, { group, float, heartCanvas, heartTex, born: performance.now(), count: -1 });
    setHearts(row.id, pendingHearts.get(row.id) || 0);
  }

  const figures = new Map();
  const clock = new THREE.Clock();
  let follow = null;

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 80 : 50;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  function randomSpot() {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * AREA;
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  }

  function limb(material, length) {
    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, length, 8), material);
    mesh.position.y = -length / 2;
    mesh.castShadow = true;
    pivot.add(mesh);
    return pivot;
  }

  function label(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.font = "600 64px -apple-system, sans-serif";
    const w = Math.min(500, ctx.measureText(text).width + 60);
    ctx.fillStyle = "rgba(20,20,20,.85)";
    ctx.beginPath();
    ctx.roundRect((512 - w) / 2, 20, w, 88, 44);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 66);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthWrite: false }));
    sprite.scale.set(2, 0.5, 1);
    return sprite;
  }

  function faceTexture(svg) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(128, 128, 116, 0, Math.PI * 2);
    ctx.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, 0, 0, 256, 256); texture.needsUpdate = true; };
    img.src = svg ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
      : "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" stroke="#bbb" stroke-width="6" fill="none" stroke-dasharray="10 12"/></svg>');
    return texture;
  }

  const line = new THREE.MeshStandardMaterial({ color: "#111111" });
  const trousers = new THREE.MeshStandardMaterial({ color: "#ffffff" });
  let mine = null;

  const input = new THREE.Vector2();
  let onMove = null;
  let lastSent = 0;

  function build(row) {
    const look = row.look || { walk: "stroll" };
    const shirt = new THREE.MeshStandardMaterial({ color: /^#[0-9a-f]{6}$/i.test(look.shirt) ? look.shirt : "#2f6fed" });
    const body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.85, 12), shirt);
    torso.position.y = 1.55;
    torso.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), line);
    neck.position.y = 2.05;
    const legL = limb(trousers, 1), legR = limb(trousers, 1);
    legL.position.set(-0.1, 1.15, 0);
    legR.position.set(0.1, 1.15, 0);
    const armL = limb(line, 0.8), armR = limb(line, 0.8);
    armL.position.set(-0.22, 1.9, 0);
    armR.position.set(0.22, 1.9, 0);
    armL.rotation.z = -0.35;
    armR.rotation.z = 0.35;
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTexture(look.svg) }));
    head.scale.set(1.3, 1.3, 1);
    head.position.y = 2.55;
    const tag = label(row.name);
    tag.position.y = 3.4;
    body.add(torso, neck, legL, legR, armL, armR, head, tag);
    body.position.copy(randomSpot());
    scene.add(body);
    return { emote: null, jumpAt: 0, vel: new THREE.Vector3(), heading: 0, walkAmt: 0, stride: 0, id: row.id, row, body, legL, legR, armL, armR, head, look, target: randomSpot(), phase: Math.random() * 10, pause: 0, remoteUntil: 0, remotePos: null };
  }

  function add(row) {
    const old = figures.get(row.id);
    if (old) scene.remove(old.body);
    const fig = build(row);
    if (old) {
      fig.body.position.copy(old.body.position);
      fig.remoteUntil = old.remoteUntil;
      fig.remotePos = old.remotePos;
      fig.remoteRot = old.remoteRot;
      fig.remoteSpeed = old.remoteSpeed;
      fig.heading = old.heading;
    }
    figures.set(row.id, fig);
    return fig;
  }

  function turn(fig, angle, dt) {
    let d = angle - fig.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    fig.heading += d * Math.min(1, dt * 12);
  }

  function pose(fig, speed, dt, t) {
    fig.walkAmt += ((speed > 0.2 ? 1 : 0) - fig.walkAmt) * Math.min(1, dt * 10);
    fig.stride += speed * dt * 3.2;
    const swing = Math.sin(fig.stride + fig.phase) * fig.walkAmt;
    fig.legL.rotation.x = swing * 0.7;
    fig.legR.rotation.x = -swing * 0.7;
    fig.armL.rotation.x = -swing * 0.6;
    fig.armR.rotation.x = swing * 0.6;
    fig.armL.rotation.z = -0.35;
    fig.armR.rotation.z = 0.35;
    let y = fig.look.walk === "bounce" ? Math.abs(swing) * 0.3 : 0;
    let spin = 0;
    fig.body.rotation.z = fig.look.walk === "wobble" ? swing * 0.15 : 0;
    const now = performance.now();
    if (fig.jumpAt) {
      const e = (now - fig.jumpAt) / 700;
      if (e >= 1) fig.jumpAt = 0;
      else {
        y += Math.sin(e * Math.PI) * 1.3;
        fig.legL.rotation.x = 0.5;
        fig.legR.rotation.x = -0.3;
        fig.armL.rotation.z = -2.4;
        fig.armR.rotation.z = 2.4;
      }
    }
    if (fig.emote && fig.emote.until < now) fig.emote = null;
    if (fig.emote?.kind === "wave") {
      fig.armR.rotation.x = 0;
      fig.armR.rotation.z = 2.6 + Math.sin(t * 14) * 0.4;
    }
    if (fig.emote?.kind === "dance") {
      spin = (fig.emote.until - now) / 1600 * Math.PI * 4;
      y += Math.abs(Math.sin(t * 10)) * 0.3;
      fig.armL.rotation.z = -2.4 + Math.sin(t * 10) * 0.5;
      fig.armR.rotation.z = 2.4 - Math.sin(t * 10) * 0.5;
    }
    fig.body.position.y = y;
    fig.body.rotation.y = fig.heading + spin;
  }

  function stepMine(fig, dt, t) {
    const want = new THREE.Vector3();
    if (input.lengthSq() > 0.01) {
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      want.copy(forward.multiplyScalar(-input.y).add(right.multiplyScalar(input.x)));
      if (want.lengthSq() > 1) want.normalize();
      want.multiplyScalar(4.5);
    }
    fig.vel.lerp(want, 1 - Math.exp(-dt * 10));
    fig.body.position.addScaledVector(fig.vel, dt);
    const r = Math.hypot(fig.body.position.x, fig.body.position.z);
    if (r > 40) { fig.body.position.x *= 40 / r; fig.body.position.z *= 40 / r; }
    const speed = fig.vel.length();
    if (speed > 0.3) turn(fig, Math.atan2(fig.vel.x, fig.vel.z), dt);
    pose(fig, speed, dt, t);
    const now = performance.now();
    if (onMove && now - lastSent > (speed > 0.05 || fig.jumpAt ? 80 : 1000)) {
      lastSent = now;
      onMove({ id: fig.id, x: fig.body.position.x, z: fig.body.position.z, r: fig.heading, s: speed });
    }
  }

  function stepRemote(fig, dt, t) {
    const before = fig.body.position.clone();
    const to = fig.remotePos.clone().sub(fig.body.position);
    to.y = 0;
    fig.body.position.x += to.x * Math.min(1, dt * 10);
    fig.body.position.z += to.z * Math.min(1, dt * 10);
    turn(fig, fig.remoteRot, dt);
    pose(fig, fig.remoteSpeed ?? 0, dt, t);
    fig.body.position.y = fig.body.position.y;
    return before;
  }

  function stepWander(fig, dt, t) {
    const speed = speeds[fig.look.walk] || 1.2;
    const to = fig.target.clone().sub(fig.body.position);
    to.y = 0;
    let want = new THREE.Vector3();
    if (fig.pause > 0) fig.pause -= dt;
    else if (to.length() < 0.4) {
      fig.target = randomSpot();
      fig.pause = Math.random() < 0.4 ? 1 + Math.random() * 2 : 0;
    } else want = to.normalize().multiplyScalar(speed);
    fig.vel.lerp(want, 1 - Math.exp(-dt * 6));
    fig.body.position.addScaledVector(fig.vel, dt);
    const v = fig.vel.length();
    if (v > 0.2) turn(fig, Math.atan2(fig.vel.x, fig.vel.z), dt);
    pose(fig, v, dt, t);
  }

  function step(fig, dt, t) {
    if (fig.id === mine) return stepMine(fig, dt, t);
    if (fig.remoteUntil > performance.now()) return stepRemote(fig, dt, t);
    stepWander(fig, dt, t);
  }

  function collide() {
    const list = [...figures.values()];
    const now = performance.now();
    for (const fig of list) {
      if (fig.id !== mine && fig.remoteUntil > now) continue;
      for (const pl of places.values()) {
        const dx = fig.body.position.x - pl.group.position.x;
        const dz = fig.body.position.z - pl.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.6 && d > 0.001) {
          fig.body.position.x = pl.group.position.x + dx / d * 3.6;
          fig.body.position.z = pl.group.position.z + dz / d * 3.6;
        }
      }
    }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.body.position.x - a.body.position.x;
        const dz = b.body.position.z - a.body.position.z;
        const d = Math.hypot(dx, dz);
        const min = 0.8;
        if (d >= min) continue;
        const nx = d > 0.001 ? dx / d : 1, nz = d > 0.001 ? dz / d : 0;
        const overlap = min - d;
        const aFixed = a.id !== mine && a.remoteUntil > now;
        const bFixed = b.id !== mine && b.remoteUntil > now;
        if (aFixed && bFixed) continue;
        const shareA = aFixed ? 0 : bFixed ? 1 : 0.5;
        const shareB = 1 - shareA;
        a.body.position.x -= nx * overlap * shareA;
        a.body.position.z -= nz * overlap * shareA;
        b.body.position.x += nx * overlap * shareB;
        b.body.position.z += nz * overlap * shareB;
      }
    }
  }

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    for (const fig of figures.values()) step(fig, dt, t);
    collide();
    const me = figures.get(mine);
    let near = null;
    if (me) {
      let best = 7.5;
      for (const [id, pl] of places) {
        const d = Math.hypot(me.body.position.x - pl.group.position.x, me.body.position.z - pl.group.position.z);
        if (d < best) { best = d; near = id; }
      }
    }
    if (near !== nearPlace) { nearPlace = near; onNear?.(near); }
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 70) cloud.position.x = -70;
    }
    const nowMs = performance.now();
    for (const pl of places.values()) {
      const e = Math.min(1, (nowMs - pl.born) / 900);
      pl.float.position.y = 11.6 + Math.sin(nowMs / 600 + pl.group.position.x) * 0.3;
      pl.group.scale.setScalar(e < 1 ? 0.01 + (1 - Math.pow(1 - e, 3)) * 1.08 - Math.sin(e * Math.PI) * 0.08 : 1);
    }
    if (follow && figures.has(follow)) {
      const p = figures.get(follow).body.position;
      controls.target.lerp(new THREE.Vector3(p.x, 1.5, p.z), 0.12);
    }
    controls.update();
    renderer.render(scene, camera);
  });

  function remove(id) {
    const fig = figures.get(id);
    if (!fig) return;
    scene.remove(fig.body);
    figures.delete(id);
    if (follow === id) follow = null;
  }

  return {
    add,
    remove,
    has: id => figures.has(id),
    count: () => figures.size,
    setInput(x, y) { input.set(x, y); },
    addPlace,
    setHearts,
    focusPlace(id) {
      const pl = places.get(id);
      if (!pl) return;
      follow = null;
      const p = pl.group.position;
      controls.target.set(p.x, 3, p.z);
      camera.position.set(p.x + 8, 10, p.z + 14);
    },
    onNear(fn) { onNear = fn; },
    spotAhead() {
      const fig = figures.get(mine);
      if (!fig) return { x: 0, z: 0 };
      return { x: fig.body.position.x + Math.sin(fig.heading) * 5, z: fig.body.position.z + Math.cos(fig.heading) * 5 };
    },
    emote(id, kind) {
      const fig = figures.get(id);
      if (!fig) return;
      if (kind === "jump") fig.jumpAt = fig.jumpAt || performance.now();
      else fig.emote = { kind, until: performance.now() + 1600 };
    },
    control(id, send) { mine = id; onMove = send; },
    moved({ id, x, z, r, s }) {
      const fig = figures.get(id);
      if (!fig || id === mine) return;
      fig.remotePos = new THREE.Vector3(x, 0, z);
      fig.remoteRot = r;
      fig.remoteSpeed = s;
      fig.remoteUntil = performance.now() + 30000;
    },
    follow(id) {
      follow = id;
      const fig = figures.get(id);
      if (fig) camera.position.set(fig.body.position.x, 6, fig.body.position.z + 10);
    },
  };
}

const LIMIT = 25;

async function pickWorld(db, wanted) {
  if (wanted) return wanted;
  for (let n = 1; n < 50; n++) {
    const room = db.channel("world-" + n);
    const count = await new Promise(resolve => {
      const done = setTimeout(() => resolve(0), 2500);
      room.on("presence", { event: "sync" }, () => {
        clearTimeout(done);
        resolve(Object.keys(room.presenceState()).length);
      }).subscribe();
    });
    await db.removeChannel(room);
    if (count < LIMIT) return n;
  }
  return 1;
}

export async function connect(db, world, { onCount, onFigures, onWorld, onBoard, wanted, name } = {}) {
  const rows = new Map();
  let online = new Set();
  const n = await pickWorld(db, wanted);
  onWorld?.(n);

  function refresh() {
    for (const row of rows.values()) {
      const here = online.has(row.user_id) && row.status !== "failed";
      if (here && !world.has(row.id)) world.add(row);
      if (!here && world.has(row.id)) world.remove(row.id);
    }
    onFigures?.(world.count());
  }

  function show(row) {
    rows.set(row.id, row);
    if (world.has(row.id) && online.has(row.user_id)) world.add(row);
    refresh();
  }

  db.channel("figures-feed")
    .on("postgres_changes", { event: "*", schema: "public", table: "figures" }, change => {
      if (change.new?.id) show(change.new);
    })
    .subscribe();

  const { data } = await db.from("figures").select("*").order("created_at");
  for (const row of data || []) rows.set(row.id, row);

  const { data: auth } = await db.auth.getSession();
  const me = { user_id: auth.session?.user.id, name: name?.() || "" };
  const room = db.channel("world-" + n, { config: { presence: { key: crypto.randomUUID() }, broadcast: { self: false } } });
  const send = (event, payload) => room.send({ type: "broadcast", event, payload });

  room.on("presence", { event: "sync" }, () => {
    const state = room.presenceState();
    const people = Object.values(state).flat();
    online = new Set(people.map(p => p.user_id).filter(Boolean));
    onCount?.(Object.keys(state).length);
    refresh();
  });
  room.on("broadcast", { event: "move" }, ({ payload }) => world.moved(payload));
  room.on("broadcast", { event: "emote" }, ({ payload }) => world.emote(payload.id, payload.kind));
  room.subscribe(status => {
    if (status !== "SUBSCRIBED") return;
    room.track(me);
  });


  db.channel("places-feed")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "places" }, change => {
      if (change.new?.world === n) { placeRows.set(change.new.id, change.new); world.addPlace(change.new, ownerOf(change.new.user_id)); board(); }
    })
    .subscribe();
  function ownerOf(userId) {
    const fig = [...rows.values()].find(r => r.user_id === userId);
    return fig ? { svg: fig.look?.svg, name: fig.name } : null;
  }
  db.from("places").select("*").eq("world", n).then(({ data }) => { (data || []).forEach(p => { placeRows.set(p.id, p); world.addPlace(p, ownerOf(p.user_id)); }); board(); });

  const heartCount = new Map();
  const placeRows = new Map();
  let boardTimer = null;
  function board() {
    clearTimeout(boardTimer);
    boardTimer = setTimeout(() => {
      const list = [...placeRows.values()]
        .map(p => ({ id: p.id, name: p.name, owner: ownerOf(p.user_id)?.name || "", count: heartCount.get(p.id) || 0 }))
        .filter(p => p.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      onBoard?.(list);
    }, 150);
  }
  const bump = id => { heartCount.set(id, (heartCount.get(id) || 0) + 1); world.setHearts(id, heartCount.get(id)); board(); };
  db.from("hearts").select("place_id").then(({ data }) => (data || []).forEach(h => bump(h.place_id)));
  db.channel("hearts-feed")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "hearts" }, change => bump(change.new.place_id))
    .subscribe();

  refresh();
  return {
    world: n,
    async heart(placeId) {
      const { error } = await db.from("hearts").insert({ place_id: placeId });
      return !error;
    },
    async build(what) {
      const spot = world.spotAhead();
      const { data, error } = await db.functions.invoke("build-place", { body: { ...what, world: n, ...spot } });
      if (error || !data?.place) {
        let msg = "Couldn't build that, try something else";
        try { msg = (await error.context.json()).error || msg; } catch {}
        throw new Error(msg);
      }
      world.addPlace(data.place, ownerOf(data.place.user_id));
      return data.place;
    },
    send: move => send("move", move),
    emote: (id, kind) => { world.emote(id, kind); send("emote", { id, kind }); },
  };
}

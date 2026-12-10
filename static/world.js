import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const AREA = 10;
const speeds = { stroll: 1.2, bounce: 1.6, zoom: 3.2, wobble: 1 };

export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#ffffff");
  scene.fog = new THREE.Fog("#ffffff", 30, 70);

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

  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.MeshStandardMaterial({ color: "#ffffff" }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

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
    return { id: row.id, row, body, legL, legR, armL, armR, head, look, target: randomSpot(), phase: Math.random() * 10, pause: 0, remoteUntil: 0, remotePos: null };
  }

  function add(row) {
    const old = figures.get(row.id);
    if (old) scene.remove(old.body);
    const fig = build(row);
    if (old) {
      fig.body.position.copy(old.body.position);
      fig.remoteUntil = old.remoteUntil;
      fig.remotePos = old.remotePos;
    }
    figures.set(row.id, fig);
    return fig;
  }

  function animate(fig, moving, speed, t) {
    const swing = moving ? Math.sin(t * speed * 5 + fig.phase) : 0;
    fig.legL.rotation.x = swing * 0.7;
    fig.legR.rotation.x = -swing * 0.7;
    fig.armL.rotation.x = -swing * 0.6;
    fig.armR.rotation.x = swing * 0.6;
    fig.body.position.y = fig.look.walk === "bounce" ? Math.abs(swing) * 0.35 : 0;
    fig.body.rotation.z = fig.look.walk === "wobble" ? swing * 0.15 : 0;
  }

  function stepMine(fig, dt, t) {
    const moving = input.lengthSq() > 0.01;
    if (moving) {
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      const dir = forward.multiplyScalar(-input.y).add(right.multiplyScalar(input.x));
      if (dir.lengthSq() > 1) dir.normalize();
      fig.body.position.addScaledVector(dir, 4 * dt);
      const r = Math.hypot(fig.body.position.x, fig.body.position.z);
      if (r > 40) fig.body.position.multiplyScalar(40 / r);
      fig.body.rotation.y = Math.atan2(dir.x, dir.z);
    }
    animate(fig, moving, 3, t);
    const now = performance.now();
    if (onMove && now - lastSent > 100) {
      lastSent = now;
      onMove({ id: fig.id, x: fig.body.position.x, z: fig.body.position.z, r: fig.body.rotation.y, m: moving });
    }
  }

  function stepRemote(fig, dt, t) {
    const to = fig.remotePos.clone().sub(fig.body.position);
    to.y = 0;
    fig.body.position.addScaledVector(to, Math.min(1, dt * 8));
    fig.body.rotation.y = fig.remoteRot;
    animate(fig, fig.remoteMoving, 3, t);
  }

  function step(fig, dt, t) {
    if (fig.id === mine) return stepMine(fig, dt, t);
    if (fig.remoteUntil > performance.now()) return stepRemote(fig, dt, t);
    const speed = speeds[fig.look.walk] || 1.2;
    const to = fig.target.clone().sub(fig.body.position);
    to.y = 0;
    if (fig.pause > 0) {
      fig.pause -= dt;
      animate(fig, false, speed, t);
      fig.armL.rotation.x = Math.sin(t * 6 + fig.phase) * 0.6;
      return;
    }
    if (to.length() < 0.3) {
      fig.target = randomSpot();
      fig.pause = Math.random() < 0.4 ? 1 + Math.random() * 2 : 0;
      return;
    }
    to.normalize();
    fig.body.position.addScaledVector(to, speed * dt);
    fig.body.rotation.y = Math.atan2(to.x, to.z);
    animate(fig, true, speed, t);
  }

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    for (const fig of figures.values()) step(fig, dt, t);
    if (follow && figures.has(follow)) {
      const p = figures.get(follow).body.position;
      controls.target.lerp(new THREE.Vector3(p.x, 1.5, p.z), 0.08);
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
    control(id, send) { mine = id; onMove = send; },
    moved({ id, x, z, r, m }) {
      const fig = figures.get(id);
      if (!fig || id === mine) return;
      fig.remotePos = new THREE.Vector3(x, 0, z);
      fig.remoteRot = r;
      fig.remoteMoving = m;
      fig.remoteUntil = performance.now() + (m ? 4000 : 8000);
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

export async function connect(db, world, { onCount, onFigures, onWorld, wanted } = {}) {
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
  const room = db.channel("world-" + n, { config: { presence: { key: crypto.randomUUID() }, broadcast: { self: false } } });
  room.on("presence", { event: "sync" }, () => {
    const state = room.presenceState();
    online = new Set(Object.values(state).flat().map(p => p.user_id).filter(Boolean));
    onCount?.(Object.keys(state).length);
    refresh();
  });
  room.on("broadcast", { event: "move" }, ({ payload }) => world.moved(payload));
  room.subscribe(status => { if (status === "SUBSCRIBED") room.track({ user_id: auth.session?.user.id, at: Date.now() }); });
  refresh();
  return { world: n, send: move => room.send({ type: "broadcast", event: "move", payload: move }) };
}

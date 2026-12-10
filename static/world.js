import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js";

const AREA = 18;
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
  camera.position.set(0, 14, 26);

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

  function faceTexture(url, crop) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    if (!url) return texture;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const side = crop.size * img.width;
      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 128, 120, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, crop.x * img.width, crop.y * img.height, side, side, 0, 0, 256, 256);
      ctx.restore();
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#222";
      ctx.beginPath();
      ctx.arc(128, 128, 122, 0, Math.PI * 2);
      ctx.stroke();
      texture.needsUpdate = true;
    };
    img.src = url;
    return texture;
  }

  function build(row, url) {
    const look = row.look || { crop: { x: 0, y: 0, size: 1 }, color: "#333333", height: 1, walk: "stroll" };
    const material = new THREE.MeshStandardMaterial({ color: look.color });
    const body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8), material);
    torso.position.y = 1.5;
    torso.castShadow = true;
    const legL = limb(material, 1), legR = limb(material, 1);
    legL.position.set(-0.12, 1, 0);
    legR.position.set(0.12, 1, 0);
    const armL = limb(material, 0.8), armR = limb(material, 0.8);
    armL.position.set(-0.1, 1.9, 0);
    armR.position.set(0.1, 1.9, 0);
    armL.rotation.z = -0.5;
    armR.rotation.z = 0.5;
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTexture(url, look.crop) }));
    head.scale.set(1.1, 1.1, 1);
    head.position.y = 2.55;
    const tag = label(row.name);
    tag.position.y = 3.4;
    body.add(torso, legL, legR, armL, armR, head, tag);
    body.scale.setScalar(look.height);
    body.position.copy(randomSpot());
    scene.add(body);
    return { row, body, legL, legR, armL, armR, head, look, target: randomSpot(), phase: Math.random() * 10, pause: 0 };
  }

  function add(row, url) {
    const old = figures.get(row.id);
    if (old) scene.remove(old.body);
    const fig = build(row, url);
    if (old) fig.body.position.copy(old.body.position);
    figures.set(row.id, fig);
    return fig;
  }

  function step(fig, dt, t) {
    const speed = speeds[fig.look.walk] || 1.2;
    const to = fig.target.clone().sub(fig.body.position);
    to.y = 0;
    if (fig.pause > 0) {
      fig.pause -= dt;
      fig.legL.rotation.x = fig.legR.rotation.x = 0;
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
    const swing = Math.sin(t * speed * 5 + fig.phase);
    fig.legL.rotation.x = swing * 0.7;
    fig.legR.rotation.x = -swing * 0.7;
    fig.armL.rotation.x = -swing * 0.6;
    fig.armR.rotation.x = swing * 0.6;
    fig.body.position.y = fig.look.walk === "bounce" ? Math.abs(swing) * 0.35 : 0;
    fig.body.rotation.z = fig.look.walk === "wobble" ? swing * 0.15 : 0;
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

  return {
    add,
    count: () => figures.size,
    follow(id) {
      follow = id;
      const fig = figures.get(id);
      if (fig) camera.position.set(fig.body.position.x, 6, fig.body.position.z + 10);
    },
  };
}

export function connect(db, world, { onCount, onFigures } = {}) {
  function show(row) {
    if (row.status === "making") return world.add({ ...row, look: null }, null);
    db.storage.from("drawings").createSignedUrl(row.photo_path, 3600).then(({ data }) => {
      world.add(row, data?.signedUrl);
      onFigures?.(world.count());
    });
  }

  db.channel("world")
    .on("postgres_changes", { event: "*", schema: "public", table: "figures" }, change => {
      if (change.new?.id) show(change.new);
    })
    .subscribe();

  db.from("figures").select("*").order("created_at").then(({ data }) => {
    for (const row of data || []) show(row);
    onFigures?.((data || []).length);
  });

  const room = db.channel("room", { config: { presence: { key: crypto.randomUUID() } } });
  room.on("presence", { event: "sync" }, () => onCount?.(Object.keys(room.presenceState()).length));
  room.subscribe(state => { if (state === "SUBSCRIBED") room.track({ at: Date.now() }); });
}

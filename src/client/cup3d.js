// The 3D cup on a stamp card: each stamp drops a bean in and raises the coffee, and a full
// cup celebrates. The server bundles this file with three.js (see src/vendor.js).
import {
  BufferAttribute, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry,
  DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Plane, PlaneGeometry, Scene, SphereGeometry, Sprite, SpriteMaterial,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three';

const HEIGHT = 1.9; // inside of the glass
const FLOOR = -0.95;
const RIM = FLOOR + HEIGHT;
const radiusAt = (y) => 0.66 + 0.24 * ((y - FLOOR) / HEIGHT);
const coffeeTop = (level) => FLOOR + 0.04 + (HEIGHT - 0.26) * level;
const ORANGE = '#ff5a1f';
const clamp = (value) => Math.min(1, Math.max(0, value));
const easeOut = (k) => 1 - (1 - k) ** 3;
const overshoot = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const between = (low, high) => low + Math.random() * (high - low);

function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  return result;
}

// A soft round blur, used for the shadow and the steam.
const blur = (colour) => texture(128, (context, size) => {
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(${colour},1)`);
  gradient.addColorStop(1, `rgba(${colour},0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
});

// The café's logo, or its initial, on a round sticker on the front of the glass.
function drawSticker(context, size, { image, initial }) {
  const middle = size / 2;
  context.clearRect(0, 0, size, size);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(middle, middle, middle - 4, 0, Math.PI * 2);
  context.fill();
  if (image?.complete && image.naturalWidth) {
    const scale = (size * 0.72) / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, middle - width / 2, middle - height / 2, width, height);
    return;
  }
  const words = initial.split(/\s+/).filter(Boolean);
  const fontSize = words.length > 1 ? size * 0.2 : size * 0.5;
  context.fillStyle = '#17110d';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `900 ${fontSize}px "Schibsted Grotesk", system-ui, sans-serif`;
  words.forEach((word, i) => context.fillText(word, middle, middle + (i - (words.length - 1) / 2) * fontSize));
}

// "stage" is where the cup sits. The canvas covers the whole card, so confetti can fly across it.
export function createCup(canvas, {
  stage, needed, stamps = 0, accent = ORANGE, light = false, image = null, initial = '',
  reducedMotion = false, onCelebrate = null,
}) {
  // Throws where the phone can't draw 3D; the caller then keeps the drawn cup.
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  scene.add(new HemisphereLight(0xffffff, 0x6b4a3a, 2.1));
  const sun = new DirectionalLight(0xffffff, 1.9);
  sun.position.set(-2.5, 4, 3.5);
  scene.add(sun);

  const cup = new Group(); // everything that turns and bounces
  scene.add(cup);
  const add = (geometry, material, { y = 0, order = 0, parent = cup } = {}) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.y = y;
    mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  };
  const solid = (colour, options = {}) => new MeshStandardMaterial({ color: colour, roughness: 0.4, ...options });
  const clear = (colour, opacity) =>
    new MeshStandardMaterial({ color: colour, roughness: 0.15, transparent: true, opacity, depthWrite: false });
  const flat = (colour, opacity) =>
    new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false });

  // ---- The glass, its handle and saucer ----
  const edge = light ? '#8b7d74' : '#ffffff';
  const glass = clear(light ? '#8fa3ad' : '#ffffff', light ? 0.2 : 0.13);
  glass.side = DoubleSide;
  add(new CylinderGeometry(radiusAt(RIM) + 0.03, radiusAt(FLOOR) + 0.03, HEIGHT, 48, 1, true), glass,
    { y: FLOOR + HEIGHT / 2, order: 3 });
  add(new CylinderGeometry(radiusAt(FLOOR) + 0.03, radiusAt(FLOOR), 0.11, 48), clear(edge, 0.4), { y: FLOOR - 0.05, order: 3 });
  add(new TorusGeometry(radiusAt(RIM) + 0.03, 0.036, 10, 64), clear(edge, 0.92), { y: RIM, order: 4 })
    .rotation.x = Math.PI / 2;
  // Two streaks of light make it read as glass.
  for (const [start, width, opacity] of [[-0.98, 0.13, 0.34], [-0.76, 0.045, 0.24]]) {
    add(new CylinderGeometry(radiusAt(RIM - 0.2) + 0.04, radiusAt(FLOOR + 0.2) + 0.04, HEIGHT - 0.4, 6, 1, true, start, width),
      flat('#ffffff', opacity), { y: FLOOR + HEIGHT / 2, order: 5 });
  }
  const handleArc = Math.PI * 1.2;
  const handle = add(new TorusGeometry(0.42, 0.1, 14, 40, handleArc), solid(accent), { y: 0.02 });
  handle.position.x = radiusAt(0.02) + 0.14; // far enough out that the ends stay outside the glass
  handle.rotation.z = -handleArc / 2;
  add(new CylinderGeometry(1.14, 1.04, 0.1, 64), solid(accent, { roughness: 0.55 }), { y: FLOOR - 0.16 });
  const shadow = add(new PlaneGeometry(3.3, 3.3), new MeshBasicMaterial({
    map: blur('0,0,0'), transparent: true, opacity: 0.34, depthWrite: false,
  }), { y: FLOOR - 0.23, parent: scene });
  shadow.rotation.x = -Math.PI / 2;

  // One mark for each stamp, like a measuring glass.
  const every = needed > 12 ? 5 : 1;
  for (let i = every; i < needed; i += every) {
    const y = coffeeTop(i / needed);
    add(new TorusGeometry(radiusAt(y) + 0.04, 0.011, 6, 16, 0.3), flat(edge, 0.75), { y, order: 5 })
      .rotation.set(Math.PI / 2, 0, Math.PI / 2 + 0.52);
  }

  // ---- The café's sticker ----
  const stickerTexture = texture(256, (context, size) => drawSticker(context, size, { image, initial }));
  const redraw = () => {
    drawSticker(stickerTexture.image.getContext('2d'), 256, { image, initial });
    stickerTexture.needsUpdate = true;
    wake();
  };
  add(new CylinderGeometry(radiusAt(0.17) + 0.055, radiusAt(-0.43) + 0.055, 0.6, 24, 1, true, -0.39, 0.78),
    new MeshBasicMaterial({ map: stickerTexture, transparent: true, depthWrite: false }), { y: -0.13, order: 6 });

  // ---- Coffee ----
  const cut = new Plane(new Vector3(0, -1, 0), 0); // hides the coffee above its level
  const body = new CylinderGeometry(radiusAt(RIM) - 0.02, radiusAt(FLOOR) - 0.02, HEIGHT - 0.05, 48, 8, false);
  const deep = new Color('#2b1308');
  const caramel = new Color('#8a4b22');
  const positions = body.getAttribute('position');
  const colours = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i += 1) {
    const colour = deep.clone().lerp(caramel, clamp(positions.getY(i) / (HEIGHT - 0.05) + 0.5));
    colours.set([colour.r, colour.g, colour.b], i * 3);
  }
  body.setAttribute('color', new BufferAttribute(colours, 3));
  const coffee = add(body, solid('#ffffff', { vertexColors: true, roughness: 0.3, clippingPlanes: [cut] }),
    { y: FLOOR + (HEIGHT - 0.05) / 2 + 0.02 });
  const surface = new Group();
  cup.add(surface);
  add(new CircleGeometry(1, 48), solid('#a3632f', { roughness: 0.25 }), { parent: surface }).rotation.x = -Math.PI / 2;
  add(new TorusGeometry(0.965, 0.035, 8, 64), solid('#dcae74', { roughness: 0.5 }), { parent: surface }).rotation.x = Math.PI / 2;

  // ---- Milk foam with a little heart, on a full cup ----
  const foam = new Group();
  foam.position.y = coffeeTop(1);
  cup.add(foam);
  add(new CylinderGeometry(radiusAt(coffeeTop(1) + 0.17) - 0.03, radiusAt(coffeeTop(1)) - 0.02, 0.17, 48, 1, true),
    solid('#f1ddbd', { roughness: 0.8 }), { y: 0.085, parent: foam });
  const art = texture(256, (context) => {
    context.fillStyle = '#f7e8cd';
    context.fillRect(0, 0, 256, 256);
    context.strokeStyle = '#c88f55';
    context.lineWidth = 12;
    context.beginPath();
    context.arc(128, 128, 112, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#b4743a';
    context.beginPath();
    context.moveTo(128, 196);
    context.bezierCurveTo(46, 138, 58, 58, 128, 100);
    context.bezierCurveTo(198, 58, 210, 138, 128, 196);
    context.fill();
  });
  add(new CircleGeometry(radiusAt(coffeeTop(1) + 0.17) - 0.03, 48), new MeshBasicMaterial({ map: art }),
    { y: 0.17, parent: foam }).rotation.x = -Math.PI / 2;

  // ---- Beans, confetti and steam ----
  const beanShape = new SphereGeometry(0.15, 20, 14);
  const beanSkin = solid('#7b4420', { roughness: 0.45 });
  const grooveShape = new TubeGeometry(new CatmullRomCurve3([
    new Vector3(-0.13, 0.085, 0), new Vector3(-0.045, 0.1, 0.028),
    new Vector3(0.045, 0.1, -0.028), new Vector3(0.13, 0.085, 0),
  ]), 14, 0.014, 6);
  const grooveSkin = solid('#2e1607');
  const chipShape = new PlaneGeometry(0.17, 0.1);
  const chipSkins = [accent, '#ffffff', ORANGE, '#ffd447'].map((colour) => solid(colour, { side: DoubleSide }));

  function bean() {
    const outer = new Group();
    const inner = new Group();
    inner.scale.setScalar(1.35);
    outer.add(inner);
    add(beanShape, beanSkin, { parent: inner }).scale.set(1, 0.66, 0.76);
    add(grooveShape, grooveSkin, { parent: inner });
    return outer;
  }

  const particles = [];
  function throwPiece(object, { position, velocity, gravity = 6.5, life = 1.5, floor = null, onLand = null, delay = 0 }) {
    object.position.copy(position);
    object.rotation.set(between(0, 6), between(0, 6), between(0, 6));
    object.visible = delay <= 0;
    scene.add(object);
    particles.push({
      object, velocity, gravity, life, floor, onLand, delay, age: 0,
      spin: new Vector3(between(-7, 7), between(-7, 7), between(-7, 7)),
    });
  }

  const steamMap = blur(light ? '150,132,120' : '255,255,255');
  const steam = Array.from({ length: 6 }, (_, i) => {
    const puff = new Sprite(new SpriteMaterial({ map: steamMap, transparent: true, opacity: 0, depthWrite: false }));
    puff.renderOrder = 7;
    scene.add(puff);
    return { puff, offset: i / 6 };
  });

  // ---- State and animation ----
  const full = () => count >= needed;
  let count = stamps;
  let level = clamp(stamps / needed);
  let froth = full() ? 1 : 0;
  let slosh = 0;
  let turn = 0; // from dragging
  let turnSpeed = 0;
  let whirl = 0; // from celebrating
  let squash = 0;
  let aliveUntil = 0;
  let steamUntil = 0;
  let partyUntil = 0; // so two rewards at once make one celebration
  let tweens = [];
  let frame = 0;
  let previous = 0;
  let onScreen = true;
  let dragging = null;

  function tween(duration, update, { delay = 0, key = null, done = null } = {}) {
    if (key) tweens = tweens.filter((item) => item.key !== key);
    tweens.push({ start: performance.now() + delay, duration, update, done, key });
    wake();
  }

  function wake() {
    if (!frame && onScreen && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function apply(time) {
    const alive = reducedMotion ? 0 : clamp((aliveUntil - time) / 1500);
    cup.rotation.y = turn + whirl + Math.sin(time / 850) * 0.24 * alive;
    cup.position.y = squash > 0 ? Math.sin(squash * Math.PI) * 0.09 : 0;
    cup.scale.set(1 + squash * 0.035, 1 - squash * 0.05, 1 + squash * 0.035);
    cup.updateMatrixWorld();

    const height = coffeeTop(level);
    const tilt = Math.sin(time / 75) * slosh;
    coffee.visible = surface.visible = level > 0.004;
    surface.position.y = height;
    surface.rotation.z = tilt;
    surface.scale.setScalar(radiusAt(height) - 0.022);
    cut.setFromNormalAndCoplanarPoint(
      new Vector3(Math.sin(tilt), -Math.cos(tilt), 0).applyQuaternion(cup.quaternion),
      new Vector3(0, height, 0).applyMatrix4(cup.matrixWorld),
    );
    foam.visible = froth > 0.01;
    foam.scale.y = Math.max(0.01, froth);
    surface.visible = surface.visible && froth < 0.5;

    const steaming = full() && !reducedMotion && time < steamUntil;
    for (const { puff, offset } of steam) {
      const phase = (time / 2100 + offset) % 1;
      puff.position.set(Math.sin(phase * 7 + offset * 9) * 0.22, RIM + 0.12 + phase * 0.95, 0);
      puff.scale.setScalar(0.3 + phase * 0.42);
      puff.material.opacity = steaming
        ? Math.sin(phase * Math.PI) * 0.34 * clamp((steamUntil - time) / 1200) * froth
        : 0;
    }
  }

  function tick(time) {
    frame = 0;
    const step = Math.min((time - (previous || time - 16)) / 1000, 0.05);
    previous = time;

    for (const item of [...tweens]) {
      const k = clamp((time - item.start) / item.duration);
      if (time < item.start) continue;
      item.update(k);
      if (k === 1) {
        tweens = tweens.filter((other) => other !== item);
        item.done?.();
      }
    }

    for (const piece of [...particles]) {
      if (piece.delay > 0) {
        piece.delay -= step;
        piece.object.visible = piece.delay <= 0;
        continue;
      }
      piece.age += step;
      piece.velocity.y -= piece.gravity * step;
      piece.object.position.addScaledVector(piece.velocity, step);
      piece.object.rotation.x += piece.spin.x * step;
      piece.object.rotation.y += piece.spin.y * step;
      piece.object.rotation.z += piece.spin.z * step;
      piece.object.scale.setScalar(clamp((piece.life - piece.age) * 3.5));
      const landed = piece.floor !== null && piece.object.position.y <= piece.floor;
      if (landed || piece.age >= piece.life) {
        scene.remove(piece.object);
        particles.splice(particles.indexOf(piece), 1);
        if (landed) piece.onLand?.();
      }
    }

    slosh *= Math.exp(-3.2 * step);
    if (slosh < 0.002) slosh = 0;
    if (!dragging && turnSpeed) {
      turn += turnSpeed;
      turnSpeed *= Math.exp(-4 * step);
      if (Math.abs(turnSpeed) < 0.002) turnSpeed = 0;
    }

    apply(time);
    renderer.render(scene, camera);
    canvas.dataset.ready = 'true';

    const busy = tweens.length || particles.length || slosh || turnSpeed || dragging
      || (!reducedMotion && (time < aliveUntil || (full() && time < steamUntil)));
    if (busy) wake();
    else previous = 0;
  }

  function hop() {
    if (!reducedMotion) tween(420, (k) => { squash = Math.sin(k * Math.PI) * (1 - k * 0.4); }, { key: 'hop' });
  }

  function pourTo(target, delay = 0) {
    const from = level;
    tween(800, (k) => { level = clamp(from + (target - from) * (target > from ? overshoot(k) : easeOut(k))); },
      { delay, key: 'level' });
  }

  function frothTo(target, delay = 0) {
    const from = froth;
    tween(650, (k) => { froth = Math.max(0, from + (target - from) * overshoot(k)); }, { delay, key: 'froth' });
  }

  function celebrate({ delay = 0 } = {}) {
    const now = performance.now();
    aliveUntil = now + delay + 7000;
    steamUntil = now + delay + 14000;
    if (reducedMotion || now < partyUntil) {
      wake();
      return;
    }
    partyUntil = now + delay + 2500;
    tween(1250, (k) => { whirl = k === 1 ? 0 : easeOut(k) * Math.PI * 2; }, {
      delay, key: 'whirl',
    });
    for (let i = 0; i < 90; i += 1) {
      const angle = between(0, Math.PI * 2);
      const out = between(0.3, 2.3);
      throwPiece(i % 6 === 0 ? bean() : new Mesh(chipShape, chipSkins[i % chipSkins.length]), {
        position: new Vector3(Math.cos(angle) * 0.3, RIM + 0.1, Math.sin(angle) * 0.3),
        velocity: new Vector3(Math.cos(angle) * out, between(1.8, 5.2), Math.sin(angle) * out * 0.5),
        gravity: between(4, 5.5),
        life: between(1.8, 2.8),
        delay: delay / 1000 + between(0, 0.2),
      });
    }
    if (onCelebrate) tween(1, () => {}, { delay, done: onCelebrate });
    wake();
  }

  function set(next, { animate = false } = {}) {
    const before = count;
    const wasFull = full();
    count = next;
    const target = clamp(count / needed);
    const now = performance.now();

    if (!animate || reducedMotion) {
      tweens = [];
      level = target;
      froth = full() ? 1 : 0;
      steamUntil = now + 14000;
      wake();
      return;
    }
    aliveUntil = now + 6000;

    if (next > before) {
      // One bean per stamp drops in; the coffee rises as the first one lands.
      const beans = Math.min(3, next - before);
      for (let i = 0; i < beans; i += 1) {
        throwPiece(bean(), {
          position: new Vector3(between(-0.22, 0.22), 2.15, between(-0.15, 0.15)),
          velocity: new Vector3(0, -0.2, 0),
          gravity: 5.5,
          life: 2,
          floor: coffeeTop(level) + 0.08,
          delay: i * 0.18,
          onLand: i === 0 ? () => {
            slosh = 0.11;
            hop();
            pourTo(clamp(count / needed)); // more stamps may have arrived while it fell
            if (full() && !wasFull) {
              frothTo(1, 500);
              celebrate({ delay: 650 });
            }
          } : () => { slosh = 0.08; },
        });
      }
    } else {
      if (!full()) frothTo(0);
      pourTo(target, full() ? 0 : 200);
      slosh = 0.08;
    }
    wake();
  }

  // ---- Playing with it: drag to spin, tap to make it jump ----
  stage.addEventListener('pointerdown', (event) => {
    dragging = { x: event.clientX, moved: 0 };
    turnSpeed = 0;
    stage.setPointerCapture?.(event.pointerId);
    wake();
  });
  stage.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const move = event.clientX - dragging.x;
    dragging.x = event.clientX;
    dragging.moved += Math.abs(move);
    turn += move * 0.013;
    turnSpeed = move * 0.013;
    wake();
  });
  const release = () => {
    if (dragging && dragging.moved < 6) {
      aliveUntil = performance.now() + 3500;
      steamUntil = performance.now() + 9000;
      slosh = level > 0 ? 0.09 : 0;
      hop();
    }
    dragging = null;
    wake();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', () => { dragging = null; });

  // ---- Size, visibility and start ----
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const { clientWidth: across, clientHeight: down } = stage;
    if (!width || !height || !across || !down) return;
    renderer.setSize(width, height, false);
    // Frame the cup inside the stage, then widen the view to the rest of the canvas.
    camera.aspect = across / down;
    camera.setViewOffset(across, down, -stage.offsetLeft, -stage.offsetTop, width, height);
    // Far enough back to fit the saucer across and the cup up and down.
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(1.45 / spread, 1.52 / (spread * camera.aspect));
    camera.position.set(0, distance * Math.sin(0.33) - 0.24, distance * Math.cos(0.33));
    camera.lookAt(0, -0.24, 0);
    camera.updateProjectionMatrix();
    // Resizing wipes the picture, so draw again at once rather than leave a blank flash.
    apply(performance.now());
    renderer.render(scene, camera);
    wake();
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  sizes.observe(stage);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    wake();
  });
  visibility.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  if (image && !image.complete) image.addEventListener('load', redraw, { once: true });
  document.fonts?.ready.then(redraw);

  aliveUntil = performance.now() + 4500;
  steamUntil = performance.now() + 14000;
  resize();
  canvas.dataset.ready = 'true';

  return {
    set,
    // For a bigger reward. Its stamps are still dropping in, so wait for them.
    celebrate: () => celebrate({ delay: 1100 }),
    redraw: wake,
  };
}

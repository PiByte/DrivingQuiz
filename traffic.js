// Cartoon two-way roads on both sides of the page, drawn with three.js (right-hand traffic)
(() => {
  if (!window.THREE) return;
  const T = THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({ alpha: true, antialias: true }); } catch { return; }
  const cv = renderer.domElement;
  cv.id = 'traffic'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);

  const COLORS = ['#ff5d62', '#4f9dff', '#ffffff', '#ffc61a', '#35d07f', '#b794ff', '#ff9f43'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOne = list => list[rnd(0, list.length) | 0];
  let W, H, L, roads = [], last = 0, clock = 0, narrow = false;
  const paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Tilted orthographic camera; the world is stretched in z so ground coordinates match screen pixels
  const TILT = .62;
  const scene = new T.Scene(), world = new T.Group();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
  cam.position.set(0, 2000 * Math.cos(TILT), 2000 * Math.sin(TILT));
  cam.lookAt(0, 0, 0);
  world.scale.z = 1 / Math.cos(TILT);
  const sun = new T.DirectionalLight('#fff', .55);
  sun.position.set(-1, 2, 1);
  scene.add(world, sun, new T.AmbientLight('#fff', .62));

  // Shared geometries and toon materials
  const grad = new T.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, T.RedFormat);
  grad.needsUpdate = true;
  const cache = {};
  const memo = (k, make) => cache[k] || (cache[k] = make());
  const toon = c => memo('t' + c, () => new T.MeshToonMaterial({ color: c, gradientMap: grad }));
  const flat = (c, o = 1) => memo('f' + c + o, () => new T.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o === 1 }));
  const ink = memo('ink', () => new T.MeshBasicMaterial({ color: '#232338', side: T.BackSide }));
  const rounded = (w, h, d, r) => memo(`r${w},${h},${d},${r}`, () => {
    const s = new T.Shape(), x = w / 2 - r, y = d / 2 - r;
    s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI);
    s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
    return new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, -h / 2, 0);
  });
  const ball = memo('ball', () => new T.SphereGeometry(1, 14, 10));
  const tube = memo('tube', () => new T.CylinderGeometry(1, 1, 1, 14));
  const roof = memo('roof', () => new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4));

  function add(parent, geo, mat, x, y, z, sx = 1, sy = sx, sz = sx, outline = 0) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    if (outline) { // cartoon edge: a slightly bigger back-facing copy
      if (!geo.boundingBox) geo.computeBoundingBox();
      const size = geo.boundingBox.getSize(new T.Vector3()), edge = new T.Mesh(geo, ink);
      edge.scale.set(1 + outline * 2 / (size.x * sx), 1 + outline * 2 / (size.y * sy), 1 + outline * 2 / (size.z * sz));
      m.add(edge);
    }
    parent.add(m);
    return m;
  }
  const slab = (p, x, z, w, d, y, color) => add(p, rounded(w, 2, d, 1), flat(color), x, y, z);

  let scenery = new T.Group(), movers = new T.Group(), trees = [], walkers = [], clouds = [], models = new Map();

  const gable = new T.CylinderGeometry(1, 1, 1, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);

  function tree(x, z, r) {
    const t = new T.Group(); t.position.set(x, 0, z);
    add(t, tube, toon('#9a6238'), 0, r * .6, 0, r * .22, r * 1.2, r * .22, 1.5);
    const green = pickOne(['#3fbf5f', '#2fae6b', '#62cc4f', '#ff9ec4']);
    add(t, ball, toon(green), 0, r * 1.7, 0, r, r, r, 2);
    add(t, ball, toon(green), r * .55, r * 1.35, r * .2, r * .65, r * .65, r * .65, 2);
    scenery.add(t); trees.push(t);
  }

  function house(x, z, s) {
    const wall = pickOne(['#ffe3a3', '#ffb4a2', '#bde0fe', '#e2c6ff', '#fff1e0']);
    add(scenery, rounded(s, s * .7, s * .8, 4), toon(wall), x, s * .35, z, 1, 1, 1, 2);
    add(scenery, gable, toon(pickOne(['#e4574c', '#4a7fd6', '#e8883a'])), x, s * .88, z, s * 1.16, s * .36, s * .52, 2.5);
    add(scenery, rounded(s * .14, s * .34, s * .14, 2), toon('#c9685a'), x + s * .28, s * 1.08, z - s * .14, 1, 1, 1, 1.5);
    add(scenery, rounded(s * .22, s * .38, 4, 1), toon('#7a4a2b'), x, s * .19, z + s * .41);
    for (const dx of [-.3, .3]) add(scenery, rounded(s * .18, s * .18, 4, 1), flat('#8fe3ff'), x + dx * s, s * .42, z + s * .41);
  }

  function person(parent) {
    const p = new T.Group();
    add(p, tube, toon(pickOne(COLORS)), 0, 9, 0, 5, 11, 5, 1.5);
    add(p, ball, toon('#ffd3ae'), 0, 20, 0, 6, 6, 6, 1.5);
    add(p, ball, toon(pickOne(['#3b2a20', '#111111', '#a45a2a'])), 0, 23, -1.5, 5.6, 4, 5.6);
    parent.add(p);
    return p;
  }

  // Sidewalks, grass, trees, houses and lamps for one side of the page
  function decorate(road, x0, x1) {
    const { cx, w } = road, z = y => y - H / 2, mid = cx - W / 2;
    slab(scenery, (x0 + x1) / 2 - W / 2, 0, x1 - x0, H + 200, -6, '#8fd46a');
    for (let k = 0; k < (x1 - x0) * H / 4000; k++)
      add(scenery, ball, flat(pickOne(['#7cc558', '#a3df7c', '#fff3a0', '#ffffff'])), rnd(x0, x1) - W / 2, -4, z(rnd(0, H)), 3, 1, 2);
    slab(scenery, mid, 0, w, H + 200, -3, '#545b70');
    for (const d of [-1, 1]) {
      const sx = mid + d * (w / 2 + 11);
      slab(scenery, sx, 0, 22, H + 200, -2, '#e7ddd0');
      for (let y = 0; y < H + 30; y += 26) slab(scenery, sx, z(y), 22, 1.5, -.5, '#c5b8a8');
      for (let y = 0; y < H + 30; y += 18) slab(scenery, mid + d * (w / 2 + 1), z(y), 4, 18, 0, (y / 18) % 2 ? '#ffffff' : '#ff6b6b');
      slab(scenery, mid + d * (w / 2 - 7), 0, 3, H + 200, -1, '#ffffff');
      const walker = person(movers);
      walkers.push({ p: walker, x: sx, s: rnd(0, H), v: rnd(14, 28) * d });
      // Green space between the sidewalk and the edge of the strip
      const from = cx + d * (w / 2 + 24), to = d < 0 ? x0 : x1, room = Math.abs(to - from);
      if (room < 24) continue;
      for (let y = rnd(30, 80); y < H + 40; y += rnd(85, 140)) {
        const x = from + d * room / 2 - W / 2;
        if (room > 85 && Math.random() < .45) house(x + rnd(-8, 8), z(y), Math.min(64, room * .65));
        else tree(x + rnd(-.2, .2) * room, z(y), Math.min(rnd(14, 22), room * .4));
      }
    }
    for (let y = 0; y < H + 30; y += 44) slab(scenery, mid, z(y), 4, 24, -1, '#ffd93b');
    for (let y = 90; y < H; y += 260) {
      const x = mid + w / 2 + 18;
      add(scenery, tube, toon('#4b5570'), x, 24, z(y), 2.5, 48, 2.5, 1.5);
      add(scenery, ball, flat('#ffe866'), x - 4, 50, z(y), 7, 7, 7);
    }
  }

  function resize() {
    // Mobile browsers fire resize when the address bar hides; don't rebuild the street for that
    if (narrow && innerWidth === W) return;
    W = innerWidth; narrow = (W - 720) / 2 < 120;
    H = narrow ? Math.max(innerHeight, screen.height) : innerHeight; L = H + 160;
    cv.style.height = H + 'px';
    cv.classList.toggle('faint', narrow);
    renderer.setPixelRatio(narrow ? 1 : Math.min(1.5, devicePixelRatio || 1));
    renderer.setSize(W, H, false);
    Object.assign(cam, { left: -W / 2, right: W / 2, top: H / 2, bottom: -H / 2 });
    cam.updateProjectionMatrix();
    const side = (W - 720) / 2;
    world.clear();
    scenery = new T.Group(); movers = new T.Group(); world.add(scenery, movers);
    trees = []; walkers = []; clouds = []; models = new Map();
    const w = narrow ? Math.min(190, W * .52) : Math.min(170, side - 44);
    // Narrow screens get one calm road behind the quiz: no incidents and no clouds
    roads = (narrow ? [W / 2] : [side / 2, W - side / 2]).map(cx => ({ cx, w, cy: H * .66, cars: [], ped: { state: 'idle', t: 0, dir: 1, timer: rnd(3, 8) } }));
    roads.forEach((road, n) => {
      decorate(road, n ? W - side + 6 : 0, narrow ? W : n ? W : side - 6);
      road.zebra = new T.Group(); road.walker = person(movers); movers.add(road.zebra);
      for (let k = -w / 2 + 14; k < w / 2 - 12; k += 18) slab(road.zebra, road.cx - W / 2 + k + 4, road.cy - H / 2, 10, 30, 0, '#ffffff');
      const sx = road.cx - W / 2 + w / 2 + 6, sz = road.cy - H / 2 - 24;
      add(scenery, tube, toon('#4b5570'), sx, 18, sz, 2.5, 36, 2.5, 1.5);
      add(scenery, rounded(11, 13, 9, 3), toon('#2b2f3d'), sx, 40, sz, 1, 1, 1, 1.5);
      road.lamp = add(scenery, ball, flat('#2fe07a'), sx, 47, sz, 4.5);
      for (const [lane, side] of [[0, 1], [1, -1]]) // stop lines
        slab(road.zebra, road.cx - W / 2 + side * w / 4, road.cy - H / 2 + side * 24, w / 2 - 12, 4, 0, '#ffffff')
      const cloud = new T.Group();
      [[0, 0, 24], [22, 6, 17], [-22, 7, 15]].forEach(([x, z, r]) => add(cloud, ball, flat('#ffffff', .72), x, 0, z, r, r * .5, r * .8));
      if (narrow) cloud.visible = false;
      movers.add(cloud);
      clouds.push({ g: cloud, x: road.cx - W / 2, s: rnd(0, H) });
      // Seed evenly spaced cars, clear of the crossing
      for (const lane of [0, 1])
        for (let s = rnd(20, 120); s < L - 100; s += rnd(190, 300))
          if (Math.abs(s - crossAt(road, lane)) > 90) spawn(road, lane, s);
    });
    draw(0);
  }

  // Lane 0 drives up (right half), lane 1 drives down (left half); s is the distance travelled.
  // No lane changes: each car keeps a gap to the one ahead, so cars can never overlap.
  const BRAKE = 140, GAP = 16;
  const crossAt = (road, lane) => lane ? road.cy + 80 : H + 80 - road.cy;
  const stopAt = (road, c) => crossAt(road, c.lane) - 28 - c.len / 2;

  function spawn(road, lane, s = 0) {
    const truck = Math.random() < .15, len = truck ? 66 : 40, vmax = truck ? rnd(45, 60) : rnd(65, 115);
    if (road.cars.some(c => c.lane === lane && Math.abs(c.s - s) < (c.len + len) / 2 + 60)) return;
    road.cars.push({ lane, s, v: Math.min(vmax, 55), vmax, len, color: pickOne(COLORS), brake: false, go: false });
  }

  function step(road, dt) {
    // Pedestrian: waits for a red light, crosses once the zebra is safe, then waits on the other side
    const p = road.ped;
    if (p.state === 'idle' && (p.timer -= dt) < 0) {
      p.state = 'wait';
      // Cars too close to stop smoothly are allowed through
      road.cars.forEach(c => c.go = stopAt(road, c) - c.s < c.v * c.v / (2 * BRAKE) + 4);
    } else if (p.state === 'wait') {
      const busy = road.cars.some(c => {
        const d = c.s - crossAt(road, c.lane);
        return Math.abs(d) < c.len / 2 + 22 || (c.go && d < 0);
      });
      if (!busy) p.state = 'walk';
    } else if (p.state === 'walk') {
      p.t += p.dir * dt / 4;
      if (p.t >= 1 || p.t <= 0) {
        p.t = p.dir > 0 ? 1 : 0; p.dir *= -1;
        p.state = 'idle'; p.timer = rnd(7, 14);
      }
    }
    const red = p.state !== 'idle';

    for (const lane of [0, 1]) {
      let lead = null;
      for (const c of road.cars.filter(c => c.lane === lane).sort((x, y) => y.s - x.s)) {
        let limit = lead ? lead.s - (lead.len + c.len) / 2 - GAP : Infinity;
        if (red && !c.go) {
          const line = stopAt(road, c);
          if (c.s <= line + 1) limit = Math.min(limit, line);
        }
        const room = Math.max(0, limit - c.s);
        const want = Math.min(c.vmax, Math.sqrt(2 * BRAKE * room));
        c.brake = want < c.v - 1 || want < 5;
        c.v = Math.min(want, c.v + 55 * dt);
        c.s += Math.min(c.v * dt, room);
        lead = c;
      }
    }
    road.cars = road.cars.filter(c => c.s < L);
    if (Math.random() < dt * .9) spawn(road, Math.random() < .5 ? 0 : 1);
  }

  function carModel(c) {
    const m = new T.Group(), body = new T.Group(), len = c.len, truck = len > 50;
    add(m, ball, flat('#000000', .25), 4, 0, 4, 20, .5, len * .62);
    add(body, rounded(30, 12, len + 4, 9), toon(c.color), 0, 11, 0, 1, 1, 1, 2);
    if (truck) {
      add(body, rounded(28, 20, len * .58, 4), toon('#f3f0ff'), 0, 27, len * .18, 1, 1, 1, 2);
      add(body, rounded(26, 14, 20, 6), toon(c.color), 0, 24, -len * .28, 1, 1, 1, 2);
      add(body, rounded(22, 8, 4, 1), flat('#9fe8ff'), 0, 26, -len * .28 - 10);
    } else {
      add(body, rounded(24, 11, 22, 8), flat('#9fe8ff'), 0, 22, 3, 1, 1, 1, 2);
      add(body, rounded(24, 4, 17, 7), toon(c.color), 0, 29, 4, 1, 1, 1, 1.5);
    }
    for (const z of [-len / 2 - 2, len / 2 + 2]) add(body, rounded(28, 4, 5, 2), toon('#cfd5e2'), 0, 7, z, 1, 1, 1, 1);
    for (const x of [-17, 17]) add(body, rounded(5, 4, 5, 2), toon(c.color), x, 17, -len * .2, 1, 1, 1, 1);
    if (c.color === '#ffc61a' && !truck) add(body, rounded(13, 6, 7, 2), flat('#ffffff'), 0, 34, 4, 1, 1, 1, 1.5);
    m.wheels = [];
    for (const x of [-15, 15]) for (const z of [-len * .3, len * .3]) {
      const wheel = new T.Group(); wheel.position.set(x, 7, z);
      add(wheel, tube, toon('#262633'), 0, 0, 0, 7, 6, 7).rotation.z = Math.PI / 2;
      add(wheel, rounded(7, 3, 8, 1), toon('#dfe3ee'), 0, 0, 0);
      m.add(wheel); m.wheels.push(wheel);
    }
    const front = -len / 2 - 2;
    m.tails = [];
    for (const x of [-9, 9]) {
      add(body, ball, flat('#fff6a8'), x, 13, front - 2, 4, 4, 2);
      m.tails.push(add(body, ball, flat('#8a2a2a'), x, 13, 2 - front, 4, 3, 2));
    }
    m.add(body); m.body = body;
    movers.add(m);
    return m;
  }

  function draw(dt) {
    clock += dt;
    const live = new Set();
    for (const road of roads) {
      for (const c of road.cars) {
        live.add(c);
        const m = models.get(c) || models.set(c, carModel(c)).get(c);
        const own = c.lane ? -1 : 1, x = road.cx + own * road.w / 4;
        m.position.set(x - W / 2, 0, (c.lane ? c.s - 80 : H + 80 - c.s) - H / 2);
        m.rotation.y = c.lane ? Math.PI : 0;
        m.body.position.y = Math.sin(clock * 12 + c.vmax) * Math.min(.8, c.v / 80);
        m.wheels.forEach(w => w.rotation.x -= c.v * dt / 7);
        m.tails.forEach(t => t.material = flat(c.brake ? '#ff2a2a' : '#8a2a2a'));
      }
      const p = road.ped;
      road.walker.position.set(road.cx - W / 2 - road.w / 2 - 9 + (road.w + 18) * p.t, p.state === 'walk' ? Math.abs(Math.sin(clock * 9)) * 3 : 0, road.cy - H / 2);
      road.lamp.material = flat(p.state === 'idle' ? '#2fe07a' : '#ff3b3b');
    }
    for (const [c, m] of models) if (!live.has(c)) { movers.remove(m); models.delete(c); }
    for (const w of walkers) {
      w.s = (w.s + w.v * dt + H + 60) % (H + 60);
      w.p.position.set(w.x, Math.abs(Math.sin(clock * 8 + w.x)) * 2.5, w.s - 30 - H / 2);
    }
    for (const c of clouds) {
      c.s = (c.s + 9 * dt) % (H + 200);
      c.g.position.set(c.x + Math.sin(clock * .25 + c.x) * 30, 110, c.s - 100 - H / 2);
    }
    trees.forEach((t, k) => t.rotation.z = Math.sin(clock * 1.6 + k) * .05);
    renderer.render(scene, cam);
  }

  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) { const t = narrow ? dt * .55 : dt; roads.forEach(r => step(r, t)); draw(t); }
    requestAnimationFrame(loop);
  }

  addEventListener('resize', resize);
  resize(); requestAnimationFrame(loop);
})();
// Items, rules and controls are in items.js and game.js.
// Builds the forest, the cabin, the characters and the PS1 look.
const CELL = 15, CELLS = 5, INNER = CELL * CELLS / 2;  // the first forest around the campfire: 5 x 5 areas
const HALF = 75;                                       // the whole world goes from -HALF to HALF
const GROUND = 180;                                    // size of the grass, a little larger than the world
const ROOM = { x: 4.6, z: 3.8, h: 3.7, door: { x: 3.7, z: 1 }, bed: { x: -3.5, z: -2.2 }, table: { x: 2.9, z: -2.8 } };   // half width, half depth, height
const ROOM_X = 200;                                    // the cabin interior sits far away from the forest

const World = window.THREE && (() => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  let seed = 1337;                                     // change this number for a different forest
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const range = (a, b) => a + rnd() * (b - a);

  // ---------- PS1 look ----------
  const snap = { value: new T.Vector2(160, 120) };
  function ps1(mat) {                                  // makes corners wobble onto a coarse grid
    mat.onBeforeCompile = s => {
      s.uniforms.snap = snap;
      s.vertexShader = 'uniform vec2 snap;\n' + s.vertexShader.replace('#include <project_vertex>',
        `#include <project_vertex>
        if (gl_Position.w > 0.1) {
          vec2 p = gl_Position.xy / gl_Position.w;
          gl_Position.xy = floor(p * snap + 0.5) / snap * gl_Position.w;
        }`);
    };
    return mat;
  }
  function tex(size, paint, repeat = 1) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    paint(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c);
    t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat);
    return t;
  }
  const speckle = (lo, hi) => (g, n) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = range(lo, hi) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1);
    }
  };
  const grit = tex(32, speckle(150, 255));
  const solid = ps1(new T.MeshLambertMaterial({ map: grit, vertexColors: true, side: T.DoubleSide }));

  // Glue simple coloured shapes into one mesh.
  function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(1, 1, 1)));
    g.computeVertexNormals();
    return { g, c: new T.Color(color) };
  }
  function build(parts, mat = solid) {
    const pos = [], nor = [], uv = [], col = [];
    for (const { g, c } of parts) {
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return new T.Mesh(g, mat);
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const cyl = (a, b, h, n = 6) => new T.CylinderGeometry(a, b, h, n);
  const cone = (r, h, n = 6) => new T.ConeGeometry(r, h, n);

  // ---------- scene and lights ----------
  const scene = new T.Scene();
  const fogDay = new T.Color('#8fa3a8');
  const fogNight = new T.Color('#101b26'), fogDawn = new T.Color('#6f7d86');
  scene.fog = new T.FogExp2(fogNight.getHex(), 0.042);
  scene.background = scene.fog.color;
  const sky = new T.HemisphereLight('#7f9cc4', '#26302a', 0.62);
  const moon = new T.DirectionalLight('#9dbbe8', 0.42); moon.position.set(-20, 30, 12);
  scene.add(sky, moon);
  const disc = c => { const m = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ color: c, fog: false, depthWrite: false })); m.renderOrder = -1; scene.add(m); return m; };
  const sunDisc = disc('#fff3cf'), moonDisc = disc('#c9d6e4');

  // ---------- fixed cameras ----------
  const zones = [];
  for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) {
    const x = (c - 2) * CELL, z = (r - 2) * CELL, mid = x === 0 && z === 0;
    const a = mid ? 0.5 : Math.atan2(-x, -z) + range(-0.55, 0.55), d = mid ? 13 : range(10.5, 12.5);
    zones.push({ x, z, a, cam: V(x + Math.sin(a) * d, mid ? 6.5 : range(4.6, 7.6), z + Math.cos(a) * d) });
  }
  const zoneAt = (c, r) => zones[r * CELLS + c];

  // ---------- ground ----------
  const ground = new T.Mesh(new T.PlaneGeometry(GROUND, GROUND, GROUND, GROUND),
    ps1(new T.MeshPhongMaterial({ shininess: 0, map: tex(64, (g, n) => {
      const cs = ['#3b4634', '#434a36', '#353f31', '#4b4a37', '#3e3b2d', '#46523a'];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = cs[rnd() * cs.length | 0]; g.fillRect(x, y, 1, 1); }
      for (let i = 0; i < 45; i++) { g.fillStyle = rnd() < .5 ? '#5f5136' : '#252d25'; g.fillRect(rnd() * n, rnd() * n, 3, 1); }
    }, 50) })));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // Digging. The ground is made of 1 m squares. A changed square remembers how deep it was dug (b, 0 or less)
  // and which blocks were put on top (s). Everything not in this list is normal grass at height 0.
  const tufts = [];
  const terrain = {
    cells: new Map(), MAX_DEPTH: 8, MAX_BUILD: 4,
    get: (x, z) => terrain.cells.get(x + ',' + z),
    height(x, z) { const c = terrain.cells.get(Math.floor(x) + ',' + Math.floor(z)); return c ? c.b + c.s.length : 0; },
    layer(c, y) { return y < (c ? c.b : 0) ? (y === -1 ? 'dirt' : 'stone') : c.s[y - c.b]; },
    top(x, z) { const c = terrain.get(x, z), h = c ? c.b + c.s.length : 0; return h <= -terrain.MAX_DEPTH ? null : terrain.layer(c, h - 1); },
    dig(x, z) { const c = terrain.get(x, z) || { b: 0, s: [] }, kind = terrain.top(x, z); if (c.s.length) c.s.pop(); else c.b--; terrain.set(x, z, c); return kind; },
    add(x, z, kind) { const c = terrain.get(x, z) || { b: 0, s: [] }; c.s.push(kind); terrain.set(x, z, c); },
    set(x, z, c) { if (c && (c.b || c.s.length)) terrain.cells.set(x + ',' + z, c); else terrain.cells.delete(x + ',' + z); terrain.dirty = true; },
    clear() { terrain.cells.clear(); terrain.dirty = true; },
  };
  const grassIndex = ground.geometry.index.array.slice();
  const dug = new T.Mesh(new T.BufferGeometry(), solid); dug.frustumCulled = false; scene.add(dug);
  let tuftMesh, tuftPos;
  function rebuildGround() {                           // only runs after something was dug or placed
    if (!terrain.dirty) return; terrain.dirty = false;
    const ix = ground.geometry.index, pos = [], nor = [], uv = [], col = [], c = new T.Color(); ix.array.set(grassIndex);
    const face = (p, n, kind, y, x, z) => {
      const v = Math.abs(Math.sin(x * 12.9 + z * 78.2 + y * 37.7) * 43758.5) % 1;
      c.set({ dirt: '#8a6746', stone: '#9a9fa2', wood: n[1] ? '#c49a66' : '#6f5138', plank: '#c4935a' }[kind] || '#5a4a36').multiplyScalar((.82 + v * .25) * Math.max(.5, 1 + Math.min(0, y) * .05));
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); nor.push(...n); uv.push([0, 1, 1, 0][k] * .5, [0, 0, 1, 1][k] * .5); col.push(c.r, c.g, c.b); }
    };
    for (const [key, cell] of terrain.cells) {
      const [x, z] = key.split(',').map(Number), h = cell.b + cell.s.length, at = 6 * ((z + GROUND / 2) * GROUND + x + GROUND / 2); ix.array.fill(ix.array[at], at, at + 6);
      face([[x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [x, h, z]], [0, 1, 0], terrain.top(x, z) || 'floor', h, x, z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const other = terrain.get(x + dx, z + dz), oh = other ? other.b + other.s.length : 0;
        // walls I can see from my square (the neighbour is higher), and my own sides next to plain grass
        const wall = (lo, hi, owner, sx, sz, nx, nz) => { for (let y = lo; y < hi; y++) {
          const ax = dx ? x + (dx > 0 ? 1 : 0) : x, az = dz ? z + (dz > 0 ? 1 : 0) : z, bx = dx ? ax : x + 1, bz = dz ? az : z + 1;
          face([[ax, y, az], [bx, y, bz], [bx, y + 1, bz], [ax, y + 1, az]], [nx, 0, nz], terrain.layer(owner, y), y, x + dx * .3, z + dz * .3);
        } };
        if (oh > h) wall(h, oh, other, 0, 0, -dx, -dz); else if (!other && h > 0) wall(0, h, cell, 0, 0, dx, dz);
      }
    }
    ix.needsUpdate = true;
    const g = new T.BufferGeometry(); for (const [n, a, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new T.Float32BufferAttribute(a, k));
    dug.geometry.dispose(); dug.geometry = g; dug.visible = pos.length > 0;
    const p = tuftMesh.geometry.attributes.position, per = p.array.length / tufts.length; p.array.set(tuftPos);
    tufts.forEach((t, i) => { if (terrain.cells.has(Math.floor(t.x) + ',' + Math.floor(t.z))) p.array.fill(0, i * per, i * per + per); }); p.needsUpdate = true;
  }
  const redX = build([part(box(1.7, .08, .3), '#d8301f', 0, .05, 0, 0, Math.PI / 4), part(box(1.7, .08, .3), '#d8301f', 0, .05, 0, 0, -Math.PI / 4)]); scene.add(redX);
  const marker = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.02, .04, 1.02)), new T.LineBasicMaterial({ color: '#ffffff', fog: false })); marker.visible = false; scene.add(marker);

  // ---------- landmarks ----------
  const solids = [];                                   // things you bump into: {x, z, r}
  const block = (x, z, r) => solids.push({ x, z, r });
  const keepClear = [{ x: 0, z: 0, r: 7 }];
  const landmarks = [];
  function landmark(c, r, name, size, parts, bumps, push = 3.2) {
    const q = zoneAt(c, r); return landmarkAt(q.x - Math.sin(q.a) * push, q.z - Math.cos(q.a) * push, q.a, name, size, parts, bumps);
  }
  function landmarkAt(x, z, a, name, size, parts, bumps) {
    const m = build(parts); m.position.set(x, 0, z); m.rotation.y = a; scene.add(m);
    const at = (lx, lz) => ({ x: x + lx * Math.cos(a) + lz * Math.sin(a), z: z - lx * Math.sin(a) + lz * Math.cos(a) });
    bumps.forEach(([lx, lz, br]) => { const p = at(lx, lz); block(p.x, p.z, br); });
    keepClear.push({ x, z, r: size }); if (name) landmarks.push({ x, z, name });
    return { at, mesh: m };
  }

  const gable = () => { const s = new T.Shape(); s.moveTo(-1.8, 0); s.lineTo(1.8, 0); s.lineTo(0, 1.5); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: 5.2, bevelEnabled: false }); g.translate(0, 0, -2.6); return g; };   // closes the ends of the roof
  const logs = [];
  for (let i = 0; i < 9; i++) logs.push(part(box(5.4, .34, .3), i % 2 ? '#6b4b33' : '#5b3f2c', 0, .17 + i * .32, 1.9));
  // Places to search. ox moves the spot into the cabin interior.
  const spots = [];
  const lootable = (lm, name, reach, always, lx = 0, lz = 0) => spots.push({ ...lm.at(lx, lz), name, reach, always, inside: false });
  const wheels = [[-1, 1.4], [1, 1.4], [-1, -1.4], [1, -1.4]].map(([x, z]) => part(cyl(.42, .42, .3, 8), '#17191a', x, .42, z, 0, 0, Math.PI / 2));
  const cabin = landmark(1, 1, 'Cabin', 5.5, [
    ...logs,
    part(box(5.2, 2.9, 3.6), '#523a2a', 0, 1.45, 0),
    part(box(6.2, .18, 3), '#39424a', 0, 3.6, 1.08, .695), part(box(6.2, .18, 3), '#2d353c', 0, 3.6, -1.08, -.695), part(box(6.3, .2, .34), '#262d33', 0, 4.52, 0),
    part(gable(), '#523a2a', 0, 2.88, 0, 0, Math.PI / 2),
    part(box(.6, 2, .6), '#5b5b5b', 1.7, 4.4, -.7),
    part(box(1.25, 2.2, .14), '#2f2019', 0, 1.1, 2.1), part(box(.1, .1, .1), '#d8b46a', .42, 1.05, 2.2),
    part(box(2.2, .16, 1.2), '#4a3727', 0, .08, 2.7),
  ], [[-1.7, .6, 1.4], [0, .6, 1.4], [1.7, .6, 1.4], [-1.7, -.8, 1.4], [0, -.8, 1.4], [1.7, -.8, 1.4]], 2.6);
  solids.forEach(s => { s.tall = true; });               // so far only the cabin walls: these stop the camera
  const glow = new T.Group();
  [-1.7, 1.7].forEach(x => { const w = new T.Mesh(box(.85, .8, .12), ps1(new T.MeshBasicMaterial({ color: '#ffb45e' }))); w.position.set(x, 1.6, 2.08); glow.add(w); });
  cabin.mesh.add(glow);
  const door = cabin.at(0, 3);

  const graves = [], gb = [];
  for (let i = 0; i < 9; i++) {
    const x = (i % 3 - 1) * 2.1, z = ((i / 3 | 0) - 1) * 1.9;
    graves.push(part(box(.75, 1, .2), '#7b817f', x, .45, z, range(-.12, .12), 0, range(-.2, .2)), part(box(.9, .12, 1.4), '#3b3125', x, .05, z + .8));
    gb.push([x, z, .45]);
  }
  lootable(landmark(4, 1, 'Graves', 4.5, graves, gb, 1.5), 'the old graves', 2.2);
  const truck = landmark(3, 4, 'Truck', 4, [
    part(box(2, .8, 4.4), '#7a3b30', 0, .85, 0), part(box(1.8, .85, 1.7), '#6b342b', 0, 1.6, -.3), part(box(1.6, .55, 1.74), '#1a2226', 0, 1.65, -.3),
    ...wheels,
    part(box(.35, .2, .08), '#c9c3a0', -.65, .95, 2.22), part(box(.35, .2, .08), '#c9c3a0', .65, .95, 2.22),
  ], [[0, 1.3, 1.25], [0, 0, 1.25], [0, -1.3, 1.25]]);
  lootable(truck, 'the truck', 3, 'food');
  const car = landmark(3, 0, 'Car', 4, [
    part(box(1.9, .6, 4.2), '#4b6475', 0, .75, 0), part(box(1.7, .65, 2.1), '#40586a', 0, 1.35, -.2), part(box(1.74, .42, 1.8), '#141b20', 0, 1.38, -.2), part(box(1.5, .42, 2.14), '#141b20', 0, 1.38, -.2),
    part(box(1.7, .06, 1.1), '#4b6475', 0, 1.35, 1.6, -.9), part(box(1.92, .1, 4.24), '#6e4a35', 0, .5, 0),
    ...[[-1, 1.4], [1, 1.4], [-1, -1.4], [1, -1.4]].map(([x, z]) => part(cyl(.38, .38, .28, 8), '#17191a', x, .38, z, 0, 0, Math.PI / 2)),
  ], [[0, 1.3, 1.2], [0, 0, 1.2], [0, -1.3, 1.2]]);
  lootable(car, 'the car', 3, 'food');
  const tent = landmark(0, 3, 'Tent', 3.6, [
    part(box(2.3, .06, 3), '#8a5a34', -.72, .88, 0, 0, 0, .95), part(box(2.3, .06, 3), '#9c6a3c', .72, .88, 0, 0, 0, -.95), part(box(2.4, .05, 2.9), '#2e2a26', 0, .04, 0),
    part(box(.7, .22, 1.8), '#3f5a7a', .3, .15, .3), part(box(.5, .6, .35), '#5d6b3c', -1.7, .3, 1.7, 0, .4),
  ], [[-.6, .8, .9], [.6, .8, .9], [-.6, -.8, .9], [.6, -.8, .9]]);
  lootable(tent, 'the tent', 2.7, 'food');
  const crates = landmark(0, 1, 'Crates', 2.8, [
    part(box(1.1, 1.1, 1.1), '#7d5d3b', -.7, .55, 0, 0, .15), part(box(1, 1, 1), '#6d5033', .65, .5, .15, 0, -.25), part(box(.85, .85, .85), '#8a6843', -.1, 1.45, 0, 0, .5), part(cyl(.42, .42, 1, 9), '#56463a', 1.6, .5, -.5),
  ], [[-.7, 0, .75], [.65, .15, .7], [1.6, -.5, .45]]);
  lootable(crates, 'the crates', 2.3);
  const well = landmark(1, 4, 'Well', 2.6, [
    part(cyl(1, 1.1, .95, 9), '#6d7270', 0, .47, 0), part(cyl(.78, .78, .06, 9), '#050708', 0, .96, 0),
    part(box(.13, 2.3, .13), '#57402c', -.95, 1.3, 0), part(box(.13, 2.3, .13), '#57402c', .95, 1.3, 0), part(cone(1.6, .9, 4), '#3a3029', 0, 2.8, 0, 0, Math.PI / 4),
  ], [[0, 0, 1.2]]);
  lootable(well, 'the well bucket', 2.3);
  const stones = [part(box(1, .5, .6), '#6d4c2c', 0, .25, 0), part(box(1.04, .16, .64), '#8a6a3a', 0, .56, 0)], sb = [[0, 0, .5]];
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, x = Math.sin(a) * 3, z = Math.cos(a) * 3; stones.push(part(box(.8, range(1.6, 2.8), .5), '#6a7276', x, 1, z, range(-.1, .1), a, range(-.12, .12))); sb.push([x, z, .55]); }
  lootable(landmark(4, 3, 'Stones', 4.6, stones, sb, 1.5), 'the chest', 1.8);
  spots.push({ ...ROOM.table, name: 'the table', reach: 1.9, always: 'food', inside: true });

  // ---------- trees ----------
  const segDist = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(px - ax - dx * t, pz - az - dz * t);
  };
  const kinds = [];
  for (let k = 0; k < 4; k++) {                        // pines
    const h = 8 + k, p = [part(cyl(.16, .34, h, 5), '#4a3a2d', 0, h / 2, 0)];
    for (let i = 0; i < 4; i++) p.push(part(cone(2.1 - i * .42, 2.5, 6), ['#2c4636', '#30503b', '#2a4034', '#365641'][(i + k) % 4], range(-.1, .1), 4.9 + i * (h - 4.2) / 4, range(-.1, .1), 0, i + k));
    kinds.push(build(p).geometry);
  }
  for (let k = 0; k < 3; k++) {                        // dead trees
    const p = [part(cyl(.1, .36, 6, 5), '#5a5148', 0, 3, 0)];
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + k, y = 2.4 + i * .5, l = 1.9 - i * .15; p.push(part(cyl(.02, .09, l, 4), '#5a5148', Math.sin(a) * l * .38, y + l * .3, Math.cos(a) * l * .38, Math.cos(a) * .9, 0, -Math.sin(a) * .9)); }
    kinds.push(build(p).geometry);
  }
  const trees = [];
  function tree(x, z, solidTree) {
    const m = new T.Mesh(kinds[rnd() * kinds.length | 0], solid), s = range(.85, 1.25);
    m.position.set(x, 0, z); m.rotation.y = rnd() * 6; m.scale.setScalar(s); scene.add(m); trees.push(m);
    m.yaw = m.quaternion.clone(); m.cut = m.gone = false; m.hits = 0;
    if (solidTree) { block(x, z, .45 * s); m.block = solids[solids.length - 1]; m.block.tall = true; }
  }
  for (let i = 0; i < 1800 && trees.length < 210; i++) {
    const x = range(-INNER, INNER), z = range(-INNER, INNER);
    if (keepClear.some(k => Math.hypot(x - k.x, z - k.z) < k.r + 1) || zones.some(q => segDist(x, z, q.cam.x, q.cam.z, q.x, q.z) < 2.9)) continue;
    if (Math.hypot(x - door.x, z - door.z) < 4 || trees.some(t => Math.hypot(t.position.x - x, t.position.z - z) < 2.6)) continue;
    tree(x, z, true);
  }
  // Saved games remember trees and search spots by their number, so anything new has to come after the old ones.
  for (let i = 0; i < 300; i++) {                      // the dark wall of trees at the edge
    const t = i / 300 * 4, s = t | 0, u = (t - s) * 2 - 1, e = HALF + range(1, 6), w = u * (HALF + 5);
    tree(...[[w, -e], [e, w], [-w, e], [-e, -w]][s], false);
  }

  // ---------- the outer forest: a tower, a bus and a pond ----------
  lootable(landmarkAt(-54, -48, .7, 'Tower', 4, [
    ...[[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].map(([x, z]) => part(box(.24, 6, .24), '#5a4230', x, 3, z)), part(box(3.4, .2, 3.4), '#6b4e36', 0, 5, 0), part(box(3.4, .9, .12), '#6b4e36', 0, 5.6, 1.65), part(box(3.4, .9, .12), '#6b4e36', 0, 5.6, -1.65), part(box(.12, .9, 3.4), '#6b4e36', 1.65, 5.6, 0), part(box(.12, .9, 3.4), '#6b4e36', -1.65, 5.6, 0),
    part(cone(2.8, 1.3, 4), '#2d353c', 0, 7.4, 0, 0, Math.PI / 4), part(box(.12, 3.7, .12), '#4a3626', -1.3, 2.4, 0, .75), part(box(1, .7, .7), '#7d5d3b', 0, .35, 0),
  ], [[-1.3, -1.3, .3], [1.3, -1.3, .3], [-1.3, 1.3, .3], [1.3, 1.3, .3], [0, 0, .6]]), 'the box under the tower', 2.4);
  lootable(landmarkAt(-18, 57, 1.9, 'Bus', 5.5, [
    part(box(2.3, 2, 7.4), '#a8812f', 0, 1.5, 0), part(box(2.34, .75, 6.6), '#161d21', 0, 1.95, -.1), part(box(2, .8, 7.44), '#161d21', 0, 1.95, 0), part(box(2.34, .14, 7.44), '#4b3a1a', 0, 1.2, 0), part(box(2.1, .2, 7), '#8c6c28', 0, 2.55, 0),
    ...[[-1.05, 2.3], [1.05, 2.3], [-1.05, -2.3], [1.05, -2.3]].map(([x, z]) => part(cyl(.5, .5, .3, 8), '#17191a', x, .5, z, 0, 0, Math.PI / 2)),
  ], [[0, 2.6, 1.4], [0, 1, 1.4], [0, -1, 1.4], [0, -2.6, 1.4]]), 'the bus', 3.1, 'food');
  const pond = landmarkAt(46, 50, .4, 'Pond', 8, [
    part(cyl(5.2, 5.2, .06, 14), '#2f5c78', 0, .03, 0), ...Array.from({ length: 16 }, (_, i) => part(box(.8, .4, .6), '#6a7276', Math.sin(i * .3927) * 5.3, .1, Math.cos(i * .3927) * 5.3, 0, i)),
    part(box(1.2, .35, 2.8), '#6d4c2c', 6.9, .25, 0, 0, .3), part(box(.95, .1, 2.4), '#3a281a', 6.9, .42, 0, 0, .3), part(box(1.2, .1, .3), '#8a6a3a', 6.9, .5, 0, 0, .3),
  ], [[0, 0, 5.1], [6.9, .6, .6], [6.9, -.6, .6]]);
  lootable(pond, 'the rowboat', 2.3, false, 6.9, 0);

  // ---------- the village ----------
  const village = { x: 54, z: 0, r: 13 }, houses = [], lamps = new T.Group(); scene.add(lamps);
  keepClear.push({ x: village.x, z: village.z, r: 17 }); landmarks.push({ x: village.x, z: village.z, name: 'Village' });
  const square = [part(new T.CircleGeometry(7.4, 18), '#6e5a42', 0, .03, 0, -Math.PI / 2)];
  for (let i = 0; i < 6; i++) { const a = i * 1.0472 + .5; square.push(part(new T.PlaneGeometry(1.8, 3), '#6e5a42', Math.sin(a) * 8, .035, Math.cos(a) * 8, -Math.PI / 2, 0, a)); }
  const plaza = build(square); plaza.position.set(village.x, 0, village.z); scene.add(plaza);
  const villageWell = well.mesh.clone(); villageWell.position.set(village.x, 0, village.z); villageWell.rotation.set(0, .3, 0); scene.add(villageWell); block(village.x, village.z, 1.2);
  const lampPane = ps1(new T.MeshBasicMaterial({ color: '#ffb45e' }));
  for (let i = 0; i < 6; i++) {
    const t = i * 1.0472 + .5, a = t + Math.PI, wood = ['#5d4534', '#6a4a34', '#54483c'][i % 3], roof = ['#5a2f28', '#39424a', '#4a4030'][i % 3];
    const from = solids.length, h = landmarkAt(village.x + Math.sin(t) * 12, village.z + Math.cos(t) * 12, a, '', 4, [
      part(box(5, 2.8, 3.8), wood, 0, 1.4, 0), ...[-2.5, 2.5].flatMap(x => [1.9, -1.9].map(z => part(box(.28, 2.9, .28), '#3a2a1f', x, 1.45, z))), part(box(5.1, .22, 3.9), '#3a2a1f', 0, 2.7, 0),
      part(box(6, .18, 3), roof, 0, 3.6, 1.08, .695), part(box(6, .18, 3), roof, 0, 3.6, -1.08, -.695), part(box(6.1, .2, .34), '#262d33', 0, 4.52, 0), part(gable(), wood, 0, 2.88, 0, 0, Math.PI / 2),
      part(box(.6, 1.8, .6), '#5b5b5b', -1.6, 4.4, -.7), part(box(1.15, 2.1, .14), '#2f2019', 0, 1.05, 1.93), part(box(.1, .1, .1), '#d8b46a', .4, 1.05, 2.02), part(box(1.6, .12, .9), '#6d7270', 0, .06, 2.4),
    ], [[-1.6, .5, 1.45], [0, .5, 1.45], [1.6, .5, 1.45], [-1.6, -.7, 1.45], [0, -.7, 1.45], [1.6, -.7, 1.45]]);
    solids.slice(from).forEach(s => { s.tall = true; });
    for (const x of [-1.6, 1.6]) { const p = h.at(x, 1.93), m = new T.Mesh(box(.8, .75, .12), lampPane); m.position.set(p.x, 1.6, p.z); m.rotation.y = a; lamps.add(m); const f = new T.Mesh(box(.84, .79, .1), solid); f.geometry.setAttribute('color', new T.Float32BufferAttribute(new Array(72).fill(.12), 3)); f.position.copy(m.position); f.rotation.y = a; scene.add(f); }
    houses.push({ ...h.at(0, 3.1), a });
  }

  // ---------- trees of the outer forest ----------
  for (let i = 0, n = 0; i < 6000 && n < 440; i++) {
    const x = range(-HALF, HALF), z = range(-HALF, HALF); if (Math.max(Math.abs(x), Math.abs(z)) < INNER + 2.5) continue;
    if (keepClear.some(k => Math.hypot(x - k.x, z - k.z) < k.r + 1) || trees.some(t => Math.hypot(t.position.x - x, t.position.z - z) < 3.4)) continue;
    tree(x, z, true); n++;
  }
  const blades = [];
  for (let i = 0; i < 1100; i++) { const w = i < 420 ? INNER : HALF, x = range(-w, w), z = range(-w, w); if (Math.hypot(x - village.x, z - village.z) < 9 || Math.hypot(x - 46, z - 50) < 6) continue; tufts.push({ x, z }); blades.push(part(cone(range(.1, .3), range(.25, .7), 3), rnd() < .5 ? '#46573d' : '#54563c', x, .15, z, 0, rnd() * 6)); }
  tuftMesh = build(blades); tuftPos = tuftMesh.geometry.attributes.position.array.slice(); scene.add(tuftMesh);

  const stumpMesh = build([part(cyl(.34, .42, .5, 7), '#4a3a2d', 0, .25, 0), part(cyl(.32, .32, .03, 7), '#b08a5c', 0, .51, 0)]);
  const stumpAt = t => { const m = stumpMesh.clone(); m.position.set(t.position.x, 0, t.position.z); m.scale.setScalar(t.scale.x); scene.add(m); return m; };

  // ---------- axe ----------
  const axeParts = () => [part(box(.07, .95, .07), '#9a7040', 0, 0, 0), part(box(.07, .24, .36), '#93674a', 0, .4, .14), part(box(.03, .3, .08), '#c28d66', 0, .4, .34)];
  const AXE = { x: 3.4, z: -.8 };
  const chopBlock = build([part(cyl(.42, .48, .55, 8), '#5e432e', 0, .27, 0), part(cyl(.4, .4, .03, 8), '#b08a5c', 0, .56, 0)]); chopBlock.position.set(AXE.x, 0, AXE.z); scene.add(chopBlock); block(AXE.x, AXE.z, .45);
  const stuckAxe = build(axeParts()); stuckAxe.position.set(AXE.x, .93, AXE.z); stuckAxe.rotation.set(2.6, .6, 0); scene.add(stuckAxe);

  // ---------- campfire ----------
  const pit = [];
  for (let i = 0; i < 10; i++) { const a = i * .628; pit.push(part(box(.42, .34, .36), '#747574', Math.sin(a) * .95, .14, Math.cos(a) * .95, 0, a)); }
  for (let i = 0; i < 5; i++) pit.push(part(cyl(.1, .12, 1.2, 5), '#4c3220', 0, .3, 0, 1.1, i * 1.25));
  pit.push(part(cyl(.32, .32, 2.6, 7), '#5e432e', -2.7, .32, -1.2, Math.PI / 2, .3), part(cyl(.32, .32, 2.2, 7), '#5e432e', 1.6, .32, -2.7, Math.PI / 2, 1.9));
  scene.add(build(pit)); block(0, 0, 1.15); block(-2.7, -1.2, .8); block(1.6, -2.7, .8); solids.slice(-2).forEach(s => { s.h = .6; });
  const flameCanvas = document.createElement('canvas'); flameCanvas.width = 16; flameCanvas.height = 24;
  const flameTex = new T.CanvasTexture(flameCanvas); flameTex.magFilter = flameTex.minFilter = T.NearestFilter; flameTex.generateMipmaps = false;
  const flameMat = new T.MeshBasicMaterial({ map: flameTex, transparent: true, alphaTest: .3, side: T.DoubleSide, fog: false });
  const flame = new T.Group();
  for (let i = 0; i < 3; i++) { const f = new T.Mesh(new T.PlaneGeometry(1.3, 2), flameMat); f.position.y = 1; f.rotation.y = i * 1.05; flame.add(f); }
  flame.position.y = .2; scene.add(flame);
  function drawFlame() {
    const g = flameCanvas.getContext('2d'); g.clearRect(0, 0, 16, 24);
    [['#c8371e', 7, 22], ['#ff8b3d', 5, 17], ['#ffd97a', 3, 10]].forEach(([c, w, h]) => {
      g.fillStyle = c;
      for (let y = 0; y < h; y++) { const k = 1 - y / h, ww = w * Math.pow(k, .7) * (.75 + Math.random() * .4), o = Math.sin(y * .5 + performance.now() / 90) * (1 - k) * 2; g.fillRect(Math.round(8 - ww + o), 23 - y, Math.round(ww * 2), 1); }
    });
    flameTex.needsUpdate = true;
  }
  const fireLight = new T.PointLight('#ff9448', 2, 19, 1.3); fireLight.position.set(0, 1.9, 0); scene.add(fireLight);

  // ---------- cabin interior ----------
  const room = new T.Group(); room.position.x = ROOM_X; scene.add(room);
  const wallTex = tex(32, (g, n) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = (x % 8 === 0 ? 70 : range(150, 215)) | 0; g.fillStyle = `rgb(${v},${v * .74 | 0},${v * .5 | 0})`; g.fillRect(x, y, 1, 1); } }, 2);
  const wallMat = ps1(new T.MeshLambertMaterial({ map: wallTex }));
  const wall = (w, h, x, y, z, rx, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, h, 12, 8), wallMat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); room.add(m); };
  const RX = ROOM.x, RZ = ROOM.z, RH = ROOM.h, bedAt = ROOM.bed, tableAt = ROOM.table;
  wall(RX * 2, RZ * 2, 0, 0, 0, -Math.PI / 2, 0); wall(RX * 2, RZ * 2, 0, RH, 0, Math.PI / 2, 0);                         // floor, ceiling
  wall(RX * 2, RH, 0, RH / 2, -RZ, 0, 0); wall(RX * 2, RH, 0, RH / 2, RZ, 0, Math.PI);                                     // back, front
  wall(RZ * 2, RH, -RX, RH / 2, 0, 0, Math.PI / 2); wall(RZ * 2, RH, RX, RH / 2, 0, 0, -Math.PI / 2);                      // left, right
  room.add(build([
    ...[-3, 0, 3].map(x => part(box(.26, .26, RZ * 2), '#4a3424', x, RH - .13, 0)),
    part(box(1.5, .5, 2.6), '#5a4030', bedAt.x, .25, bedAt.z), part(box(1.4, .2, 2.4), '#6f7f8c', bedAt.x, .58, bedAt.z + .1), part(box(1.1, .22, .5), '#d6d0bd', bedAt.x, .75, bedAt.z - .9),
    part(box(1.6, .12, 1), '#6d4c33', tableAt.x, .95, tableAt.z), ...[[-.7, -.4], [.7, -.4], [-.7, .4], [.7, .4]].map(([x, z]) => part(box(.12, .95, .12), '#5a3d28', tableAt.x + x, .47, tableAt.z + z)),
    part(cyl(.07, .08, .3, 6), '#e8dfc4', tableAt.x, 1.15, tableAt.z), part(box(.1, 2.3, 1.3), '#3a271c', RX - .04, 1.15, ROOM.door.z), part(box(.12, .1, .1), '#d8b46a', RX - .12, 1.05, ROOM.door.z - .45),
    part(box(1.3, 1.1, .08), '#5a4030', 0, 1.75, .04 - RZ), part(box(2.3, .02, 1.8), '#7a3b30', 0, .02, .6),
  ]));
  for (const [x, z, br, h] of [[bedAt.x, bedAt.z - .7, .85, .7], [bedAt.x, bedAt.z + .6, .85, .7], [bedAt.x - .6, bedAt.z, .85, .7], [tableAt.x - .4, tableAt.z, .6, 1], [tableAt.x + .4, tableAt.z, .6, 1]]) solids.push({ x, z, r: br, h, inside: true });
  const pane = new T.Mesh(new T.PlaneGeometry(1.1, .9), new T.MeshBasicMaterial({ color: '#1d3247', fog: false })); pane.position.set(0, 1.75, .1 - RZ); room.add(pane);
  const candleLight = new T.PointLight('#ffb866', 1, 13, 1); candleLight.position.set(ROOM_X + tableAt.x - 1, 2.3, tableAt.z + 1.5); scene.add(candleLight);
  const candleFlame = new T.Mesh(cone(.06, .2, 4), new T.MeshBasicMaterial({ color: '#ffe0a0', fog: false })); candleFlame.position.set(tableAt.x, 1.4, tableAt.z); room.add(candleFlame);

  // ---------- player ----------
  const player = new T.Group(); player.rotation.order = 'YXZ';
  const skin = '#d9a88a', coat = '#d9a62e', jean = '#3d4d68';
  player.add(build([
    part(box(.52, .66, .32), coat, 0, 1.08, 0), part(box(.6, .2, .4), coat, 0, .78, 0), part(box(.32, .32, .32), skin, 0, 1.6, 0),
    part(box(.38, .2, .38), '#8c3329', 0, 1.8, 0), part(box(.06, .06, .03), '#221816', -.08, 1.62, .165), part(box(.06, .06, .03), '#221816', .08, 1.62, .165),
    part(box(.42, .5, .2), '#4c5b3c', 0, 1.1, -.26),
  ]));
  const limb = (w, h, c, tip, x, y) => { const g = new T.Group(); g.position.set(x, y, 0); g.add(build([part(box(w, h, w), c, 0, -h / 2, 0), part(box(w * 1.05, .13, w * 1.3), tip, 0, -h, .03)])); player.add(g); return g; };
  const legL = limb(.2, .66, jean, '#33241b', -.13, .74), legR = limb(.2, .66, jean, '#33241b', .13, .74);
  const armL = limb(.16, .52, coat, skin, -.35, 1.36), armR = limb(.16, .52, coat, skin, .35, 1.36);
  const torch = build([part(cyl(.06, .05, .32, 6), '#22282b', 0, -.6, .16, Math.PI / 2)]); armR.add(torch);
  const heldAxe = build(axeParts()); heldAxe.position.set(0, -.55, .3); heldAxe.rotation.x = Math.PI / 2; armR.add(heldAxe);
  scene.add(player);
  const shadow = new T.Mesh(new T.CircleGeometry(.45, 8), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: .45 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = .03; player.add(shadow);
  const beam = new T.SpotLight('#fff0c4', 2.6, 15, .5, .5, .8), beamCone = new T.Mesh(cone(1.9, 5.5, 10), new T.MeshBasicMaterial({ color: '#fff0c4', transparent: true, opacity: .1, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  scene.add(beam, beam.target); beamCone.rotation.x = -Math.PI / 2; beamCone.position.set(.35, 1.1, 3.2); player.add(beamCone);
  const aura = new T.PointLight('#a8bfe0', .45, 6, 1); scene.add(aura);

  // ---------- ghost ----------
  function paintFace(g, n, rage) {                     // used for her face and for the jumpscare
    const u = n / 32, px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x * u), Math.round(y * u), Math.ceil(w * u), Math.ceil(h * u)); };
    px(0, 0, 32, 32, '#050607');
    for (let y = 3; y < 31; y += 1 / u) {
      const w = 10.5 * Math.sqrt(Math.max(0, 1 - ((y - 15) / 16) ** 2));
      for (let x = -w; x < w; x += 1 / u) { const v = (205 - Math.abs(x) * 10 - Math.abs(y - 13) * 3 + Math.random() * 24) | 0; px(16 + x, y, 1 / u, 1 / u, `rgb(${v},${v + 5},${v})`); }
    }
    const hole = (cx, cy, rx, ry) => { for (let y = -ry; y < ry; y += 1 / u) { const w = rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)) + Math.random() * .7; px(cx - w, cy + y, w * 2, 1 / u, '#070405'); } };
    hole(11.3, 13, 3, rage ? 4 : 2.8); hole(20.7, 13, 3, rage ? 4 : 2.8); hole(16, rage ? 24 : 23, rage ? 3.6 : 1.8, rage ? 6 : 2.2);
    if (rage) { px(11, 13, .8, .8, '#f4f4e8'); px(20.6, 13, .8, .8, '#f4f4e8'); for (let i = 0; i < 5; i++) { px(13.4 + i * 1.1, 18.6 + Math.random(), .6, 1.6, '#b9b79c'); } }
    [11, 20.5].forEach(x => { for (let i = 0; i < 3; i++) px(x + i * .7 - .5, 16, .35, 4 + Math.random() * 9, '#23191a'); });
    for (let i = 0; i < 26; i++) { const l = i < 13; let x = l ? Math.random() * 7 : 25 + Math.random() * 7; for (let y = 0; y < 32; y += .5) { x += (Math.random() - .5) * .5; px(x, y, .8, .6, i % 3 ? '#08090a' : '#16191a'); } }
  }
  const ghostMat = ps1(new T.MeshBasicMaterial({ map: grit, vertexColors: true, transparent: true, side: T.DoubleSide }));
  const faceMat = new T.MeshBasicMaterial({ map: tex(32, (g, n) => paintFace(g, n, false)), transparent: true });
  const ghost = new T.Group(), rags = [];
  for (let i = 0; i < 9; i++) { const a = i * .698; rags.push(part(cone(.16, range(.5, 1), 3), '#aab8bd', Math.sin(a) * .42, .35, Math.cos(a) * .42, Math.PI)); }
  ghost.add(build([
    part(cyl(.2, .55, 1.4, 8), '#c4d0d2', 0, 1.2, 0), ...rags, part(box(.5, 1, .3), '#0a0c0d', 0, 1.8, -.12), part(box(.42, .5, .3), '#0a0c0d', 0, 2.1, 0),
    part(box(.1, .1, 1), '#c4d0d2', -.3, 1.65, .5, .1), part(box(.1, .1, 1), '#c4d0d2', .3, 1.65, .5, -.1),
    ...[-.36, -.3, -.24, .24, .3, .36].map(x => part(box(.03, .03, .3), '#dfe6e4', x, 1.64, 1.1, .3)),
  ], ghostMat));
  const face = new T.Mesh(new T.PlaneGeometry(.44, .52), faceMat); face.position.set(0, 2.1, .17); ghost.add(face); ghost.visible = false; scene.add(ghost);
  const ghostLight = new T.PointLight('#8fc3d8', 0, 7, 1); scene.add(ghostLight);
  const peek = new T.Mesh(new T.PlaneGeometry(.8, .9), faceMat.clone()); peek.position.set(0, 1.72, .12 - RZ); peek.visible = false; room.add(peek);

  // ---------- pickups ----------
  const woodMesh = build([part(cyl(.11, .11, .9, 6), '#9a6c42', -.13, .13, 0, Math.PI / 2), part(cyl(.11, .11, .9, 6), '#85592f', .13, .13, 0, Math.PI / 2), part(cyl(.11, .11, .9, 6), '#a87a4c', 0, .33, 0, Math.PI / 2)]);
  const batMesh = build([part(cyl(.13, .13, .42, 7), '#c04a35', 0, .3, 0), part(cyl(.13, .13, .14, 7), '#d9c76a', 0, .56, 0), part(cyl(.05, .05, .08, 5), '#dddddd', 0, .66, 0)]);
  const foodMesh = build([part(cyl(.17, .17, .4, 9), '#b8432f', 0, .28, 0), part(cyl(.175, .175, .14, 9), '#e8dfc4', 0, .28, 0), part(cyl(.16, .16, .03, 9), '#c3c9ca', 0, .5, 0)]);
  const woolMesh = build([part(box(.42, .42, .42), '#e4e2d8', 0, .3, 0, 0, .4)]);
  const meatMesh = build([part(box(.42, .16, .3), '#b5483f', 0, .2, 0), part(box(.44, .05, .32), '#e6cfc0', 0, .3, 0), part(box(.08, .08, .3), '#ece5d2', .26, .2, 0)]);
  const packMesh = build([part(box(.6, .7, .4), '#4c5b3c', 0, .35, 0), part(box(.44, .3, .14), '#5f7049', 0, .28, .26), part(box(.62, .12, .42), '#33402a', 0, .7, 0)]);
  const LOOKS = { wool: [woolMesh, '#ffffff'], raw: [meatMesh, '#ff9a8a'], pack: [packMesh, '#ffe27a'], wood: [woodMesh, '#ffc98a'], battery: [batMesh, '#a8f0ff'], food: [foodMesh, '#b6f08a'] };
  const glintTex = tex(9, g => { g.fillStyle = '#fff'; g.fillRect(4, 0, 1, 9); g.fillRect(0, 4, 9, 1); g.fillRect(3, 3, 3, 3); });
  const canDrop = id => id in LOOKS;
  function pickup(kind) {
    const m = new T.Group(); m.add(LOOKS[kind][0].clone());
    const s = new T.Sprite(new T.SpriteMaterial({ map: glintTex, color: LOOKS[kind][1], transparent: true, fog: false })); s.position.y = 1; m.add(s); m.glint = s;
    scene.add(m); return m;
  }

  redX.glint = new T.Sprite(new T.SpriteMaterial({ map: glintTex, color: '#ff5a48', transparent: true, fog: false })); redX.glint.position.y = 1.4; redX.add(redX.glint);
  for (const s of spots) {                             // a yellow sparkle on places not searched yet
    s.glint = new T.Sprite(new T.SpriteMaterial({ map: glintTex, color: '#ffe27a', transparent: true, fog: false }));
    s.glint.position.set(s.x, s.inside ? 1.5 : 2.1, s.z); (s.inside ? room : scene).add(s.glint);
  }

  // ---------- animals ----------
  const furMat = ps1(new T.MeshLambertMaterial({ map: grit, vertexColors: true })), furHurt = ps1(new T.MeshLambertMaterial({ map: grit, vertexColors: true, color: '#ff7a6a' }));
  const eyes = (x, y, z) => [part(box(.07, .08, .02), '#0d0d0d', -x, y, z), part(box(.07, .08, .02), '#0d0d0d', x, y, z)];
  // each animal: body shapes, then legs as [width, height, colour, positions]
  const SHAPES = {
    sheep: [[part(box(.78, .7, 1.2), '#e0ded3', 0, .85, 0), part(box(.42, .42, .42), '#4a413b', 0, 1.18, .74), part(box(.48, .24, .34), '#e0ded3', 0, 1.42, .68), part(box(.07, .08, .02), '#f2f0e6', -.12, 1.22, .955), part(box(.07, .08, .02), '#f2f0e6', .12, 1.22, .955)],
      [.17, .52, '#4a413b', [[-.24, .4], [.24, .4], [-.24, -.4], [.24, -.4]]]],
    cow: [[part(box(.95, .85, 1.7), '#4d3526', 0, 1.12, 0), part(box(.97, .5, .5), '#e6e0d4', 0, 1.2, -.25), part(box(.97, .35, .3), '#e6e0d4', 0, .95, .5), part(box(.55, .55, .5), '#4d3526', 0, 1.5, 1.02), part(box(.44, .24, .1), '#c9a594', 0, 1.36, 1.3), part(box(.08, .2, .08), '#e6e0d4', -.3, 1.84, 1), part(box(.08, .2, .08), '#e6e0d4', .3, 1.84, 1), part(box(.36, .16, .4), '#d9a79a', 0, .66, -.5), ...eyes(.17, 1.58, 1.28)],
      [.24, .72, '#4d3526', [[-.32, .6], [.32, .6], [-.32, -.6], [.32, -.6]]]],
    pig: [[part(box(.7, .6, 1.15), '#d99a92', 0, .66, 0), part(box(.52, .48, .42), '#dfa39b', 0, .82, .72), part(box(.24, .18, .08), '#c07c76', 0, .74, .96), part(box(.14, .16, .05), '#c07c76', -.2, 1.08, .74), part(box(.14, .16, .05), '#c07c76', .2, 1.08, .74), ...eyes(.16, .9, .94)],
      [.19, .36, '#c98a82', [[-.22, .38], [.22, .38], [-.22, -.38], [.22, -.38]]]],
    chicken: [[part(box(.36, .36, .5), '#ece8dc', 0, .46, 0), part(box(.22, .34, .2), '#ece8dc', 0, .76, .24), part(box(.12, .08, .14), '#e0a035', 0, .77, .4), part(box(.06, .1, .16), '#c23a2e', 0, .97, .24), part(box(.08, .1, .06), '#c23a2e', 0, .66, .37), part(box(.06, .24, .36), '#d6d1c2', -.2, .48, 0), part(box(.06, .24, .36), '#d6d1c2', .2, .48, 0), ...eyes(.07, .82, .345)],
      [.05, .28, '#e0a035', [[-.09, .02], [.09, .02]]]],
    deer: [[part(box(.55, .58, 1.3), '#8f653f', 0, 1.18, 0), part(box(.24, .7, .28), '#8f653f', 0, 1.6, .62, .3), part(box(.3, .32, .5), '#9a6f47', 0, 1.98, .84), part(box(.16, .12, .06), '#241811', 0, 1.92, 1.1), part(box(.2, .22, .12), '#efe6d3', 0, 1.3, -.68), ...[-1, 1].flatMap(s => [part(box(.05, .6, .05), '#d8c8a4', s * .16, 2.4, .72, 0, 0, -s * .3), part(box(.05, .3, .05), '#d8c8a4', s * .24, 2.5, .86, .9)]), ...eyes(.155, 2.04, 1)],
      [.13, .9, '#7d5735', [[-.18, .48], [.18, .48], [-.18, -.48], [.18, -.48]]]],
  };
  const bodies = {}; for (const k in SHAPES) { const [b, [lw, lh, lc]] = SHAPES[k]; bodies[k] = [build(b, furMat), build([part(box(lw, lh, lw), lc, 0, -lh / 2, 0)], furMat)]; }
  function animal(kind) {
    const m = new T.Group(), [body, leg] = bodies[kind].map(x => x), skin = body.clone(), [, h, , spots] = SHAPES[kind][1]; m.add(skin); m.legs = [];
    for (const [x, z] of spots) { const l = leg.clone(); l.position.set(x, h, z); m.add(l); m.legs.push(l); }
    m.hurt = on => { skin.material = on ? furHurt : furMat; }; scene.add(m); return m;
  }

  // ---------- villagers ----------
  function person(job) {
    const { coat, hat } = TRADERS[job], skin = '#c99b7f', dark = '#2b2320', m = new T.Group(); m.legs = [];
    m.add(build([
      part(box(.56, .8, .36), coat, 0, 1.06, 0), part(box(.6, .34, .4), coat, 0, .66, 0), part(box(.58, .1, .38), dark, 0, .86, 0), part(box(.72, .24, .3), coat, 0, 1.12, .24), part(box(.22, .16, .16), skin, 0, 1.12, .42),
      part(box(.38, .44, .36), skin, 0, 1.68, 0), part(box(.12, .22, .14), '#b98a6e', 0, 1.6, .24), part(box(.3, .05, .02), dark, 0, 1.8, .19), part(box(.06, .06, .02), '#1c5c3a', -.1, 1.72, .19), part(box(.06, .06, .02), '#1c5c3a', .1, 1.72, .19),
      part(cyl(.36, .36, .06, 8), hat, 0, 1.91, 0), part(cyl(.2, .23, .2, 8), hat, 0, 2.02, 0),
    ], furMat));
    for (const x of [-.13, .13]) { const g = new T.Group(); g.position.set(x, .52, 0); g.add(build([part(box(.2, .44, .22), dark, 0, -.22, 0), part(box(.21, .1, .3), '#1a1513', 0, -.47, .03)], furMat)); m.add(g); m.legs.push(g); }
    scene.add(m); return m;
  }

  // ---------- things you can place ----------
  const FURNITURE = {
    table: build([part(box(1, .9, 1), '#7a5535', 0, .45, 0), part(box(1.06, .14, 1.06), '#b98a55', 0, .92, 0), part(box(.9, .01, .05), '#4a3220', 0, 1, -.17), part(box(.9, .01, .05), '#4a3220', 0, 1, .17), part(box(.05, .01, .9), '#4a3220', -.17, 1, 0), part(box(.05, .01, .9), '#4a3220', .17, 1, 0), part(box(.1, .4, .02), '#aab4b8', .2, .5, .52), part(box(.34, .1, .02), '#5a3d28', -.2, .6, .52)]),
    chest: build([part(box(.95, .55, .8), '#94632f', 0, .3, 0), part(box(.99, .28, .84), '#a8733c', 0, .7, 0), part(box(1.01, .05, .86), '#4a3220', 0, .57, 0), part(box(.99, .06, .84), '#4a3220', 0, .03, 0), part(box(.16, .24, .06), '#c3c9ca', 0, .57, -.44), part(box(.16, .24, .06), '#c3c9ca', 0, .57, .44)]),
    bed: build([part(box(1.05, .3, 2.1), '#8a6240', 0, .27, 0), part(box(1, .2, 1.4), '#a03329', 0, .5, -.32), part(box(1, .18, .65), '#e8e5da', 0, .5, .7), part(box(.75, .12, .4), '#ffffff', 0, .63, .76), ...[[-.45, .95], [.45, .95], [-.45, -.95], [.45, -.95]].map(([x, z]) => part(box(.14, .3, .14), '#5a3d28', x, .13, z))]),
  };
  function furniture(kind, x, z, a, inside) { const m = FURNITURE[kind].clone(); m.position.set(x + (inside ? ROOM_X : 0), 0, z); m.rotation.y = a; scene.add(m); return m; }

  // ---------- item in the hand (a flat picture, like the icons) ----------
  const handItem = new T.Mesh(new T.PlaneGeometry(.5, .5), new T.MeshLambertMaterial({ transparent: true, alphaTest: .5, side: T.DoubleSide }));
  handItem.position.set(0, -.62, .25); handItem.rotation.set(Math.PI / 2, 0, 0); handItem.rotation.y = Math.PI / 2; armR.add(handItem);
  const iconTex = {};
  function hold(id) {
    handItem.visible = !!id; if (!id) return;
    if (!iconTex[id]) { const t = iconTex[id] = new T.CanvasTexture(ITEMS[id].canvas); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; }
    if (handItem.material.map !== iconTex[id]) { handItem.material.map = iconTex[id]; handItem.material.needsUpdate = true; }
  }

  // ---------- film sets for the cutscenes (hidden while playing) ----------
  const films = new T.Group(); films.visible = false; scene.add(films);
  const stageFloor = z => { const m = new T.Mesh(new T.PlaneGeometry(90, 170, 60, 110), ground.material); m.rotation.x = -Math.PI / 2; m.position.z = z; films.add(m); };
  const prop = (mesh, x, y, z, a = 0, s = 1) => { mesh.position.set(x, y, z); mesh.rotation.set(0, a, 0); mesh.scale.setScalar(s); films.add(mesh); return mesh; };
  stageFloor(ROAD); stageFloor(VILLAGE);
  const tarmac = [part(new T.PlaneGeometry(7.4, 168, 8, 110), '#3b3e42', 0, .03, 0, -Math.PI / 2)];
  for (let z = -80; z < 84; z += 6) tarmac.push(part(box(.18, .02, 2.6), '#b9b295', 0, .05, z));
  prop(build(tarmac), 0, 0, ROAD);
  for (let i = 0; i < 84; i++) { const s = i % 2 ? 1 : -1; prop(new T.Mesh(kinds[rnd() * kinds.length | 0], solid), s * range(6.5, 20), 0, ROAD - 82 + i * 2, rnd() * 6, range(.9, 1.3)); }
  for (const [x, z, a] of [[-9, -5, .9], [9.5, -6, -.8], [0, -13, 0]]) prop(cabin.mesh.clone(), x, 0, VILLAGE + z, a);
  for (let i = 0; i < 26; i++) { const a = i * .245 + 1.2; prop(new T.Mesh(kinds[4 + i % 3], solid), Math.sin(a) * range(17, 24), 0, VILLAGE + Math.cos(a) * range(17, 24), a, 1.1); }
  prop(well.mesh.clone(), 0, 0, VILLAGE);
  const shaft = [part(new T.CylinderGeometry(1.35, 1.35, 11, 11, 12, true), '#7d8385', 0, 5.2, 0), part(cyl(1.4, 1.4, .1, 11), '#16262c', 0, -.05, 0)];
  for (let y = .6; y < 10; y += 1.1) shaft.push(part(new T.CylinderGeometry(1.33, 1.33, .07, 11, 1, true), '#3f4547', 0, y, 0));
  prop(build(shaft), 0, 0, SHAFT);
  const hole = prop(new T.Mesh(new T.CircleGeometry(1.35, 11), new T.MeshBasicMaterial({ color: '#a9b6bd', fog: false })), 0, 10.7, SHAFT); hole.rotation.set(Math.PI / 2, 0, 0);
  for (const [x, z] of [[-.9, -.5], [.2, -1], [.95, -.2]]) { const h = prop(new T.Mesh(box(.42, .1, .5), new T.MeshBasicMaterial({ color: '#0b0d0e', fog: false })), x, 10.5, SHAFT + z); h.rotation.y = x; }
  const ropeProp = prop(build([part(cyl(.035, .035, 10, 5), '#c9b184', 0, 5.6, 0)]), .25, 0, SHAFT);
  const roadTruck = prop(truck.mesh.clone(), 0, 0, ROAD);
  for (const x of [-.65, .65]) { const l = new T.Mesh(box(.4, .26, .06), new T.MeshBasicMaterial({ color: '#fff3c4', fog: false })); l.position.set(x, .95, 2.27); roadTruck.add(l); }
  const girl = prop(build([
    part(cyl(.13, .34, .62, 8), '#7f9bb5', 0, .56, 0), part(box(.11, .3, .11), '#d9b8a0', -.09, .15, 0), part(box(.11, .3, .11), '#d9b8a0', .09, .15, 0), part(box(.13, .08, .19), '#2b211c', -.09, .04, .03), part(box(.13, .08, .19), '#2b211c', .09, .04, .03),
    part(box(.26, .26, .25), '#e2c2aa', 0, 1, 0), part(box(.31, .13, .3), '#2a1d18', 0, 1.13, -.02), part(box(.31, .36, .08), '#2a1d18', 0, .95, -.15), part(box(.04, .05, .02), '#1a1210', -.06, 1.01, .13), part(box(.04, .05, .02), '#1a1210', .06, 1.01, .13), part(box(.09, .02, .02), '#a8635a', 0, .92, .13),
    part(box(.08, .34, .08), '#7f9bb5', -.2, .68, .03, 0, 0, -.25), part(box(.08, .34, .08), '#7f9bb5', .2, .68, .06, -.4, 0, .2), part(box(.1, .18, .08), '#b4503f', .24, .5, .18), part(box(.1, .1, .1), '#e6d3b4', .24, .64, .18),
  ]), 0, 0, VILLAGE);
  const villagers = [[-1.9, 1.2, 1.2, '#2d2a33'], [-1.1, 2.7, 2.4, '#3a2e28'], [.4, 3.1, 3.2, '#26302f'], [2.9, 2.5, -2.3, '#352a2a']].map(([x, z, a, coat]) => {
    const m = build([part(cyl(.24, .42, 1.25, 7), coat, 0, .75, 0), part(box(.3, .32, .3), '#c49d84', 0, 1.55, 0), part(cyl(.34, .34, .05, 8), '#17171a', 0, 1.72, 0), part(cyl(.18, .2, .22, 8), '#17171a', 0, 1.84, 0), part(box(.12, .5, .12), coat, .4, 1.1, .14, -.7), part(box(.14, .06, .14), '#2a2a2a', .42, .98, .4)]);
    const l = new T.Mesh(box(.14, .2, .14), new T.MeshBasicMaterial({ color: '#ffc46a', fog: false })); l.position.set(.42, .84, .4); m.add(l); m.home = { x, z, a }; return prop(m, x, 0, VILLAGE + z, a);
  });
  const ghost2 = ghost.clone(); ghost2.visible = false; scene.add(ghost2);

  // ---------- final picture: few colours, dither, grain ----------
  const target = new T.WebGLRenderTarget(320, 240, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const post = new T.ShaderMaterial({
    uniforms: { t: { value: target.texture }, size: { value: new T.Vector2(320, 240) }, time: { value: 0 }, fear: { value: 0 }, hurt: { value: 0 }, bright: { value: 1.1 }, grain: { value: 1 }, day: { value: 0 }, old: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 size; uniform float time, fear, hurt, bright, grain, day, old; varying vec2 u;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
      void main(){
        vec2 px = floor(u * size), q = u;
        q.x += (h(vec2(px.y, floor(time * 20.))) - .5) * .035 * fear * step(.82, h(vec2(floor(px.y / 6.), floor(time * 9.))));
        vec3 c = texture2D(t, q).rgb * bright;
        c += (h(px + fract(time) * 91.) - .5) * (.045 + .13 * fear) * grain;
        float d = length(u - .5);
        c *= 1. - smoothstep(.35, .85, d) * (.6 + .4 * fear) * (1. - .6 * day);
        c = mix(c, vec3(dot(c, vec3(.35, .5, .15))) * vec3(1.35, 1.08, .74), old);
        c = mix(c, vec3(.45, .03, .02), hurt * smoothstep(.2, .75, d));
        float bay = b2(px * .5) * .25 + b2(px);
        gl_FragColor = vec4(floor(c * 31. + bay) / 31., 1.);
      }`,
    depthTest: false, depthWrite: false });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), post); quad.frustumCulled = false;
  const postScene = new T.Scene(); postScene.add(quad);

  return { T, village, houses, lamps, person, films, ropeProp, roadTruck, wreck: truck.mesh, girl, villagers, ghost2, scene, moon, fogDay, sunDisc, moonDisc, animal, furniture, hold, terrain, rebuildGround, marker, redX, shadow, snap, target, post, postScene, zones, solids, trees, landmarks, spots, stumpAt, AXE, stuckAxe, heldAxe, torch, door, glow, flame, drawFlame, fireLight, candleLight, candleFlame, sky, fogNight, fogDawn,
    player, legL, legR, armL, armR, beam, beamCone, aura, ghost, ghostMat, faceMat, ghostLight, peek, pickup, canDrop, paintFace, segDist };
})();

// Rules, ghost behaviour, controls, inventory and menus.
{
  const $ = id => document.getElementById(id);
  if (!World) {
    $('text').textContent = 'The 3D library did not load. Check your internet connection and reload the page.';
    const b = $('buttons').firstElementChild; b.textContent = 'Reload'; b.disabled = false; b.onclick = () => location.reload();
  } else {
    const W = World, T = W.T;

    // ---------- numbers you can tweak ----------
    const DAY = 180, NIGHT = 60, CYCLE = DAY + NIGHT;   // seconds
    const GOAL = 5;                       // nights until the story ends (you can keep playing after)
    const RULES = day => { const n = Math.min(day, 8); return {
      ghostSpeed: 3.7 + n * 0.28,         // you walk at 3.4 and run at 5.8
      ghostRest: Math.max(5, 15 - n * 2),
      burn: 0.8 + n * 0.12,               // seconds of flashlight needed to drive her off
      fireBurn: 0.8 + n * 0.12,           // campfire fuel lost per second at night
      damage: 32 + n * 3,                 // health lost when she touches you (you have 100)
    }; };
    const WALK = 3.4, RUN = 5.8, CANDLE_SECONDS = 30, SEARCH_SECONDS = 1.6, SWING = .45, JUMP = 7.4, GRAVITY = 21, FIRE_HEALS_TO = 50, LOG_FUEL = 25;
    const HAND = { chop: 7, hurt: 1 };
    // how many live in the forest, health, meat dropped, calm and scared speed, and how close you get before they run
    const ANIMALS = {
      sheep:   { count: 7, hp: 4, meat: 1, wool: 1, walk: .9, run: 4 },
      pig:     { count: 4, hp: 4, meat: 2, walk: 1, run: 4 },
      cow:     { count: 3, hp: 6, meat: 3, walk: .7, run: 3.4 },
      chicken: { count: 5, hp: 2, meat: 1, walk: 1.1, run: 3.8 },
      deer:    { count: 3, hp: 4, meat: 2, walk: 1.2, run: 5.2, shy: 7 },
    };

    const STORY = [
      'Day 1. The truck died here. Take the axe by the fire and gather wood before dark.',
      'Day 2. A grave says Ada Pine, 1931. The dirt was pushed up from below.',
      'Day 3. The well rope is cut clean. They left her down there in the dark.',
      'Day 4. Handprints on the cabin window. They are on the inside.',
      'Day 5. The radio says the road will be clear by morning. One more night.',
    ];

    const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: false });
    renderer.setPixelRatio(1);
    const camera = new T.PerspectiveCamera(62, 4 / 3, 0.1, 90);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const store = { get: k => { try { return localStorage.getItem('super-deep-seek-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('super-deep-seek-' + k, v); } catch {} } };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
    const touchy = matchMedia('(pointer: coarse)').matches;
    $('stage').classList.toggle('touchy', touchy);
    const USE = touchy ? 'Use' : 'Right click', HIT = touchy ? 'Hit' : 'Left click', BAG = touchy ? 'Bag' : 'E';

    let mode = 'title', day = 1, survived = 0, ended = false, rules = RULES(1);
    const P = { x: 2, z: 4, y: 0, vy: 0, a: 0, inside: false }, G = { x: 0, z: 0, y: 0, state: 'away', t: 9, burn: 0, alpha: 0, a: 0 };
    const cam = { yaw: 0, pitch: .25, d: 4.6, lift: .25 };
    let t, fuel, candle, battery, stamina, tired, health, light, gotAxe, home, sel = 0;
    let items = [], animals = [], digging = null, placed = [], piles = [], falling = [], stumps = [], looted = new Set(), act = null;
    let fear = 0, hurtFx = 0, clock = 0, hintT = 0, stepT = 0, heartT = 0, walkT = 0, eventT = 20, flameT = 0, scareT = 0, knockT = 0, baaT = 6, prompt = '', peeked = false;
    let hitting = false, swing = 0, struck = false, moving = false, running = false, bagOpen = false, sleepT = 0, wakeUp = false, watched = false, lookedAround = 0, jumped = false;
    let people = [], trader = null, sold = {};      // the village
    let found = new Set(), side = {}, rested = false, deaths = 0, fireKept = false, adaNext = false;      // quests
    let tut = -1, tutN = 0;               // tutorial step, or -1 in a real game

    const isNight = () => t >= DAY;
    const daylight = () => isNight() ? 0 : clamp(Math.min((t + 5) / 12, (DAY - t) / 25), 0, 1);
    const held = () => Bag.slots[sel];
    const tool = () => ITEMS[held()?.id] || HAND;
    const land = W.terrain, cellOf = Math.floor;

    // ---------- input ----------
    const keys = {}, stick = { x: 0, y: 0, run: false };
    const MOVE = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
    const canvas = $('view');
    let lockFails = 0, dragging = false;
    const locked = () => document.pointerLockElement === canvas;
    function grab(fromClick) {            // hide the mouse and use it to look around
      if (touchy) return;
      const fail = () => { if (fromClick) lockFails++; };
      try { const p = canvas.requestPointerLock(); p?.catch?.(fail); } catch { fail(); }
    }
    const letGo = () => { if (locked()) document.exitPointerLock(); };
    document.addEventListener('pointerlockchange', () => { if (locked()) lockFails = 0; else if (mode === 'play' && !bagOpen) pause(); });
    function turn(dx, dy) {
      const k = .0026 * $('look').value / 100;
      cam.yaw -= clamp(dx, -250, 250) * k; cam.pitch = clamp(cam.pitch + clamp(dy, -250, 250) * k, -.25, 1.25); lookedAround += Math.abs(dx) * k;
    }
    addEventListener('mousemove', e => { if (mode === 'play' && !bagOpen && (locked() || dragging)) turn(e.movementX, e.movementY); });
    canvas.addEventListener('mousedown', e => {
      if (mode !== 'play' || bagOpen || touchy) return;
      if (!locked()) { grab(true); if (!lockFails) return; dragging = true; }     // if the browser refuses, hold and drag to look
      if (e.button === 0) hitting = true; if (e.button === 2) use();
    });
    addEventListener('mouseup', () => { hitting = dragging = false; });
    $('stage').addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => { if (mode === 'play' && !bagOpen) select((sel + (e.deltaY > 0 ? 1 : 8)) % 9); }, { passive: true });
    addEventListener('keydown', e => {
      if (mode === 'scene') { if (!e.repeat) { if (e.code === 'Escape') skipScene(); else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); nextShot(); } } return; }
      if (mode !== 'play') { if (back && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'KeyJ' && back === play)) back(); return; }
      if (e.ctrlKey || e.metaKey) return;
      if (bagOpen) { if (!e.repeat && (e.code === 'KeyE' || e.code === 'Escape')) { e.preventDefault(); closeBag(); } return; }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      keys[e.code] = true;
      if (e.code === 'KeyX') hitting = true;
      if (/^Digit[1-9]$/.test(e.code)) select(e.code[5] - 1);
      if (e.code === 'KeyF') toggleLight();
      if (e.code === 'KeyM') toggleMap();
      if (e.code === 'KeyR') use();
      if (e.code === 'KeyE') openBag(2);
      if (e.code === 'KeyJ' && tut < 0) { mode = 'pause'; Sound.pause(); journal(play); }
      if (e.code === 'KeyQ') quickEat();
      if (e.code === 'KeyP' || e.code === 'Escape') pause();
    });
    addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyX') hitting = false; });
    addEventListener('blur', () => pause());
    document.addEventListener('visibilitychange', () => document.hidden && pause());

    const pad = $('stick'), knob = pad.firstElementChild;
    const padMove = e => {
      const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, l = Math.max(1, Math.hypot(x, y));
      stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * 38}px,${-stick.y * 38}px)`;
    };
    pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); padMove(e); });
    pad.addEventListener('pointermove', e => pad.hasPointerCapture(e.pointerId) && padMove(e));
    const padUp = () => { stick.x = stick.y = 0; knob.style.transform = ''; };
    pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp);
    let finger = null;                    // drag anywhere else on the screen to look
    canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !finger) finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', e => { if (finger?.id !== e.pointerId) return; if (mode === 'play' && !bagOpen) turn((e.clientX - finger.x) * 2.4, (e.clientY - finger.y) * 2.4); finger.x = e.clientX; finger.y = e.clientY; });
    for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (finger?.id === e.pointerId) finger = null; });
    const holdButton = (id, down, up) => { $(id).addEventListener('pointerdown', () => mode === 'play' && down()); if (up) for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(ev, up); };
    holdButton('t-run', () => { stick.run = true; }, () => { stick.run = false; }); holdButton('t-hit', () => { hitting = true; }, () => { hitting = false; });
    holdButton('t-jump', () => { stick.jump = true; }, () => { stick.jump = false; }); holdButton('t-light', () => toggleLight()); holdButton('t-use', () => use()); holdButton('t-bag', () => openBag(2));
    function release() { for (const k in keys) keys[k] = false; padUp(); stick.run = stick.jump = hitting = dragging = false; finger = null; }

    // ---------- menus ----------
    let back = null;                      // what Esc does in the menu that is open
    function menu(title, text, buttons, show = '') {
      closeBag(true); release(); letGo(); toggleMap(false); $('film').hidden = true;
      $('title').textContent = title; $('text').textContent = text; $('note').textContent = ''; back = null;
      $('settings').hidden = show !== 'settings'; $('awards').hidden = show !== 'awards'; $('keys').hidden = show !== 'keys' || touchy;
      $('buttons').replaceChildren(...buttons.map(([label, fn], i) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = i ? '' : 'main'; b.onclick = fn; return b;
      }));
      $('menu').classList.remove('off'); $('menu').scrollTop = 0;
      $('menu').hidden = false; $('hud').hidden = $('touch').hidden = true;
      if (!touchy) $('buttons').firstElementChild.focus({ preventScroll: true });
    }
    addEventListener('keydown', e => {    // arrow keys move through the menu buttons
      if ($('menu').hidden || !/^Arrow(Up|Down)$/.test(e.code) || /INPUT|SELECT/.test(document.activeElement?.tagName)) return;
      const all = [...$('buttons').children], i = all.indexOf(document.activeElement);
      all[(i + (e.code === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); e.preventDefault();
    });
    $('pauseBtn').onclick = () => pause();

    // ---------- settings ----------
    const post = W.post.uniforms;
    const SETTINGS = {
      vol: v => Sound.volume('main', v / 100), amb: v => Sound.volume('amb', v / 100), sfx: v => Sound.volume('fx', v / 100), jump: () => {}, look: () => {},
      res: () => resize(), bright: v => { post.bright.value = v / 100; }, grain: v => { post.grain.value = v ? 1 : 0; }, wobble: () => resize(),
    };
    function loadSettings() {
      for (const id in SETTINGS) {
        const el = $(id), box = el.type === 'checkbox', old = store.get(id);
        if (old !== null) { if (box) el.checked = old === 'on'; else { const first = el.value; el.value = old; if (!el.value) el.value = first; } }
        const apply = () => SETTINGS[id](box ? el.checked : +el.value);
        el.addEventListener('input', () => { apply(); store.set(id, box ? (el.checked ? 'on' : 'off') : el.value); });
        apply();
      }
    }
    function settings(from) { menu('Settings', 'Changes are kept for next time.', [['Back', from], ['Achievements', () => awards(() => settings(from))]], 'settings'); back = from; }

    // ---------- saving ----------
    function clockText(s) {
      const h = s < DAY ? 6 + s / DAY * 14 : 20 + (s - DAY) / NIGHT * 10, m = Math.floor(h % 1 * 6) * 10, H = Math.floor(h) % 24;
      return `${H % 12 || 12}:${String(m).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`;
    }
    const snapshot = () => ({
      v: 2, day, survived, ended, t, fuel, candle, battery, stamina, health, gotAxe, home, found: [...found], sold, big: true, side, rested, deaths, fireKept, sel, slots: Bag.slots, looted: [...looted], P: { ...P }, yaw: cam.yaw,
      cut: W.trees.flatMap((x, i) => x.cut ? [[i, x.cutDay]] : []), placed: placed.map(({ kind, x, z, a, inside, slots }) => ({ kind, x, z, a, inside, slots })),
      piles: piles.map(({ x, z, slots }) => ({ x, z, slots })), animals: animals.filter(s => !s.dead).map(s => [s.kind, s.x, s.z]), land: [...land.cells].map(([k, c]) => [...k.split(',').map(Number), c.b, c.s]),
    });
    function readSave() {
      try {
        const d = JSON.parse(store.get('save')), num = Number.isFinite; if (!d) return null;
        if (d.v !== 2) {                  // a save from before the inventory existed
          if (!Number.isInteger(d.night)) return null;
          const s = []; if (d.axe) s.push({ id: 'axe', n: 1 }); if (d.wood > 0) s.push({ id: 'wood', n: d.wood }); if (d.food > 0) s.push({ id: 'food', n: d.food });
          return { v: 2, day: clamp(d.night, 1, 5), survived: clamp(d.night, 1, 5) - 1, t: 5, fuel: 65, candle: 1, battery: 1, stamina: 1, health: num(d.health) ? clamp(d.health, 1, 100) : 100, gotAxe: !!d.axe, home: null, slots: s, P: { x: 2.4, z: 3, a: 0, inside: false } };
        }
        return Number.isInteger(d.day) && d.day > 0 && [d.t, d.fuel, d.candle, d.battery, d.stamina, d.health, d.P?.x, d.P?.z].every(num) ? d : null;
      } catch { return null; }
    }
    function save() { const s = JSON.stringify(snapshot()); store.set('save', s); return store.get('save') === s; }
    function continueGame() {
      const d = readSave(); if (!d) { title(); return; }
      const list = x => Array.isArray(x) ? x : [], ok = o => o && Number.isFinite(o.x) && Number.isFinite(o.z);
      reset(); ({ day, fuel, candle, battery, stamina } = d); survived = d.survived | 0; ended = !!d.ended; t = clamp(d.t, 0, CYCLE - 1); health = clamp(d.health, 1, 100); gotAxe = !!d.gotAxe; rules = RULES(day);
      Object.assign(P, { x: d.P.x, z: d.P.z, y: Number.isFinite(d.P.y) ? d.P.y : 0, vy: 0, a: d.P.a || 0, inside: !!d.P.inside }); cam.yaw = d.yaw || 0; sel = clamp(d.sel | 0, 0, 8);
      found = new Set(list(d.found).filter(isPart)); rested = !!d.rested; deaths = d.deaths | 0; fireKept = !!d.fireKept; for (const id in SIDE_QUESTS) side[id] = clamp(d.side?.[id] | 0, 0, SIDE_QUESTS[id].goal);
      Bag.load(d.slots); looted = new Set(list(d.looted)); home = ok(d.home) ? d.home : null;
      for (const [i, on] of list(d.cut)) { const x = W.trees[i]; if (x?.block) { x.cut = x.gone = x.block.off = true; x.cutDay = on; x.stump = W.stumpAt(x); } }
      list(d.placed).filter(o => ok(o) && ITEMS[o.kind]?.place).forEach(o => put(o.kind, o.x, o.z, o.a || 0, !!o.inside, o.slots));
      list(d.piles).filter(ok).forEach(o => addPile(o.x, o.z, list(o.slots)));
      if (d.animals) { clearAnimals(); list(d.animals).slice(0, 120).forEach(([k, x, z]) => { if (Object.hasOwn(ANIMALS, k)) addAnimal(k, +x || 9, +z || 9); }); if (!d.big) fillAnimals(true); }
      for (const k in d.sold || {}) if (/^[a-z]+\d$/.test(k)) sold[k] = clamp(d.sold[k] | 0, 0, STOCK);
      for (const [x, z, b, stack] of list(d.land)) if ([x, z, b].every(Number.isInteger) && Math.abs(x) <= HALF && Math.abs(z) <= HALF) land.set(x, z, { b: clamp(b, -land.MAX_DEPTH, 0), s: list(stack).filter(k => Object.hasOwn(ITEMS, k) && ITEMS[k].block).slice(0, 12) });
      G.t = isNight() ? 6 : 99; hint(`Day ${day}, ${clockText(t)}. Welcome back.`, 4); play();
    }

    // ---------- achievements ----------
    // They belong to the player, not to one saved game, so starting over keeps them.
    let earned = new Set(); try { const list = JSON.parse(store.get('achievements')); if (Array.isArray(list)) earned = new Set(list.filter(id => Object.hasOwn(ACHIEVEMENTS, id))); } catch {}
    const has = id => Bag.count(id) > 0;
    const CHECKS = {                      // looked at while you play
      wood: () => has('wood'), table: () => has('table'), pick: () => has('pick') || has('pick2'), stone: () => has('stone'), better: () => has('pick2') || has('axe2') || has('sword2') || has('sword3'),
      sword: () => has('sword') || has('sword2') || has('sword3'), wool: () => has('wool'), cook: () => has('cooked'), chest: () => has('chest'),
      village: () => !P.inside && dist(P.x, P.z, W.village.x, W.village.z) < W.village.r, deep: () => !P.inside && land.height(P.x, P.z) <= -land.MAX_DEPTH, knock: () => P.inside && G.state === 'wait', night1: () => survived >= 1, night5: () => survived >= GOAL,
    };
    function checkAwards() { for (const id in CHECKS) if (!earned.has(id) && CHECKS[id]()) earn(id); }
    const TOAST_SECONDS = 6, toasts = []; let toasting = false;
    function earn(id) {
      if (tut >= 0 || earned.has(id)) return;
      earned.add(id); store.set('achievements', JSON.stringify([...earned])); toast(ACHIEVEMENTS[id].icon, 'Achievement get!', ACHIEVEMENTS[id].name);
    }
    function toast(...t) { toasts.push(t); if (!toasting) nextToast(); }
    function awardCard(el, icon, top, bottom) {
      const i = new Image(), a = document.createElement(el.id === 'toast' ? 'span' : 'strong'), b = document.createElement(el.id === 'toast' ? 'strong' : 'span');
      i.src = ITEMS[icon].icon; i.alt = ''; a.textContent = top; b.textContent = bottom; el.replaceChildren(i, a, b); return el;
    }
    function nextToast() {
      const next = toasts.shift(), el = $('toast'); toasting = !!next; if (!next) return;
      awardCard(el, ...next); el.classList.add('on'); Sound.award();
      setTimeout(() => { el.classList.remove('on'); setTimeout(nextToast, 400); }, TOAST_SECONDS * 1000);
    }
    function awards(from) {
      const all = Object.keys(ACHIEVEMENTS); $('awards').replaceChildren(...all.map(id => { const li = awardCard(document.createElement('li'), ACHIEVEMENTS[id].icon, ACHIEVEMENTS[id].name, ACHIEVEMENTS[id].task); if (earned.has(id)) { li.className = 'got'; li.lastChild.textContent += ' (done)'; } return li; }));
      menu('Achievements', `You have ${earned.size} of ${all.length}.`, [['Back', from]], 'awards'); back = from;
    }

    // ---------- quests and endings ----------
    const QUEST_OF = {}; for (const q in STORY_QUESTS) for (const p in STORY_QUESTS[q].parts) QUEST_OF[p] = q;
    const isPart = p => Object.hasOwn(QUEST_OF, p);
    const partsOf = q => Object.keys(STORY_QUESTS[q].parts), ready = q => partsOf(q).every(p => found.has(p));
    function find(p) {
      if (tut >= 0 || found.has(p)) return; found.add(p); const q = STORY_QUESTS[QUEST_OF[p]], n = partsOf(QUEST_OF[p]).filter(x => found.has(x)).length;
      toast(q.icon, `${q.name}: ${n} of 3`, `Found ${q.parts[p].name}`); if (n === 3) hint(q.ready, 7); if (p === 'photo') adaNext = true;
    }
    function progress(id, n = (side[id] || 0) + 1) {
      const q = SIDE_QUESTS[id], was = side[id] || 0; if (tut >= 0 || was >= q.goal || n <= was) return;
      side[id] = Math.min(n, q.goal); if (side[id] < q.goal) return;
      const [item, count] = q.reward; give(item, count); toast(q.icon, 'Quest complete!', `${q.name}: +${count} ${ITEMS[item].name.toLowerCase()}`);
      if (Object.keys(SIDE_QUESTS).every(x => side[x] >= SIDE_QUESTS[x].goal)) earn('quests');
    }
    function questTick() {
      const inside = new Set(placed.filter(o => o.inside).map(o => o.kind)); if (inside.size) progress('home', inside.size);
      if (!found.has('locket') && land.height(redX.x + .5, redX.z + .5) <= -2) find('locket');
    }
    let seen = new Set(); try { const l = JSON.parse(store.get('endings')); if (Array.isArray(l)) seen = new Set(l.filter(id => Object.hasOwn(ENDINGS, id))); } catch {}
    function ending(id, stay = 'Keep playing') {
      mode = 'dawn'; Sound.ghostNear(0); seen.add(id); store.set('endings', JSON.stringify([...seen])); save();
      playScene(id, () => endingMenu(id, stay));
    }
    function endingMenu(id, stay) {
      const all = Object.keys(ENDINGS).length; if (id === 'road' || id === 'rest') earn(id); if (seen.size === all) earn('ends');
      menu(ENDINGS[id].name, ENDINGS[id].text, [[stay, play], ['Main menu', title]]); $('note').textContent = `Ending ${seen.size} of ${all} found.`;
    }
    const cards = list => $('awards').replaceChildren(...list.map(([done, icon, top, bottom]) => { const li = awardCard(document.createElement('li'), icon, top, bottom); if (done) li.className = 'got'; return li; }));
    function journal(from) {
      const story = Object.entries(STORY_QUESTS).map(([id, q]) => {
        const missing = partsOf(id).filter(p => !found.has(p)), done = id === 'ada' && rested;
        return [done, q.icon, `${q.name} (${3 - missing.length}/3)`, done ? q.done : missing.length ? 'Still to find: ' + missing.map(p => `${q.parts[p].name} (${q.parts[p].where})`).join(', ') + '.' : q.ready];
      });
      cards([...story, ...Object.entries(SIDE_QUESTS).map(([id, q]) => { const n = side[id] || 0, done = n >= q.goal; return [done, q.icon, `${q.name} (${n}/${q.goal})`, done ? 'Done.' : `${q.task}. Reward: ${q.reward[1]} ${ITEMS[q.reward[0]].name.toLowerCase()}.`]; })]);
      menu('Journal', 'Two story quests and four side quests.', [['Back', from]], 'awards'); back = from;
    }
    function endings(from) {
      cards(Object.entries(ENDINGS).map(([id, e]) => [seen.has(id), { sunrise: 'food', road: 'battery', rest: 'bed', hers: 'wool' }[id], seen.has(id) ? e.name : 'Not found yet', e.clue]));
      const again = [...viewed].filter(id => SCENES[id]).map(id => [`Watch: ${SCENES[id].name}`, () => playScene(id, () => endings(from))]);
      menu('Story', `Endings found: ${seen.size} of ${Object.keys(ENDINGS).length}.${viewed.has('ada') ? '' : ' Find the photograph in the cabin to learn about Ada.'}`, [['Back', from], ...again], 'awards'); back = from;
    }
    const redX = (() => {                 // the nearest open ground to the standing stones that can be dug
      const s = W.spots.find(o => o.name === 'the chest'); let best = null, bd = 99;
      for (let x = -INNER + 3 | 0; x < INNER - 3; x++) for (let z = -INNER + 3 | 0; z < INNER - 3; z++) { const d = dist(x + .5, z + .5, s.x, s.z); if (d > 5 && d < bd && canDig(x + .5, z + .5) && !W.solids.some(o => !o.inside && dist(o.x, o.z, x + .5, z + .5) < o.r + 1.7)) { bd = d; best = { x, z }; } }
      return best;
    })();
    const graves = W.spots.find(s => s.name === 'the old graves'), truck = W.spots.find(s => s.name === 'the truck');
    function driveAway() {
      if (day < 3) { hint('The engine starts, but the road is still flooded. Try again on day 3.', 4); return; }
      mode = 'pause'; Sound.pause(); menu('Drive away?', rested ? 'The truck is ready, and the forest is quiet.' : 'The truck is ready. She will still be here when you are gone.', [['Drive away', () => { Sound.start(); ending('road', 'Turn back'); }], ['Stay', play]]); back = play;
    }
    function layToRest() {
      if (!isNight()) { hint('Nothing happens in daylight. Come back at night.', 3.5); return; }
      const a = P.a; G.x = P.x + Math.sin(a) * 3; G.z = P.z + Math.cos(a) * 3; G.a = a + Math.PI; G.state = 'peace'; G.t = 6; G.alpha = 0; act = null; fear = 0; Sound.moan(); hint('She stops. She is looking at the doll.', 5);
    }

    // ---------- cutscenes ----------
    let film = null, viewed = new Set(['intro']); try { const l = JSON.parse(store.get('scenes')); if (Array.isArray(l)) l.filter(id => Object.hasOwn(SCENES, id)).forEach(id => viewed.add(id)); } catch {}
    const look3 = new T.Vector3();
    function playScene(id, then) {
      menu('', '', [['', () => {}]]); $('menu').hidden = true; $('film').hidden = false; Sound.start(); Sound.ghostNear(0); $('scare').hidden = true; scareT = 0;
      viewed.add(id); store.set('scenes', JSON.stringify([...viewed]));
      film = { shots: SCENES[id].shots, i: 0, s: 0, did: new Set(), then, was: mode === 'scene' ? 'dawn' : mode, engine: 0 }; mode = 'scene'; W.films.visible = true; $('sub').textContent = film.shots[0].text;
    }
    function nextShot() { if (!film) return; film.i++; film.s = 0; film.did.clear(); if (film.i >= film.shots.length) skipScene(); else $('sub').textContent = film.shots[film.i].text; }
    function skipScene() {
      if (!film) return; const f = film; film = null; mode = f.was; W.films.visible = W.ghost2.visible = false; $('film').hidden = true; $('fade').style.opacity = 0; post.old.value = 0; W.fireLight.position.set(0, 1.9, 0); W.wreck.position.y = 0; f.then();
    }
    $('skip').onclick = e => { e.stopPropagation(); skipScene(); }; $('film').onclick = nextShot;
    // what the shots in scenes.js can use
    const wreckAt = { x: W.wreck.position.x, z: W.wreck.position.z, a: W.wreck.rotation.y }, spotAt = n => { const s = W.spots.find(o => o.name === n); return { x: s.x, z: s.z }; };
    const actors = {
      wreck: wreckAt, well: spotAt('the well bucket'), graves: spotAt('the old graves'),
      once(id, fn) { if (!film.did.has(id)) { film.did.add(id); fn(); } },
      hero(x, z, a, walking) { W.player.visible = true; W.player.position.set(x, 0, z); W.player.rotation.set(0, a, 0); const w = walking ? Math.sin(clock * 8) * .6 : 0; W.legL.rotation.x = W.armR.rotation.x = w; W.legR.rotation.x = W.armL.rotation.x = -w; },
      ghost(x, z, a, alpha, y = 0) { W.ghost.visible = alpha > .03; W.ghost.position.set(x, y + .15 + Math.sin(clock * 2.3) * .1, z); W.ghost.rotation.y = a; W.ghostMat.opacity = W.faceMat.opacity = alpha; W.ghostLight.position.set(x, 1.8, z); W.ghostLight.intensity = alpha; },
      ghost2(x, z, a, k) { W.ghost2.visible = k > .05; W.ghost2.scale.setScalar(.6 + k * .4); W.ghost2.position.set(x, .15 + Math.sin(clock * 2 + 1) * .1, z); W.ghost2.rotation.y = a; },
      girl(x, y, z, a) { W.girl.visible = true; W.girl.position.set(x, y, z); W.girl.rotation.y = a; },
      villagers(z, leaving) { W.villagers.forEach((m, i) => { const h = m.home; m.visible = true; m.position.set(h.x * (leaving ? .8 : 1), leaving ? Math.abs(Math.sin(clock * 4 + i)) * .06 : 0, z + h.z); m.rotation.y = leaving ? 0 : h.a; }); },
      rope(drop, sway) { W.ropeProp.visible = drop < 9; W.ropeProp.position.y = -drop; W.ropeProp.rotation.z = Math.sin(clock * 2) * .02 + sway * .05; },
      truck(x, z, a) { W.roadTruck.visible = true; W.roadTruck.position.set(x, Math.sin(clock * 30) * .015, z); W.roadTruck.rotation.y = a; actors.headlights(x, z, a, 1); },
      headlights(x, z, a, k) { const sx = Math.sin(a), cz = Math.cos(a); W.beam.position.set(x + sx * 2.5, 1.1, z + cz * 2.5); W.beam.target.position.set(x + sx * 12, .2, z + cz * 12); W.beam.intensity = 3 * k; },
      lamp(x, y, z, k) { W.fireLight.position.set(x, y, z); W.fireLight.intensity = k * (.95 + Math.sin(clock * 13) * .05); W.fireLight.distance = 17; },
      fire(k) { W.flame.visible = true; W.flame.scale.setScalar(1); actors.lamp(0, 1.9, 0, k); },
      shake(k) { W.wreck.position.y = Math.random() * k; },
      engine() { if (clock > film.engine) { film.engine = clock + .11; Sound.engine(); } },
    };
    function drawScene(dt) {
      clock += dt; film.s += dt; let shot = film.shots[film.i]; if (film.s >= shot.len) { nextShot(); if (!film) return; shot = film.shots[film.i]; }
      const k = clamp(film.s / shot.len, 0, 1), L = shot.day ? shot.day(k) : 0;
      for (const m of [W.player, W.ghost, W.ghost2, W.girl, W.roadTruck, W.ropeProp, W.marker, W.redX, W.heldAxe, W.torch, W.beamCone, W.flame, W.sunDisc, W.moonDisc, W.peek, ...W.villagers, ...animals.map(s => s.mesh), ...items.map(i => i.mesh), ...W.spots.map(s => s.glint)]) m.visible = false;
      W.hold(null); W.beam.intensity = W.fireLight.intensity = W.candleLight.intensity = W.ghostLight.intensity = W.aura.intensity = 0; W.shadow.position.y = .03; W.shadow.visible = W.stuckAxe.visible = true; W.wreck.position.y = 0;
      flameT -= dt; if (flameT <= 0) { flameT = .09; W.drawFlame(); }
      shot.play(k, film.s, actors);
      const c = shot.cam(calm ? .5 : k, actors); camera.position.set(c[0], c[1], c[2]); camera.lookAt(look3.set(c[3], c[4], c[5]));
      for (const x of W.trees) x.visible = !x.gone && W.segDist(x.position.x, x.position.z, c[0], c[2], c[3], c[5]) > 1.5 && dist(x.position.x, x.position.z, c[0], c[2]) > 2.8 && dist(x.position.x, x.position.z, c[3], c[5]) > 1.6;
      W.scene.fog.color.lerpColors(W.fogNight, W.fogDay, L); W.scene.fog.density = .034 - L * .01; W.sky.intensity = .62 + L * .45; W.moon.intensity = .42 + L * .5; W.moon.color.lerpColors(moonC, sunC, L); W.moon.position.set(-20, 30, 12); W.glow.visible = L < .6;
      $('fade').style.opacity = clamp(1 - Math.min(film.s, shot.len - film.s) / .45, 0, 1);
      post.old.value = shot.old ? .85 : 0; post.fear.value = 0; post.hurt.value = 0; post.day.value = L; post.time.value = clock % 100; showPicture();
    }

    // ---------- screens ----------
    function title() {
      mode = 'title'; tut = -1; reset(); t = DAY + 20; G.state = 'pose'; G.x = -7; G.z = -6.5; P.x = 2.6; P.z = 1.6; P.a = -2.2;
      const d = readSave();
      menu('Super Deep Seek', 'Gather by day. At night, she seeks.', [
        ...(d ? [[`Continue: day ${d.day}, ${clockText(d.t)}`, continueGame]] : []),
        ['New game', () => d ? menu('New game?', `Your saved game on day ${d.day} will be replaced.`, [['Keep my save', title], ['Start over', newGame]]) : newGame()],
        ['Tutorial', tutorial], ['Achievements', () => awards(title)], ['Story and endings', () => endings(title)], ['Settings', () => settings(title)], ['Quit', quit],
      ]);
    }
    function newGame() { tut = -1; reset(); Bag.add('food', 1); t = 8; save(); hint(`${STORY[0]} ${touchy ? 'Open Pause' : 'Press J'} for your quests.`, 9); playScene('intro', play); }
    function play() {
      Sound.start(); mode = 'play'; $('menu').hidden = true; $('hud').hidden = false; $('touch').hidden = !touchy; $('lesson').hidden = tut < 0; document.activeElement?.blur(); drawHotbar(); grab();
    }
    function pause() { if (mode !== 'play') return; mode = 'pause'; Sound.pause(); pauseMenu(); }
    function pauseMenu() {
      const said = ok => ok ? 'Game saved.' : 'This browser is blocking saves, so the game was not saved.';
      if (tut >= 0) menu('Paused', 'The tutorial is waiting.', [['Resume', play], ['Settings', () => settings(pauseMenu)], ['Leave tutorial', title]], 'keys');
      else menu('Paused', `Day ${day}, ${clockText(t)}. Nights survived: ${survived}`, [
        ['Resume', play], ['Save game', () => { $('note').textContent = said(save()); }], ['Journal', () => journal(pauseMenu)], ['Achievements', () => awards(pauseMenu)], ['Settings', () => settings(pauseMenu)],
        ['Save and quit', () => { if (save()) title(); else menu('Not saved', said(false), [['Go back', pauseMenu], ['Quit anyway', title]]); }],
      ], 'keys');
      back = play;
    }
    function quit() {                     // a web page can only close itself if it opened itself
      mode = 'quit'; Sound.pause(); window.close();
      menu('Good night', 'The game has stopped. You can close this tab now.', [['Back to the menu', title]]); $('menu').classList.add('off');
    }
    function die() {
      closeBag(true); deaths++;
      const at = P.inside ? { x: W.door.x, z: W.door.z } : { x: P.x, z: P.z }, lost = Bag.slots.filter(Boolean);
      if (lost.length) addPile(at.x, at.z, lost); Bag.clear();
      mode = 'dead'; Sound.ghostNear(0); wakeAt(); health = 100; day++; t = 0; morning(false); save();
      menu('She found you', `You wake up ${home ? 'in your bed' : 'by the campfire'} the next morning.\n\n${lost.length ? 'Your things are in a backpack where you fell. It shows as a yellow dot with a black edge on the map.' : 'You were not carrying anything.'}`, [['Respawn', play], ['Main menu', title]]);
      if (deaths === 5) ending('hers', 'Wake up');
    }
    function wakeAt() { if (home) Object.assign(P, { x: home.x, z: home.z, inside: !!home.inside }); else Object.assign(P, { x: 2.4, z: 3, inside: false }); light = false; act = null; P.y = P.inside ? 0 : land.height(P.x, P.z); P.vy = 0; }

    // ---------- starting, days and nights ----------
    function clearAnimals() { animals.forEach(s => W.scene.remove(s.mesh)); animals = []; }
    function reset() {
      day = 1; survived = 0; ended = false; rules = RULES(1); t = 0; fuel = 65; candle = battery = stamina = 1; tired = light = gotAxe = watched = false; health = 100; home = null; sel = 0; act = null; swing = 0;
      sold = {}; settle(); found = new Set(); side = {}; rested = fireKept = false; deaths = 0;
      Bag.clear(); land.clear(); digging = null; looted = new Set(); fear = hurtFx = scareT = 0; W.peek.visible = false; $('scare').hidden = true; $('fade').style.opacity = 0; prompt = '';
      Object.assign(P, { x: 2.4, z: 3, y: 0, vy: 0, a: Math.PI, inside: false }); Object.assign(cam, { yaw: Math.PI * 1.15, pitch: .25, d: 4.6 }); Object.assign(G, { state: 'away', t: 99, burn: 0, alpha: 0 });
      for (const x of W.trees) regrow(x); falling = [];
      placed.forEach(o => { W.scene.remove(o.mesh); o.blocks.forEach(b => W.solids.splice(W.solids.indexOf(b), 1)); }); placed = [];
      piles.forEach(o => W.scene.remove(o.mesh)); piles = []; items.forEach(i => W.scene.remove(i.mesh)); items = [];
      clearAnimals(); fillAnimals(); scatter(); hint('');
    }
    function regrow(x) { x.cut = x.gone = false; x.hits = 0; x.quaternion.copy(x.yaw); if (x.block) x.block.off = false; if (x.stump) { W.scene.remove(x.stump); x.stump = null; } }
    const nearestPlayer = (x, z) => P.inside ? 99 : dist(x, z, P.x, P.z);
    function morning(natural = true) {    // refills the forest
      rules = RULES(day); looted = new Set(); sold = {}; watched = false; eventT = rand(15, 25);
      if (G.state !== 'away') { G.state = 'flee'; G.t = 1; Sound.flee(); }
      for (const x of W.trees) if (x.cut && x.cutDay + 2 <= day && nearestPlayer(x.position.x, x.position.z) > 3 && !placed.some(o => !o.inside && dist(o.x, o.z, x.position.x, x.position.z) < 2.2) && !changed(x.position.x, x.position.z)) regrow(x);
      fillAnimals(); scatter();
      if (natural) { Sound.dawn(); hint(STORY[day - 1] || `Day ${day}. Nights survived: ${survived}.`, 9); }
    }
    function nextDay() {
      day++; survived++; t = 0; morning(); if (tut < 0) save(); checkAwards();
      if (survived >= GOAL && !ended && tut < 0) {
        ended = true; ending('sunrise');
      }
    }
    const changed = (x, z) => land.cells.has(cellOf(x) + ',' + cellOf(z));
    const nearCamp = o => Math.max(Math.abs(o.x), Math.abs(o.z)) < INNER;
    function freeSpot(gap, reach = 34, from = 7) {
      for (let i = 0; i < 300; i++) {
        const x = rand(-reach, reach), z = rand(-reach, reach);
        if (Math.hypot(x, z) > from && !changed(x, z) && !W.solids.some(s => !s.off && !s.inside && dist(s.x, s.z, x, z) < s.r + .9) && !items.some(o => dist(o.x, o.z, x, z) < gap)) return { x, z };
      }
      return { x: 9, z: 0 };
    }
    function scatter() {                  // near the camp, and then in the forest further out
      for (const far of [false, true]) for (const [kind, n] of [['wood', 6], ['battery', 4], ['food', 2]])
        for (let i = items.filter(o => o.kind === kind && !o.dropped && nearCamp(o) !== far).length; i < n * (far ? 2 : 1); i++) { const p = far ? freeSpot(5, HALF - 4, 54) : freeSpot(5); drop(kind, p.x, p.z).dropped = false; }
    }
    function drop(kind, x, z, n = 1) { const mesh = W.pickup(kind); mesh.position.set(x, 0, z); mesh.rotation.y = rand(0, 6); const o = { kind, x, z, n, mesh, dropped: true }; items.push(o); return o; }
    function addPile(x, z, slots) { const mesh = W.pickup('pack'); mesh.position.set(x, 0, z); piles.push({ x, z, slots, mesh }); }
    function hint(s, len = 5) { $('hint').textContent = s; hintT = len; }

    // ---------- animals ----------
    function addAnimal(kind, x, z, far) { const p = far ? freeSpot(0, HALF - 6, 54) : x === undefined ? freeSpot(0, 32, 9) : { x, z }; animals.push({ kind, ...p, a: rand(0, 6), state: 'graze', t: rand(1, 5), hp: ANIMALS[kind].hp, walk: 0, hurt: 0, dead: 0, mesh: W.animal(kind) }); }
    function fillAnimals(onlyFar) { for (const far of onlyFar ? [true] : [false, true]) for (const k in ANIMALS) for (let i = animals.filter(s => s.kind === k && !s.dead && nearCamp(s) !== far).length; i < ANIMALS[k].count; i++) addAnimal(k, undefined, undefined, far); }
    function animalTick(dt) {
      for (const s of animals) {
        const kind = ANIMALS[s.kind]; s.t -= dt; s.hurt = Math.max(0, s.hurt - dt); if (s.dead) { s.dead += dt; continue; }
        const ghostly = !['away', 'flee', 'peace'].includes(G.state) && dist(G.x, G.z, s.x, s.z) < 7, shy = kind.shy && nearestPlayer(s.x, s.z) < kind.shy;
        if ((ghostly || shy) && s.state !== 'run') { const from = ghostly ? G : P; s.state = 'run'; s.t = 2.5; s.a = Math.atan2(s.x - from.x, s.z - from.z) + rand(-.4, .4); if (ghostly && nearestPlayer(s.x, s.z) < 16) Sound.call(s.kind); }
        if (s.t <= 0) { s.state = s.state === 'graze' && !isNight() ? 'walk' : 'graze'; s.t = rand(2, 6); if (s.state === 'walk') s.a = rand(0, 6.283); }
        const v = s.state === 'run' ? kind.run : s.state === 'walk' ? kind.walk : 0; if (!v) continue;
        const ox = s.x, oz = s.z, stood = land.height(ox, oz);
        s.x += Math.sin(s.a) * v * dt; s.z += Math.cos(s.a) * v * dt; s.walk += v * dt * 4;
        for (const b of W.solids) { if (b.off || b.inside) continue; const d = dist(s.x, s.z, b.x, b.z), r = b.r + .55; if (d < r && d > 0) { s.x = b.x + (s.x - b.x) / d * r; s.z = b.z + (s.z - b.z) / d * r; s.a += dt * 3; } }
        if (land.height(s.x, s.z) !== stood) { s.x = ox; s.z = oz; s.a += 2; }        // they stay out of holes
        if (Math.abs(s.x) > HALF - 3 || Math.abs(s.z) > HALF - 3) { s.a = Math.atan2(-s.x, -s.z) + rand(-.5, .5); s.x = clamp(s.x, 3 - HALF, HALF - 3); s.z = clamp(s.z, 3 - HALF, HALF - 3); }
      }
      animals = animals.filter(s => { if (s.dead > .9) { W.scene.remove(s.mesh); return false; } return true; });
      baaT -= dt; if (baaT <= 0) { baaT = rand(5, 12); const near = animals.filter(s => nearestPlayer(s.x, s.z) < 14); if (!isNight() && near.length) Sound.call(near[Math.random() * near.length | 0].kind); }
    }

    // ---------- villagers ----------
    // By day they walk around the village square. At night they go home and shut the door.
    function settle() {
      if (!people.length) people = Object.keys(TRADERS).map((job, i) => ({ job, home: W.houses[i], mesh: W.person(job), talk: 0 }));
      for (const p of people) Object.assign(p, { x: p.home.x, z: p.home.z, a: p.home.a, t: rand(0, 3), walking: false, walk: 0, indoors: false });
    }
    function villageTick(dt) {
      for (const p of people) {
        p.t -= dt; const near = nearestPlayer(p.x, p.z), hx = p.home.x - p.x, hz = p.home.z - p.z, late = isNight(); let v = 0;
        if (p.indoors) { if (!late) { p.indoors = false; p.x = p.home.x; p.z = p.home.z; p.a = p.home.a; p.t = rand(1, 5); } continue; }
        if (late) { if (Math.hypot(hx, hz) < .9 || t > DAY + 14) { if (near < 18) Sound.door(); p.indoors = true; if (trader === p) closeBag(); continue; } p.a = Math.atan2(hx, hz); v = 2.4; }
        else if (near < 3.2) { p.walking = false; p.t = 1.5; const want = Math.atan2(P.x - p.x, P.z - p.z); p.a += Math.atan2(Math.sin(want - p.a), Math.cos(want - p.a)) * Math.min(1, dt * 6); }
        else {
          if (p.t <= 0) { p.walking = !p.walking; p.t = p.walking ? rand(3, 7) : rand(1, 4); p.a = rand(0, 6.283); }
          const cx = W.village.x - p.x, cz = W.village.z - p.z; if (p.walking && Math.hypot(cx, cz) > 8.5) p.a = Math.atan2(cx, cz) + Math.sin(p.walk) * .3;
          v = p.walking ? 1.1 : 0;
        }
        p.moving = v > 0; if (!v) continue;
        const ox = p.x, oz = p.z, stood = land.height(ox, oz); p.x += Math.sin(p.a) * v * dt; p.z += Math.cos(p.a) * v * dt; p.walk += v * dt * 4.5;
        for (const b of W.solids) { if (b.off || b.inside) continue; const d = dist(p.x, p.z, b.x, b.z), r = b.r + .4; if (d < r && d > 0) { const nx = (p.x - b.x) / d, nz = (p.z - b.z) / d; p.x = b.x + nx * r - nz * v * dt; p.z = b.z + nz * r + nx * v * dt; p.a += dt * 2; } }   // slide around things
        if (land.height(p.x, p.z) > stood + .1 || land.height(p.x, p.z) < stood - .1) { p.x = ox; p.z = oz; p.a += 2; }
      }
    }
    const nearPerson = () => P.inside ? null : people.filter(p => !p.indoors && dist(P.x, P.z, p.x, p.z) < 2.6).sort((a, b) => dist(P.x, P.z, a.x, a.z) - dist(P.x, P.z, b.x, b.z))[0];
    function talk(p) { Sound.greet(); openBag(2, null, p); const l = TRADERS[p.job].lines; note(`"${l[p.talk++ % l.length]}"`); }
    const left = (p, i) => STOCK - (sold[p.job + i] || 0);
    function trade(i) {
      const [a, n, b, m] = TRADERS[trader.job].trades[i];
      if (left(trader, i) < 1) { note('Sold out. Come back tomorrow.'); return; }
      if (Bag.count(a) < n) { note(`You need ${many(n, a).toLowerCase()} for that.`); return; }
      Bag.take(a, n); give(b, m); sold[trader.job + i] = (sold[trader.job + i] || 0) + 1; Sound.deal(); earn('trade'); note(`You got ${many(m, b).toLowerCase()}.`); drawBag();
    }
    const many = (n, id) => `${n} ${ITEMS[id].name}${id === 'emerald' && n > 1 ? 's' : ''}`;
    function drawTrades() {
      const pic = id => { const i = new Image(); i.src = ITEMS[id].icon; i.alt = ''; return i; }, text = (tag, s) => { const e = document.createElement(tag); e.textContent = s; return e; };
      $('trade').replaceChildren(...TRADERS[trader.job].trades.map(([a, n, b, m], i) => {
        const e = document.createElement('button'), rest = left(trader, i); e.type = 'button'; e.className = rest < 1 || Bag.count(a) < n ? 'no' : ''; e.onclick = () => trade(i);
        e.append(pic(a), text('span', many(n, a)), text('i', ''), pic(b), text('span', many(m, b)), text('small', rest < 1 ? 'Sold out' : `${rest} left`)); return e;
      }));
    }

    // ---------- hitting things ----------
    const wooden = kind => kind === 'wood' || kind === 'plank';
    function target() {                   // whatever is in front of the player
      const fx = Math.sin(P.a), fz = Math.cos(P.a); let best = null, score = 9;
      const look = (kind, o, x, z, reach) => { const d = dist(P.x, P.z, x, z), dot = ((x - P.x) * fx + (z - P.z) * fz) / (d || 1); if (d < reach && dot > .35 && d - dot * 1.5 < score) { score = d - dot * 1.5; best = { kind, o }; } };
      if (!P.inside) {
        // the ghost comes first, then animals, then the ground (with a pickaxe), then trees
        if (tool().ghost && G.alpha > .3 && ['stalk', 'chase', 'wait'].includes(G.state)) { look('ghost', G, G.x, G.z, 3); if (best) return best; }
        for (const s of animals) if (!s.dead && Math.abs(land.height(s.x, s.z) - P.y) < 1.5) look('animal', s, s.x, s.z, 2.6);
        if (best) return best;
        { const c = cellAhead(), top = c.ok && land.top(c.x, c.z); if (top && (tool().dirt || wooden(top))) return { kind: 'cell', o: c }; }
        for (const x of W.trees) if (x.block && !x.cut) look('tree', x, x.position.x, x.position.z, 2.2);
      }
      for (const o of placed) if (o.inside === P.inside) look('placed', o, o.x, o.z, 2.3);
      return best;
    }
    function cellAhead() {                // the ground square you are aiming at: look down for the one under your feet
      const far = cam.pitch > .75 ? 0 : 1.3, x = cellOf(P.x + Math.sin(cam.yaw) * far), z = cellOf(P.z + Math.cos(cam.yaw) * far), mx = x + .5, mz = z + .5;
      const ok = !P.inside && canDig(mx, mz);
      return { x, z, ok, under: x === cellOf(P.x) && z === cellOf(P.z) };
    }
    function canDig(mx, mz) {
      return Math.max(Math.abs(mx), Math.abs(mz)) < HALF - 2 && Math.hypot(mx, mz) > 3.8 && dist(mx, mz, W.village.x, W.village.z) > 9.5 && dist(mx, mz, W.door.x, W.door.z) > 2.2 && !W.solids.some(s => !s.off && !s.inside && dist(s.x, s.z, mx, mz) < s.r + .6) && !W.trees.some(t => t.block && !t.gone && dist(t.position.x, t.position.z, mx, mz) < .9);
    }
    function strike() {
      const g = target(), t0 = tool();
      if (!g) { if (t0.dirt && !P.inside) hint(cellAhead().ok ? 'Solid bedrock. You can\'t dig deeper.' : 'You can\'t dig here. Find open ground.', 2); return; }
      if (g.kind === 'cell') {
        const c = g.o, kind = land.top(c.x, c.z), key = c.x + ',' + c.z + ',' + land.height(c.x, c.z); if (digging?.key !== key) digging = { key, hp: 0 };
        digging.hp += 1 / (wooden(kind) ? t0.chop ? t0.chop - 1 : t0.dirt ? 3 : 4 : t0[kind === 'dirt' ? 'dirt' : 'rock']); wooden(kind) ? Sound.chop() : Sound.dig(kind === 'stone');
        if (digging.hp > .99) { digging = null; const x = c.x + .5, z = c.z + .5, stump = W.trees.find(t => t.stump && dist(t.position.x, t.position.z, x, z) < 1); if (stump) { W.scene.remove(stump.stump); stump.stump = null; } land.dig(c.x, c.z); give(kind, 1); }
        return;
      }
      if (g.kind === 'ghost') {           // a sword pushes her back, and enough hits drive her off
        const away = Math.atan2(G.x - P.x, G.z - P.z); G.x += Math.sin(away) * 2; G.z += Math.cos(away) * 2; G.hits = (G.hits || 0) + t0.ghost; Sound.hit(); Sound.shriek();
        if (G.hits > 1) { earn('fight'); progress('hunter'); G.hits = 0; G.state = 'flee'; G.t = 1; Sound.flee(); } return;
      }
      if (g.kind === 'animal') {
        const s = g.o, kind = ANIMALS[s.kind]; s.hp -= t0.hurt; s.hurt = .25; s.state = 'run'; s.t = 3; s.a = Math.atan2(s.x - P.x, s.z - P.z); Sound.hit(); Sound.call(s.kind);
        if (s.hp < .01) { if (s.kind === 'deer') earn('deer'); s.dead = .01; if (kind.wool) drop('wool', s.x, s.z, kind.wool); drop('raw', s.x + .5, s.z + .3, kind.meat); }
      } else if (g.kind === 'tree') {
        g.o.hits += 1 / (t0.chop || HAND.chop); Sound.chop(); if (G.state === 'away' && isNight()) G.t -= 1.5;   // she hears it
        if (g.o.hits > .99) fell(g.o);
      } else if (g.o.slots?.some(Boolean)) { Sound.hit(); hint('Take everything out of the chest first.', 2.5); }
      else { g.o.hits = (g.o.hits || 0) + 1; Sound.hit(); if (g.o.hits > 2) { remove(g.o); give(g.o.kind, 1); } }
    }
    function fell(x) {
      x.cut = x.block.off = true; x.cutDay = day; x.stump = W.stumpAt(x); Sound.fall();
      const a = Math.atan2(x.position.x - P.x, x.position.z - P.z); falling.push({ t: x, age: 0, axis: new T.Vector3(Math.cos(a), 0, -Math.sin(a)) });
      give('wood', 4); hint('The tree gave you 4 wood.', 2);
    }
    function give(id, n) { const left = Bag.add(id, n); if (left) { drop(id === 'axe' || !W.canDrop(id) ? 'pack' : id, P.x, P.z, left).kind = id; hint('Your inventory is full.', 2); } drawHotbar(); }

    // ---------- placing things ----------
    function put(kind, x, z, a, inside, slots) {
      const spots = kind === 'bed' ? [[0, .5], [0, -.5]] : [[0, 0]];
      const blocks = spots.map(([, l]) => ({ x: x + Math.sin(a) * l, z: z + Math.cos(a) * l, r: kind === 'bed' ? .5 : .62, h: kind === 'bed' ? .6 : 1, inside })); W.solids.push(...blocks);
      const o = { kind, x, z, a, inside, blocks, mesh: W.furniture(kind, x, z, a, inside) }; if (kind === 'chest') o.slots = cleanSlots(slots, 27); placed.push(o); return o;
    }
    function remove(o) { W.scene.remove(o.mesh); placed = placed.filter(p => p !== o); o.blocks.forEach(b => W.solids.splice(W.solids.indexOf(b), 1)); if (home && dist(home.bx, home.bz, o.x, o.z) < .1) home = null; }
    function place() {
      const kind = held().id, a = P.a, far = kind === 'bed' ? 2 : 1.5, x = P.x + Math.sin(a) * far, z = P.z + Math.cos(a) * far;
      const ends = kind === 'bed' ? [.6, 0, -.6] : [0], pts = ends.map(l => [x + Math.sin(a) * l, z + Math.cos(a) * l]);
      const clear = pts.every(([px, pz]) => (P.inside ? Math.abs(px) < ROOM.x - .5 && Math.abs(pz) < ROOM.z - .5 && dist(px, pz, ROOM.door.x, ROOM.door.z) > 1.2
        : Math.hypot(px, pz) > 1.9 && !changed(px, pz) && dist(px, pz, W.door.x, W.door.z) > 1.8 && Math.abs(px) < HALF - 1 && Math.abs(pz) < HALF - 1)
        && !W.solids.some(s => !s.off && !!s.inside === P.inside && dist(s.x, s.z, px, pz) < s.r + .5));
      if (!clear) { hint('No room for that here. Face flat, open ground.', 2.5); return; }
      put(kind, x, z, a, P.inside); Bag.take(kind); drawHotbar(); Sound.place();
      if (kind === 'bed' && tut < 0) hint(`${USE} on the bed to sleep when it is dark.`, 3.5);
    }

    function placeBlock() {               // dirt and stone go on the square you aim at; under your feet it lifts you up
      const c = cellAhead(), kind = held().id, h = land.height(c.x + .5, c.z + .5);
      if (!c.ok || h >= land.MAX_BUILD || animals.some(s => !s.dead && cellOf(s.x) === c.x && cellOf(s.z) === c.z)) { hint(h >= land.MAX_BUILD ? 'That is as high as you can build.' : 'You can\'t build here.', 2); return; }
      land.add(c.x, c.z, kind); Bag.take(kind); if (c.under) P.y = Math.max(P.y, h + 1); drawHotbar(); Sound.place();
    }

    // ---------- using things ----------
    function toggleLight() { if (battery <= 0) { hint('The flashlight is dead. Use a battery from your inventory.', 2.5); return; } light = !light; Sound.click(); }
    const nearFire = () => !P.inside && Math.hypot(P.x, P.z) < 2.9;
    const nearDoor = () => P.inside ? dist(P.x, P.z, ROOM.door.x, ROOM.door.z) < 1.4 : dist(P.x, P.z, W.door.x, W.door.z) < 1.7;
    const safeRadius = () => fuel > 0 ? 4 + fuel * .025 : 0;
    const atFire = () => !P.inside && Math.hypot(P.x, P.z) < safeRadius();
    const nearAxe = () => !gotAxe && !P.inside && dist(P.x, P.z, W.AXE.x, W.AXE.z) < 1.8;
    const nearSpot = () => W.spots.find((s, i) => !looted.has(i) && s.inside === P.inside && dist(P.x, P.z, s.x, s.z) < s.reach);
    // with a block in your hand you have to face the furniture, so you can also build next to it
    const nearPlaced = face => placed.filter(o => o.inside === P.inside && (!face || (Math.sin(cam.yaw) * (o.x - P.x) + Math.cos(cam.yaw) * (o.z - P.z)) / (dist(P.x, P.z, o.x, o.z) || 1) > .6) && dist(P.x, P.z, o.x, o.z) < (o.kind === 'bed' ? 2.1 : 1.9)).sort((a, b) => dist(P.x, P.z, a.x, a.z) - (a.kind === 'bed' ? .8 : 0) - dist(P.x, P.z, b.x, b.z) + (b.kind === 'bed' ? .8 : 0))[0];
    const oldBed = () => P.inside && dist(P.x, P.z, ROOM.bed.x, ROOM.bed.z) < 2.3;

    function choices() {                  // what "use" does right now: [label, action]
      const h = held()?.id, block = ITEMS[h]?.block && !P.inside, o = nearPlaced(block);
      if (nearDoor()) return [P.inside ? 'go outside' : 'hide in the cabin', useDoor];
      if (tut < 0 && !P.inside && !rested && ready('ada') && G.state !== 'peace' && dist(P.x, P.z, graves.x, graves.z) < 3.2) return ["leave Ada's things at the grave", layToRest];
      const who = nearPerson(); if (who) return [`trade with the ${TRADERS[who.job].name.toLowerCase()}`, () => talk(who)];
      if (ITEMS[h]?.place) return [`place the ${ITEMS[h].name.toLowerCase()}`, place];
      if (nearFire() && h === 'raw') return ['cook the meat', cook];
      if (ITEMS[h]?.heal && health < 100) return [`eat the ${ITEMS[h].name.toLowerCase()}`, () => eat(h)];
      if (h === 'battery' && battery < .95) return ['put in the battery', charge];
      if (o?.kind === 'chest') return ['open the chest', () => openBag(2, o)];
      if (o) return o.kind === 'table' ? ['craft', () => openBag(3)] : ['sleep', () => sleep(o)];
      if (nearAxe()) return ['take the axe', () => { gotAxe = true; give('axe', 1); const i = Bag.slots.findIndex(s => s?.id === 'axe'); if (i >= 0 && i < 9) select(i); Sound.pickup(); if (tut < 0) hint(`${HIT} next to a tree to chop it.`, 4); }];
      if (nearFire() && Bag.count('wood') && fuel < 95) return ['put wood on the fire', feed];
      const s = nearSpot(); if (s) return [`search ${s.name}`, () => { act = { target: s, t: 0, beat: 0 }; P.a = Math.atan2(s.x - P.x, s.z - P.z); }];
      if (block && cellAhead().ok) return [h === 'plank' ? 'place the planks' : h === 'wood' ? 'place the wood' : `place the ${h} block`, placeBlock];
      if (tut < 0 && !P.inside && ready('truck') && dist(P.x, P.z, truck.x, truck.z) < 3) return ['start the truck', driveAway];
      if (oldBed()) return ['look at the bed', () => hint('The mattress is rotten. You need to craft your own bed.', 3)];
      return null;
    }
    function use() { if (act || bagOpen) return; choices()?.[1](); }
    function feed() { Bag.take('wood'); fuel = Math.min(100, fuel + LOG_FUEL); Sound.feed(); drawHotbar(); }
    function cook() { Bag.take('raw'); give('cooked', 1); progress('cook'); Sound.feed(); hint('Cooked meat heals much more.', 2); }
    function charge() { Bag.take('battery'); battery = Math.min(1, battery + .6); Sound.click(); drawHotbar(); }
    function eat(id) { Bag.take(id); health = Math.min(100, health + ITEMS[id].heal); Sound.eat(); drawHotbar(); }
    function quickEat() { const id = ['cooked', 'food', 'raw'].find(i => Bag.count(i)); if (!id) hint('You have no food. Hunt animals, or search cars and tents.', 2.5); else if (health >= 100) hint('You are not hurt. Save the food.', 2); else eat(id); }
    function useDoor() {
      if (P.inside) { leave(); return; }
      if (candle < .15) { hint('Too dark inside. The candle needs time.', 2.5); return; }
      Object.assign(P, { inside: true, x: 2.6, z: 1, y: 0, vy: 0, a: -Math.PI / 2 }); cam.yaw = -Math.PI / 2 - .5; cam.pitch = .2; cam.d = 2; Sound.door(); knockT = 2.5; peeked = false;
      if (day === 1 && tut < 0) hint('She cannot come in while the candle burns.');
    }
    function leave(forced) {
      const a = W.zones[6].a; Object.assign(P, { inside: false, x: W.door.x, z: W.door.z, y: 0, vy: 0, a }); cam.yaw = a + Math.PI; cam.d = 3; act = null; W.peek.visible = false; Sound.door();
      if (forced) { hint('The candle is out. The door swings open.', 4); Sound.shriek(); appear(15); }
    }
    function searchTick(dt) {
      if (!act) return; if (moving) { act = null; return; }
      act.t += dt; act.beat += dt; if (act.beat > .3) { act.beat = 0; Sound.rustle(); }
      if (act.t < SEARCH_SECONDS) return;
      const s = act.target; act = null; looted.add(W.spots.indexOf(s)); let extra = '';
      for (const p in QUEST_OF) if (tut < 0 && !found.has(p) && STORY_QUESTS[QUEST_OF[p]].parts[p].spot === s.name) {
        if (p !== 'doll') find(p); else if (Bag.take('rope')) { find(p); drawHotbar(); } else extra = ' Something is stuck far down the well. A rope would reach it.';
      }
      const id = s.always || ['food', 'battery', 'wood', 'wool', 'food', ''][Math.random() * 6 | 0]; if (!id) { if (hintT < 6) hint('Nothing here.' + extra, extra ? 5 : 2.5); return; }
      const n = id === 'wood' ? 2 : 1; give(id, n); Sound.pickup(); if (hintT < 6) hint(`You found ${{ food: 'a can of food', battery: 'a battery', wood: '2 dry logs', wool: 'some wool' }[id]}.${extra}`, extra ? 6 : 3);
    }

    // ---------- sleeping ----------
    function sleep(bed) {
      if (!isNight()) { hint('You can only sleep at night.', 2.5); return; }
      if (G.state !== 'away' && G.state !== 'flee' && (P.inside || dist(P.x, P.z, G.x, G.z) < 16)) { hint('You can\'t sleep now. She is near.', 2.5); return; }
      fireKept = false; home = { x: P.x, z: P.z, inside: P.inside, bx: bed.x, bz: bed.z };
      const guarded = P.inside || fuel > 0 && Math.hypot(bed.x, bed.z) < 10; wakeUp = tut < 0 && !rested && !guarded && Math.random() < .35;
      mode = 'sleep'; sleepT = 0; light = false; release(); W.sleeper = bed; Sound.sleep(); Sound.ghostNear(0); $('prompt').textContent = '';
    }
    function sleepTick(dt) {
      sleepT += dt; $('fade').style.opacity = clamp(sleepT / 1.6, 0, 1); if (sleepT < 2.4) return;
      $('fade').style.opacity = 0; W.sleeper = null; mode = 'play';
      if (wakeUp) { t = Math.min(t + 5, CYCLE - 8); appear(6); Sound.shriek(); hint('Something touched your face. Beds are safer in the cabin or by a lit fire.', 5); return; }
      fuel = Math.max(0, fuel - 25); health = Math.min(100, health + 30); if (tut >= 0) { t = 5; Sound.dawn(); G.state = 'away'; return; } earn('bed'); nextDay();
    }

    // ---------- ghost ----------
    function appear(far) {
      for (let i = 0; i < 30; i++) {
        const a = rand(0, 6.283); G.x = P.x + Math.sin(a) * far; G.z = P.z + Math.cos(a) * far;
        if (Math.abs(G.x) < HALF && Math.abs(G.z) < HALF && Math.hypot(G.x, G.z) > safeRadius() + 3) break;
      }
      G.state = 'stalk'; G.t = 7; G.burn = 0; G.hits = 0; Sound.moan();
    }
    function vanish(extra = 0) { G.state = 'away'; G.t = rules.ghostRest + rand(0, 5) + extra; }
    function showScare(len) { if (!$('jump').checked) return; const c = $('scare'); W.paintFace(c.getContext('2d'), 96, true); c.hidden = false; scareT = len; Sound.scare(); }
    function touched() {
      if (tut >= 0) { hurtFx = .6; Sound.shriek(); vanish(); return; }
      closeBag(true); hurtFx = 1; showScare(.75); if (!$('jump').checked) Sound.shriek();
      act = null; health = Math.max(0, health - rules.damage); if (!health) { die(); return; }
      vanish(4); hint('She hurt you. Eat something to heal.', 4);
    }
    const facing = () => { const d = dist(G.x, G.z, P.x, P.z) || 1; return (Math.sin(P.a) * (G.x - P.x) + Math.cos(P.a) * (G.z - P.z)) / d; };
    const fade = (to, dt) => { G.alpha += (to - G.alpha) * Math.min(1, dt * 5); };
    function ghostTick(dt) {
      const far = P.inside ? 99 : dist(P.x, P.z, G.x, G.z); let want = 0; G.t -= dt;
      if (G.state === 'away') { if (isNight() && !rested && G.t <= 0) { if (P.inside) { G.x = W.door.x; G.z = W.door.z; G.state = 'wait'; G.t = 6; } else appear(rand(13, 17)); } }
      else if (G.state === 'watch') { want = .4; G.a = Math.atan2(P.x - G.x, P.z - G.z); if (G.t <= 0 || far < 13) { G.state = 'away'; G.t = 99; } }
      else if (G.state === 'peace') { want = G.t > 2 ? .9 : 0; if (G.t <= 0) { G.state = 'away'; G.t = 99; rested = true; ending('rest'); } }
      else if (G.state === 'flee') { want = .5; G.x -= Math.sin(G.a) * 9 * dt; G.z -= Math.cos(G.a) * 9 * dt; if (G.t <= 0) vanish(4); }
      else {
        const guarded = P.inside || atFire();
        if (guarded && G.state !== 'wait') { G.state = 'wait'; G.t = rand(4, 7); }
        if (!guarded && G.state === 'wait') { G.state = 'chase'; G.t = 9; }
        const tx = P.inside ? W.door.x : P.x, tz = P.inside ? W.door.z : P.z, dx = tx - G.x, dz = tz - G.z, d = Math.hypot(dx, dz) || 1;
        G.a = Math.atan2(dx, dz); let v = G.state === 'chase' ? rules.ghostSpeed : rules.ghostSpeed * .5; want = G.state === 'stalk' ? .55 : .92;
        if (G.state === 'stalk' && (d < 9 || G.t <= 0)) { G.state = 'chase'; G.t = 11 + Math.min(day, 8); Sound.shriek(); }
        if (G.state === 'chase' && G.t <= 0) vanish();
        if (G.state === 'wait') { if (P.inside && d < 1.5) v = 0; if (G.t <= 0) vanish(2); }
        if (light && !P.inside && far < 9.5 && facing() > .82) {        // the flashlight hurts her
          G.burn += dt; v *= .3; want = .5 + Math.random() * .5; if (G.burn > rules.burn) { earn('light'); progress('hunter'); G.state = 'flee'; G.t = 1; Sound.flee(); fade(want, dt); return; }
        } else G.burn = Math.max(0, G.burn - dt * .5);
        G.x += dx / d * v * dt; G.z += dz / d * v * dt;
        const f = Math.hypot(G.x, G.z), keep = safeRadius() + 1;        // the fire keeps her out
        if (f < keep && fuel > 0) { G.x *= keep / (f || 1); G.z *= keep / (f || 1); }
        if (!P.inside && dist(P.x, P.z, G.x, G.z) < .95) touched();
      }
      fade(want, dt);
    }

    // ---------- player ----------
    // height of the ground under the player's feet, checked at four corners
    const floorAt = (x, z) => P.inside ? 0 : Math.max(land.height(x - .24, z - .24), land.height(x + .24, z - .24), land.height(x - .24, z + .24), land.height(x + .24, z + .24));
    function walkTo(x, z) { if (floorAt(x, P.z) <= P.y + .05) P.x = x; if (floorAt(P.x, z) <= P.y + .05) P.z = z; }
    function playerTick(dt) {
      let mx = stick.x, my = stick.y;
      if (bagOpen) mx = my = 0; else for (const k in MOVE) if (keys[k]) { mx += MOVE[k][0]; my += MOVE[k][1]; }
      const lookX = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), lookY = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
      if (!bagOpen && (lookX || lookY)) turn(lookX * dt * 900, lookY * dt * 500);
      const len = Math.hypot(mx, my), going = moving = len > .15;
      const wantRun = running = (keys.ShiftLeft || keys.ShiftRight || stick.run) && going && !tired;
      stamina = clamp(stamina + (wantRun ? -dt / 5 : dt / 8), 0, 1); if (stamina === 0) tired = true; if (stamina > .35) tired = false;
      const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw); let want = null;
      if (going) {
        const x = (fx * my - fz * mx) / len, z = (fz * my + fx * mx) / len, v = (wantRun ? RUN : tired ? WALK * .85 : WALK) * Math.min(1, len);
        walkTo(P.x + x * v * dt, P.z + z * v * dt); want = Math.atan2(x, z);
        walkT += dt * v * 2.6; if (P.y <= floorAt(P.x, P.z)) stepT -= dt * v; if (stepT <= 0) { stepT = 1.6; Sound.step(wantRun); }
      }
      const floor = floorAt(P.x, P.z), stood = P.y <= floor + .001;
      if (stood && !bagOpen && (keys.Space || stick.jump)) { P.vy = JUMP; Sound.jump(); act = null; jumped = true; }
      P.vy -= GRAVITY * dt; P.y += P.vy * dt; if (P.y <= floor) { P.y = floor; P.vy = 0; }
      if (light && !bagOpen || hitting || swing > 0) want = cam.yaw;    // aim where you look
      if (want !== null && !act) P.a += Math.atan2(Math.sin(want - P.a), Math.cos(want - P.a)) * Math.min(1, dt * 14);

      if (hitting && swing <= 0 && !act && !bagOpen) { swing = SWING; struck = false; }
      if (swing > 0) { swing -= dt; if (!struck && swing < SWING * .45) { struck = true; strike(); } }

      const sw = going ? Math.sin(walkT) * (wantRun ? .95 : .6) : 0, h = held()?.id;
      W.legL.rotation.x = sw; W.legR.rotation.x = -sw; W.armL.rotation.x = act ? -1 - Math.sin(act.t * 14) * .25 : light ? -1.35 : -sw;
      W.armR.rotation.x = swing > 0 ? -2.4 + Math.sin((1 - swing / SWING) * Math.PI) * 1.8 : act ? -1 + Math.sin(act.t * 14) * .25 : h ? -.45 + sw * .5 : sw;

      for (const s of W.solids) { if (s.off || !!s.inside !== P.inside || P.y > (s.h || 9)) continue; const dx = P.x - s.x, dz = P.z - s.z, d = Math.hypot(dx, dz), r = s.r + .32; if (d < r && d > 0) walkTo(s.x + dx / d * r, s.z + dz / d * r); }
      if (P.inside) {
        P.x = clamp(P.x, .4 - ROOM.x, ROOM.x - .4); P.z = clamp(P.z, .4 - ROOM.z, ROOM.z - .4);
        return;
      }
      P.x = clamp(P.x, 1 - HALF, HALF - 1); P.z = clamp(P.z, 1 - HALF, HALF - 1);
      for (const i of items) if (dist(i.x, i.z, P.x, P.z) < 1.25) {
        const left = Bag.add(i.kind, i.n); if (left === i.n) { if (hintT <= 0) hint('Your inventory is full.', 2); continue; }
        i.n = left; Sound.pickup(); drawHotbar(); if (!left) { W.scene.remove(i.mesh); i.gone = true; }
        if (hintT <= 0) hint(ITEMS[i.kind].name, 1.2);
      }
      items = items.filter(i => !i.gone);
      for (const o of piles) if (dist(o.x, o.z, P.x, P.z) < 1.3) {
        o.slots = o.slots.map(s => { const n = Bag.add(s.id, s.n); return n ? { id: s.id, n } : null; }).filter(Boolean);
        drawHotbar(); if (!o.slots.length) { W.scene.remove(o.mesh); Sound.pickup(); hint('You got your things back.', 3); }
      }
      piles = piles.filter(o => o.slots.length);
    }

    function tick(dt) {
      const before = t; t += dt;
      if (G.state === 'peace') t = Math.min(t, CYCLE - 1);
      if (t >= CYCLE) { if (fireKept) progress('fire'); nextDay(); if (mode !== 'play') return; }
      if (tut < 0) {
        if (before < DAY - 25 && t >= DAY - 25) hint('The sun is going down. Get wood on the fire, or get to bed.', 5);
        if (before < DAY && t >= DAY) { G.state = 'away'; G.t = rand(5, 9); fireKept = fuel > 0; if (!rested) Sound.moan(); save(); }
        if (!rested && !watched && day > 1 && t > 70 && t < 130 && !P.inside && G.state === 'away') { watched = true; appear(20); G.state = 'watch'; G.t = 5; }
      }
      playerTick(dt); searchTick(dt); animalTick(dt); villageTick(dt);
      if (light) { battery = Math.max(0, battery - dt / 45); if (!battery) { light = false; Sound.click(); hint('The flashlight died. Hold a battery and use it.', 3); } }
      if (fuel <= 0) fireKept = false;
      const was = fuel; fuel = Math.max(0, fuel - (isNight() ? rules.fireBurn : .15) * dt);
      if (was > 22 && fuel <= 22) hint('The campfire is dying.', 4); if (was > 0 && fuel === 0) hint('The fire is out. Bring wood to light it again.', 5);
      if (P.inside && isNight() && !rested) { candle = Math.max(0, candle - dt / CANDLE_SECONDS); if (!candle) leave(true); } else candle = Math.min(1, candle + dt / 50);
      if (atFire() && health < FIRE_HEALS_TO) health = Math.min(FIRE_HEALS_TO, health + dt * 2);
      ghostTick(dt); if (tut >= 0) tutorialTick(dt); if (mode !== 'play') return;

      if (P.inside && G.state === 'wait') { knockT -= dt; if (knockT <= 0) { knockT = 4; Sound.knock(); if (!peeked && day > 1 && $('jump').checked) { peeked = true; W.peek.visible = true; Sound.shriek(); setTimeout(() => { W.peek.visible = false; }, 900); } } }
      eventT -= dt; if (eventT <= 0 && G.state === 'away' && (isNight() || day > 1)) { eventT = rand(14, 26); rested || Math.random() < .6 ? Sound.twig() : Sound.moan(); }
      const gd = P.inside ? (G.state === 'wait' ? 6 : 99) : dist(P.x, P.z, G.x, G.z), near = ['away', 'watch', 'peace'].includes(G.state) ? 0 : clamp(1 - gd / 14, 0, 1);
      fear += (near - fear) * Math.min(1, dt * 3); Sound.ghostNear(near); heartT -= dt; if (near > .1 && heartT <= 0) { heartT = 1.1 - near * .6; Sound.heart(); }
      hintT -= dt; if (hintT <= 0) $('hint').textContent = '';
      checkAwards(); if (tut < 0) questTick(); hud();
      if (adaNext) { adaNext = false; playScene('ada', () => { hint('On the back of the photograph: Ada Pine, 1931.', 5); play(); }); }
    }

    // ---------- on-screen info ----------
    const bar = (id, v) => { const b = $(id); b.querySelector('b').style.width = Math.round(clamp(v, 0, 1) * 100) + '%'; b.classList.toggle('low', v < .22); };
    const fillSlot = (b, s) => {
      const key = s ? s.id + s.n : ''; if (b.dataset.k === key) return; b.dataset.k = key; b.replaceChildren(); b.title = s ? ITEMS[s.id].name : ''; b.setAttribute('aria-label', s ? `${s.n} ${ITEMS[s.id].name}` : 'Empty slot');
      if (s) { const i = new Image(); i.src = ITEMS[s.id].icon; i.alt = ''; i.draggable = false; b.append(i); if (s.n > 1) { const n = document.createElement('span'); n.textContent = s.n; b.append(n); } }
    };
    const newSlot = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'slot'; b.tabIndex = -1; fillSlot(b, null); return b; };
    const hot = Array.from({ length: 9 }, (_, i) => { const b = newSlot(); b.addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'play') select(i); }); return b; }); $('hotbar').append(...hot);
    function drawHotbar() { hot.forEach((b, i) => { fillSlot(b, Bag.slots[i]); b.classList.toggle('on', i === sel); }); }
    function select(i) { sel = i; act = null; drawHotbar(); const h = held(); if (h && tut < 0) hint(ITEMS[h.id].name, 1.2); }
    const mapG = $('map').getContext('2d');
    function hud() {
      $('clock').textContent = tut >= 0 ? 'Tutorial' : `Day ${day}, ${clockText(t)}`;
      bar('b-fire', fuel / 100); bar('b-candle', candle); $('b-candle').hidden = !P.inside && candle === 1; bar('b-run', stamina); bar('b-bat', battery); bar('b-health', health / 100);
      const c = choices(), g = target(), txt = [];
      if (c) txt.push(`${USE}: ${c[0]}`); if (g && !(g.kind === 'placed' && c)) txt.push(`${HIT}: ${{ tree: 'chop', animal: `hit the ${g.o.kind}`, ghost: 'fight her off', placed: 'pick it up', cell: g.kind === 'cell' && { stone: 'mine the stone', wood: 'break the wood', plank: 'break the planks' }[land.top(g.o.x, g.o.z)] || 'dig the dirt' }[g.kind]}`);
      prompt = bagOpen ? '' : act ? `Searching ${act.target.name}…` : txt.join('   '); if ($('prompt').textContent !== prompt) $('prompt').textContent = prompt;
      const prog = act ? act.t / SEARCH_SECONDS : g?.kind === 'tree' && g.o.hits > 0 ? g.o.hits : g?.kind === 'cell' && digging?.key === g.o.x + ',' + g.o.z + ',' + land.height(g.o.x, g.o.z) ? digging.hp : 0; $('act').hidden = !prog; $('act').firstElementChild.style.width = Math.min(100, prog * 100) + '%';
      drawMap(mapG, false); if (!$('atlas').hidden) drawMap(bigG, true);
    }
    const bigG = $('bigmap').getContext('2d');
    function toggleMap(on = $('atlas').hidden) { $('atlas').hidden = !on; }
    $('map').addEventListener('click', () => mode === 'play' && toggleMap()); $('atlas').addEventListener('click', () => toggleMap(false));
    function drawMap(m, big) {            // the same drawing for the small map and the large one
      m.setTransform(big ? 10 : 1, 0, 0, big ? 10 : 1, 0, 0);
      // the large map shows the whole world, the small one shows the part around you
      const px = P.inside ? W.door.x : P.x, pz = P.inside ? W.door.z : P.z, room = HALF - INNER, mx = big ? 0 : clamp(px, -room, room), mz = big ? 0 : clamp(pz, -room, room), span = big ? HALF : INNER, unit = big ? .7 : 1;
      const snap = v => big ? v : v | 0, ax = v => snap(40 + (v - mx) / span * 37), az = v => snap(40 + (v - mz) / span * 37), dot = (x, z, size, c) => { m.fillStyle = c; const s = big ? size * .5 : size; m.fillRect(snap(ax(x) - s / 2), snap(az(z) - s / 2), s, s); };
      m.fillStyle = '#19231f'; m.fillRect(0, 0, 80, 80); m.fillStyle = '#2f4237';
      for (const x of W.trees) if (!x.cut && Math.abs(x.position.x) < HALF && Math.abs(x.position.z) < HALF) m.fillRect(ax(x.position.x), az(x.position.z), unit, unit);
      for (const [k, c] of land.cells) { const [x, z] = k.split(',').map(Number), top = c.s[c.s.length - 1]; m.fillStyle = { wood: '#8a6540', plank: '#c4935a', dirt: '#7f5e40', stone: '#a0a5a7' }[top] || '#0b1010'; m.fillRect(ax(x), az(z), unit, unit); }
      for (const l of W.landmarks) if (l.name === 'Village') { for (const h of W.houses) dot(h.x - Math.sin(h.a) * 3, h.z - Math.cos(h.a) * 3, 5, '#d08a5a'); } else dot(l.x, l.z, l.name === 'Cabin' ? 6 : 3, l.name === 'Cabin' ? '#ffd48a' : W.spots.some((s, i) => !looted.has(i) && !s.inside && dist(s.x, s.z, l.x, l.z) < 1) ? '#d9c25a' : '#77827c');
      for (const s of animals) dot(s.x, s.z, 2, { sheep: '#ffffff', cow: '#a5714c', pig: '#e8a49b', chicken: '#e8d9a0', deer: '#c08a55' }[s.kind]);
      for (const p of people) if (!p.indoors) dot(p.x, p.z, 2, '#5fe08f');
      for (const o of placed) if (!o.inside) dot(o.x, o.z, 3, { bed: '#e0584a', chest: '#ffb14a' }[o.kind] || '#b98a55');
      for (const o of piles) { dot(o.x, o.z, 6, '#000'); dot(o.x, o.z, 4, '#ffe27a'); }
      const showX = !found.has('locket') && tut < 0; if (showX) { const x = ax(redX.x + .5), z = az(redX.z + .5); m.fillStyle = '#ff5a48'; for (const [a, b] of [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) m.fillRect(x + a * unit, z + b * unit, unit, unit); }
      dot(0, 0, 5, fuel > 0 ? '#ff8b3d' : '#5b4a40');
      if (!big) { dot(px, pz, 4, '#ffffff'); if (!P.inside) dot(px + Math.sin(cam.yaw) * 3.2, pz + Math.cos(cam.yaw) * 3.2, 2, '#ffffff'); return; }
      m.save(); m.translate(ax(px), az(pz)); m.rotate(-cam.yaw); m.fillStyle = '#fff'; m.strokeStyle = '#000'; m.lineWidth = .4; m.beginPath(); m.moveTo(0, 2.4); m.lineTo(1.5, -1.5); m.lineTo(0, -.7); m.lineTo(-1.5, -1.5); m.closePath(); m.fill(); m.stroke(); m.restore();
      m.setTransform(1, 0, 0, 1, 0, 0); m.font = '26px VT323, monospace'; m.textAlign = 'center'; m.lineWidth = 5; m.strokeStyle = '#0a1016'; m.lineJoin = 'round';
      const label = (s, x, z, c = '#dfe3d6', dy = 32) => { const X = clamp(ax(x) * 10, 50, 750), Z = az(z) * 10 + dy; m.strokeText(s, X, Z); m.fillStyle = c; m.fillText(s, X, Z); };
      for (const l of W.landmarks) label(l.name, l.x, l.z); label('Campfire', 0, 0, '#ffb27a');
      for (const o of placed) if (!o.inside && o.kind !== 'table') label(o.kind === 'bed' ? 'Bed' : 'Chest', o.x, o.z, '#ffc08f', 28); for (const o of piles) label('Your things', o.x, o.z, '#ffe27a');
      label('You', px, pz, '#ffffff', -24); m.textAlign = 'left'; m.fillStyle = '#b9c2ba'; m.fillText(touchy ? 'Tap to close' : 'M to close', 14, 786);
    }

    // ---------- inventory and crafting ----------
    let size = 2, grid = Array(9).fill(null), cur = null, crafted = '', chest = null;
    const bagSlots = Array.from({ length: 36 }, (_, i) => { const b = newSlot(); (i < 9 ? $('bar') : $('main')).append(b); return b; });
    const gridSlots = Array.from({ length: 9 }, () => { const b = newSlot(); $('grid').append(b); return b; });
    const chestSlots = Array.from({ length: 27 }, () => { const b = newSlot(); $('store').append(b); return b; });
    const wire = (b, list, i) => {
      b.tabIndex = 0;
      b.addEventListener('click', e => e.shiftKey ? quickMove(list(), i) : clickSlot(list(), i, false));
      b.addEventListener('contextmenu', e => { e.preventDefault(); clickSlot(list(), i, true); });
    };
    bagSlots.forEach((b, i) => wire(b, () => Bag.slots, i)); gridSlots.forEach((b, i) => wire(b, () => grid, i)); chestSlots.forEach((b, i) => wire(b, () => chest.slots, i));
    function clickSlot(list, i, one) {    // left click moves a stack, right click splits it
      const s = list[i];
      if (!cur) { if (!s) return; const k = one ? Math.ceil(s.n / 2) : s.n; cur = { id: s.id, n: k }; s.n -= k; if (!s.n) list[i] = null; }
      else if (!s || s.id === cur.id) { const k = Math.min(one ? 1 : cur.n, ITEMS[cur.id].max - (s?.n || 0)); if (s) s.n += k; else list[i] = { id: cur.id, n: k }; cur.n -= k; if (!cur.n) cur = null; }
      else { list[i] = cur; cur = s; }
      drawBag();
    }
    function shift(from, i, to, a, b) {   // move a stack: first onto stacks of the same item, then into an empty slot
      const s = from[i];
      for (let j = a; j < b && s.n; j++) if (to[j]?.id === s.id) { const k = Math.min(s.n, ITEMS[s.id].max - to[j].n); to[j].n += k; s.n -= k; }
      const j = to.findIndex((x, n) => !x && n >= a && n < b); if (s.n && j >= 0) { to[j] = { ...s }; s.n = 0; } if (!s.n) from[i] = null;
    }
    function quickMove(list, i) {
      const s = list[i]; if (!s) return;
      if (list === grid || chest && list === chest.slots) { const n = Bag.add(s.id, s.n); list[i] = n ? { id: s.id, n } : null; }
      else if (chest) shift(list, i, chest.slots, 0, 27);
      else { const [a, b] = i < 9 ? [9, 36] : [0, 9]; shift(list, i, list, a, b); }
      drawBag();
    }
    const recipeNow = () => matchRecipe(grid.slice(0, size * size).map(s => s?.id || null), size);
    function craft(all) {
      let r = recipeNow(), made = 0;
      while (r) {
        if (Bag.slots.every(s => s && (s.id !== r.id || s.n + r.n > ITEMS[r.id].max))) { note('Your inventory is full.'); break; }
        for (let i = 0; i < 9; i++) if (grid[i] && !--grid[i].n) grid[i] = null;
        Bag.add(r.id, r.n); made += r.n; crafted = r.id; const next = recipeNow(); if (!all || next !== r) break;
      }
      if (made) { Sound.craft(); note(`Made ${made} ${ITEMS[crafted].name.toLowerCase()}.`); } drawBag();
    }
    $('result').addEventListener('click', e => craft(e.shiftKey));
    function emptyGrid() { grid.forEach((s, i) => { if (s) { grid[i] = null; give(s.id, s.n); } }); }
    const needs = r => { const n = {}; for (const ch of r.pattern.join('')) if (LETTERS[ch]) n[LETTERS[ch]] = (n[LETTERS[ch]] || 0) + 1; return n; };
    const tooBig = r => r.pattern.length > size || r.pattern[0].length > size;
    function layOut(r) {                  // a recipe button puts the items in the grid for you
      if (cur) { give(cur.id, cur.n); cur = null; }
      if (recipeNow() !== r) emptyGrid();
      const n = needs(r), missing = Object.keys(n).filter(id => Bag.count(id) < n[id]);
      if (tooBig(r)) note(`A ${ITEMS[r.id].name.toLowerCase()} needs a crafting table. Place one, then use it.`);
      else if (missing.length) note(`You need ${Object.keys(n).map(id => `${n[id]} ${ITEMS[id].name.toLowerCase()}`).join(' and ')}.`);
      else { r.pattern.forEach((line, y) => [...line].forEach((ch, x) => { const id = LETTERS[ch], i = y * size + x; if (id && Bag.take(id)) grid[i] = { id, n: (grid[i]?.n || 0) + 1 }; })); note(`${touchy ? 'Tap' : 'Click'} the result to make it.`); }
      drawBag();
    }
    const recipeButtons = RECIPES.map(r => { const b = document.createElement('button'), i = new Image(); b.type = 'button'; i.src = ITEMS[r.id].icon; i.alt = ''; b.append(i, ITEMS[r.id].name); b.onclick = () => layOut(r); $('recipes').append(b); return b; });
    const note = s => { $('bagnote').textContent = s; };
    function drawBag() {
      bagSlots.forEach((b, i) => fillSlot(b, Bag.slots[i])); gridSlots.forEach((b, i) => { b.hidden = i >= size * size; fillSlot(b, grid[i]); });
      if (chest) chestSlots.forEach((b, i) => fillSlot(b, chest.slots[i]));
      if (trader) drawTrades();
      const r = recipeNow(); fillSlot($('result'), r && { id: r.id, n: r.n });
      recipeButtons.forEach((b, i) => { const n = needs(RECIPES[i]); b.classList.toggle('no', tooBig(RECIPES[i]) || Object.keys(n).some(id => Bag.count(id) < n[id])); });
      const c = $('cursor'); c.hidden = !cur; c.replaceChildren(); if (cur) { const i = new Image(); i.src = ITEMS[cur.id].icon; i.alt = ''; c.append(i); if (cur.n > 1) { const s = document.createElement('span'); s.textContent = cur.n; c.append(s); } }
      drawHotbar();
    }
    for (const ev of ['pointermove', 'pointerdown']) $('bag').addEventListener(ev, e => { $('cursor').style.transform = `translate(${e.clientX - 21}px,${e.clientY - 21}px)`; });
    $('bagclose').onclick = () => closeBag(); $('bag').addEventListener('pointerdown', e => { if (e.target === $('bag')) closeBag(); });
    function openBag(n, box = null, who = null) {
      if (mode !== 'play' || bagOpen) return; toggleMap(false); chest = box; trader = who; $('store').hidden = !chest; $('trade').hidden = !who; $('grid').hidden = $('arrow').hidden = $('result').hidden = !!who; $('craft').hidden = !!chest; $('recipes').hidden = !!(chest || who); if (chest) Sound.door(); size = n; bagOpen = true; act = null; release(); letGo();
      $('bagtitle').textContent = who ? TRADERS[who.job].name : chest ? 'Chest' : n === 3 ? 'Crafting table' : 'Inventory'; $('grid').style.setProperty('--n', n); $('bag').hidden = false; $('touch').hidden = true; note('Pick a recipe, or move items into the grid yourself.'); drawBag();
    }
    function closeBag(quiet) {
      if (!bagOpen) return; if (cur) { const c = cur; cur = null; give(c.id, c.n); } emptyGrid(); drawBag(); $('bag').hidden = $('cursor').hidden = true; bagOpen = false; chest = trader = null;
      if (!quiet) { $('touch').hidden = !touchy; document.activeElement?.blur(); grab(); }
    }

    // ---------- tutorial ----------
    const LESSONS = [
      { text: () => touchy ? 'Drag on the screen to look around.' : 'Move the mouse to look around. If nothing happens, click the game first.', done: () => lookedAround > 1.2, start: () => { lookedAround = 0; } },
      { text: () => touchy ? 'Walk with the stick. Hold Run to go faster.' : 'Walk with WASD. Hold Shift to run.', done: dt => (tutN += moving ? dt * (running ? 2 : 1) : 0) > 1.6 },
      { text: () => `${touchy ? 'Tap Jump' : 'Press Space'} to jump.`, start: () => { jumped = false; }, done: () => jumped },
      { text: () => `Go to the chopping block by the fire. ${USE} to take the axe.`, done: () => gotAxe },
      { text: () => `Hold the axe, walk up to a tree and hold ${HIT.toLowerCase()} to chop it down.`, done: () => W.trees.some(x => x.cut) },
      { text: () => `Go back to the campfire and ${USE.toLowerCase()} to put wood on it. She can't enter the firelight.`, start: () => { fuel = 45; }, done: () => fuel > 55 },
      { text: () => `Press ${BAG} to open your inventory. Make planks from wood, then a crafting table from 4 planks.`, start: () => { if (Bag.count('wood') < 3) give('wood', 3); }, done: () => Bag.count('table') || placed.some(o => o.kind === 'table') },
      { text: () => `Close the inventory. Choose the crafting table ${touchy ? 'by tapping it' : 'with the number keys or wheel'}, face open ground and ${USE.toLowerCase()} to place it.`, done: () => placed.some(o => o.kind === 'table') },
      { text: () => `${USE} on the table and make a pickaxe. It needs 3 planks and 2 sticks, and sticks come from planks.`, start: () => { if (Bag.count('wood') < 2) give('wood', 2); }, done: () => Bag.count('pick') },
      { text: () => `Hold the pickaxe away from the fire and hold ${HIT.toLowerCase()} to dig. Look down to dig under your feet. Dirt comes first, then stone.`, done: () => Bag.count('stone') },
      { text: () => `You need 3 wool. Hit the sheep with your axe, then walk over what they drop. Stuck in a hole? Dig the wall beside you and jump up, like stairs.`, sheep: true, start: () => { [[-7, 5], [8, 1], [-5, 8], [9, -6]].forEach(p => addAnimal('sheep', ...p)); }, done: () => Bag.count('wool') >= 3 || Bag.count('bed') },
      { text: () => `${USE} on the crafting table. A bed needs 3 wool and 3 planks.`, start: () => { if (Bag.count('plank') < 3 && !Bag.count('wood')) give('wood', 1); }, done: () => Bag.count('bed') || placed.some(o => o.kind === 'bed') },
      { text: () => 'Place the bed near the campfire, the same way as the table.', done: () => placed.some(o => o.kind === 'bed') },
      { text: () => `Night! ${touchy ? 'Tap Light' : 'Press F'} for the flashlight, look at her, and hold the light on her until she flees.`, start: () => { battery = 1; }, night: true, ghost: true, done: () => G.state === 'flee' },
      { text: () => `Now ${USE.toLowerCase()} on your bed to sleep until morning. If you have no bed, hide in the cabin, the big yellow square on the map.`, night: true, done: () => !isNight() },
    ];
    function tutorial() { reset(); clearAnimals(); rules = { ...RULES(1), ghostSpeed: 2 }; tut = -1; nextLesson(); play(); }
    function nextLesson() {
      tut++; tutN = 0;
      if (tut >= LESSONS.length) { mode = 'card'; Sound.ghostNear(0); menu('You are ready', `Days are long and nights are short, but she only comes at night. Eat with ${touchy ? 'Use' : 'Q'} when you are hurt, and cook meat at the fire so it heals more. Swords can drive her off, and stone tools are better than wooden ones.`, [['New game', () => readSave() ? title() : newGame()], ['Main menu', title]]); return; }
      const l = LESSONS[tut]; t = l.night ? DAY + 5 : 60; l.start?.(); $('lesson').textContent = l.text();
    }
    function tutorialTick(dt) {
      const l = LESSONS[tut]; health = 100; fuel = Math.max(fuel, 35); candle = Math.max(candle, .2); battery = Math.max(battery, .3);
      if (l.done(dt)) { Sound.pickup(); nextLesson(); return; }
      t = l.night ? DAY + 5 : 60; if (G.state === 'away') { if (l.ghost) appear(11); else G.t = 99; }
      if (l.sheep && !animals.length && Bag.count('wool') + items.filter(i => i.kind === 'wool').length < 3) addAnimal('sheep', 8, 1);
    }

    // ---------- drawing ----------
    const eye = new T.Vector3(), pivot = new T.Vector3(), sunC = new T.Color('#fff0d0'), moonC = new T.Color('#9dbbe8'), flat = new T.Vector3();
    function aimCamera(dt) {
      if (mode === 'title' || mode === 'quit') { const c = W.zones[12].cam; camera.position.set(c.x + (calm ? 0 : Math.sin(clock * .25) * .7), c.y - 3.4, c.z); camera.lookAt(camera.aspect > 1 ? -3 : 0, 1.9, 0); return; }
      const ox = P.inside ? ROOM_X : 0, fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), side = P.y < -.5 ? 0 : .45;
      pivot.set(P.x - fz * side, P.y + 1.75, P.z + fx * side);          // just over the shoulder
      if (P.inside) { pivot.x = clamp(pivot.x, .35 - ROOM.x, ROOM.x - .35); pivot.z = clamp(pivot.z, .35 - ROOM.z, ROOM.z - .35); pivot.y = Math.min(pivot.y, ROOM.h - .5); }
      const blocked = (x, y, z) => P.inside ? Math.abs(x) > ROOM.x - .25 || Math.abs(z) > ROOM.z - .25 || y > ROOM.h - .4 || y < .2
        : y < land.height(x, z) + .3 || y < land.height(x + .2, z) + .2 || y < land.height(x, z + .2) + .2 || W.solids.some(s => s.tall && !s.off && dist(s.x, s.z, x, z) < s.r + .25);
      const reach = p => { const c = Math.cos(p), q = Math.sin(p); for (let k = .4; k <= 4.6; k += .2) if (blocked(pivot.x - fx * c * k, pivot.y + q * k, pivot.z - fz * c * k)) return Math.max(.4, k - .25); return 4.6; };
      let lift = cam.pitch, d = reach(lift);
      if (!P.inside && P.y < -.5) for (let p = cam.pitch; p < 1.5 && d < 3; p += .1) { const r = reach(p); if (r > d) { d = r; lift = p; } }     // in a hole, look from above
      cam.lift += (lift - cam.lift) * Math.min(1, dt * (lift === cam.pitch && Math.abs(lift - cam.lift) < .3 ? 30 : 7)); d = Math.min(d, reach(cam.lift));
      cam.d += (d - cam.d) * (d < cam.d ? 1 : Math.min(1, dt * 4));
      const cp = Math.cos(cam.lift), sp = Math.sin(cam.lift);
      eye.set(pivot.x + ox - fx * cp * cam.d, pivot.y + sp * cam.d, pivot.z - fz * cp * cam.d);
      camera.position.copy(eye); camera.lookAt(eye.x + fx * cp, eye.y - sp * .95 + .02, eye.z + fz * cp);
      if (!calm && fear > .5) camera.rotation.z += Math.sin(clock * 31) * .006 * fear;
    }
    function draw(dt) {
      clock += dt; const ox = P.inside ? ROOM_X : 0, L = daylight(), playing = mode !== 'title';
      const bed = mode === 'sleep' && W.sleeper;
      if (bed) { W.player.position.set(bed.x + ox - Math.sin(bed.a) * .9, .75, bed.z - Math.cos(bed.a) * .9); W.player.rotation.set(-Math.PI / 2, bed.a + Math.PI, 0); }
      else { W.player.position.set(P.x + ox, P.y, P.z); W.player.rotation.set(0, P.a, 0); }
      W.shadow.position.y = .03 + (bed ? 0 : Math.min(0, floorAt(P.x, P.z) - P.y)); W.shadow.visible = !bed; W.rebuildGround();
      const aim = mode === 'play' && !P.inside && !bagOpen && (tool().dirt || ITEMS[held()?.id]?.block) ? cellAhead() : null;
      W.marker.visible = !!aim?.ok; if (aim) W.marker.position.set(aim.x + .5, land.height(aim.x + .5, aim.z + .5) + .04, aim.z + .5);
      aimCamera(dt); W.player.visible = cam.d > 1.1 || !playing;
      const h = playing ? held()?.id : null; W.heldAxe.visible = h === 'axe'; W.hold(h && h !== 'axe' ? h : null);
      for (const p of people) { p.mesh.visible = !p.indoors; p.mesh.position.set(p.x, land.height(p.x, p.z), p.z); p.mesh.rotation.y = p.a; p.mesh.legs.forEach((l, i) => { l.rotation.x = p.moving ? Math.sin(p.walk + i * Math.PI) * .6 : 0; }); }
      for (const x of W.trees) x.visible = !x.gone && dist(x.position.x, x.position.z, camera.position.x, camera.position.z) < 80 && !(playing && camera.position.y > 2.7 && dist(x.position.x, x.position.z, camera.position.x, camera.position.z) < 2.3);

      for (const f of falling) { f.age += dt; const k = Math.min(1, f.age / .9); f.t.quaternion.setFromAxisAngle(f.axis, k * k * 1.5).multiply(f.t.yaw); if (f.age > 1.8 && f.t.cut) f.t.gone = true; }
      falling = falling.filter(f => f.age <= 1.8);
      for (const s of animals) { s.mesh.position.set(s.x, land.height(s.x, s.z), s.z); s.mesh.rotation.set(0, s.a, s.dead ? Math.min(1, s.dead * 4) * 1.5 : 0); s.mesh.hurt(s.hurt > 0 || !!s.dead); s.mesh.legs.forEach((l, i) => { l.rotation.x = s.state === 'graze' ? 0 : Math.sin(s.walk + (i % 3 ? 3 : 0)) * .6; }); }
      W.stuckAxe.visible = !gotAxe; W.redX.visible = !found.has('locket') && tut < 0; W.redX.position.set(redX.x + .5, land.height(redX.x + .5, redX.z + .5), redX.z + .5); W.redX.glint.scale.setScalar(.3 + Math.max(0, Math.sin(clock * 3)) * .5);
      W.spots.forEach((s, i) => { s.glint.visible = !looted.has(i) && playing; s.glint.scale.setScalar(.25 + Math.max(0, Math.sin(clock * 3 + i)) * .5); });
      for (const i of [...items, ...piles]) { i.mesh.position.y = land.height(i.x, i.z); i.mesh.glint.scale.setScalar(.15 + Math.max(0, Math.sin(clock * 2.6 + i.x)) * .5); i.mesh.glint.position.y = 1; }

      flameT -= dt; if (flameT <= 0) {
        flameT = .09; W.drawFlame(); const f = fuel / 100; if (f > 0 && mode === 'play' && !P.inside && Math.random() < .5) Sound.crackle(clamp(1 - Math.hypot(P.x, P.z) / 14, 0, 1));
        W.fireLight.intensity = f > 0 ? (.8 + f * 1.7) * rand(.88, 1.08) * (1 - L * .75) : 0; W.candleLight.intensity = P.inside ? (.25 + candle * .42) * rand(.92, 1.06) * (1 - L * .4) : 0;
      }
      W.flame.visible = fuel > 0; W.flame.scale.setScalar(.45 + fuel / 100 * .85); W.fireLight.distance = 10 + fuel * .11; W.glow.visible = candle > .15 && L < .6;

      const on = light ? (battery < .15 || fear > .75) && Math.random() < .2 ? .2 : 1 : 0; W.torch.visible = !!light;
      W.beam.intensity = 2.6 * on * (1 - L * .7); W.beamCone.visible = on > .5 && L < .7; W.beam.position.set(P.x + ox, P.y + 1.35, P.z); W.beam.target.position.set(P.x + ox + Math.sin(P.a) * 6, P.y + .5, P.z + Math.cos(P.a) * 6);
      W.aura.position.set(P.x + ox - Math.sin(cam.yaw) * .8, P.y + 2.6, P.z - Math.cos(cam.yaw) * .8); W.aura.intensity = .5 * (1 - L);

      if (G.state === 'pose') { G.alpha = .75; G.a = Math.atan2(camera.position.x - G.x, camera.position.z - G.z); }
      W.ghost.visible = G.alpha > .03; G.y += ((dist(G.x, G.z, P.x, P.z) < 4 && !P.inside && playing ? P.y : Math.max(0, land.height(G.x, G.z))) - G.y) * Math.min(1, dt * 3); W.ghost.position.set(G.x, G.y + .15 + Math.sin(clock * 2.3) * .12, G.z); W.ghost.rotation.y = G.a;
      W.ghostMat.opacity = W.faceMat.opacity = G.alpha; W.ghostLight.position.set(G.x, 1.8, G.z); W.ghostLight.intensity = G.alpha * 1.1 * (1 - L);

      // daylight, and a square sun and moon that cross the sky
      W.scene.fog.color.lerpColors(W.fogNight, W.fogDay, L); W.scene.fog.density = P.inside ? .01 : mode === 'title' ? .03 : .04 - L * .017;
      W.sky.intensity = P.inside ? .5 + L * .15 : .62 + L * .45; W.moon.intensity = P.inside ? .12 : .42 + L * .5;     // no sun through the cabin roof
      W.moon.color.lerpColors(moonC, sunC, L); W.lamps.visible = L < .6;
      const sky = (disc, k) => { const a = clamp(k, 0, 1) * Math.PI; flat.set(Math.cos(a) * 45, 6 + Math.sin(a) * 34, -32); disc.position.copy(camera.position).add(flat); disc.lookAt(camera.position); };
      W.sunDisc.visible = !isNight() && !P.inside; W.moonDisc.visible = isNight() && !P.inside; sky(W.sunDisc, t / DAY); sky(W.moonDisc, (t - DAY) / NIGHT);
      if (!P.inside && playing) { const d = isNight() ? W.moonDisc : W.sunDisc; W.moon.position.copy(d.position).sub(camera.position); } else W.moon.position.set(-20, 30, 12);

      hurtFx = Math.max(health < 35 && mode === 'play' ? .35 : 0, hurtFx - dt * .8);
      post.time.value = clock % 100; post.fear.value = calm ? 0 : mode === 'play' ? fear : 0; post.hurt.value = hurtFx; post.day.value = L;
      if (scareT > 0) { scareT -= dt; const c = $('scare'); if (!calm) c.style.transform = `scale(${1.1 + (.75 - scareT) * .7}) translate(${rand(-2, 2)}%,${rand(-2, 2)}%)`; if (scareT <= 0) c.hidden = true; }
      showPicture();
    }
    function showPicture() { renderer.setRenderTarget(W.target); renderer.render(W.scene, camera); renderer.setRenderTarget(null); renderer.render(W.postScene, camera); }
    function resize() {
      const w = $('stage').clientWidth || 640, h = $('stage').clientHeight || 480, k = +$('res').value / Math.min(w, h), lw = Math.round(Math.min(w * k, 1000)), lh = Math.round(Math.min(h * k, 1000));
      renderer.setSize(lw, lh, false); W.target.setSize(lw, lh); post.size.value.set(lw, lh);
      if ($('wobble').checked) W.snap.value.set(lw / 2.4, lh / 2.4); else W.snap.value.set(4000, 4000);
      camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe($('stage')); loadSettings(); resize();

    let last = performance.now();
    function frame(now) { const dt = clamp((now - last) / 1000, 0, .05); last = now; if (mode === 'play') tick(dt); else if (mode === 'sleep') sleepTick(dt); if (mode === 'scene') drawScene(dt); else if (mode !== 'quit') draw(dt); requestAnimationFrame(frame); }

    window.claude?.hot?.snapshot?.(() => (tut < 0 && (mode === 'play' || mode === 'pause') ? { save: snapshot() } : {}));
    const boot = d => { if (d?.save) store.set('save', JSON.stringify(d.save)); title(); requestAnimationFrame(frame); };
    window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);

    // Handy for testing from the browser console: game.set({ t: 178 }), Bag.add('wool', 3)
    window.game = { P, G, cam, camera, step: tick, drawHotbar, get animals() { return animals; }, get items() { return items; }, get quests() { return { found: [...found], side, rested, deaths, seen: [...seen] }; }, redX, skip: skipScene, next: nextShot, scene: playScene, seek: v => { film.s = v; }, get film() { return film && { i: film.i, s: film.s }; }, get earned() { return [...earned]; }, land, cell: cellAhead, get people() { return people; }, get sold() { return sold; }, get placed() { return placed; }, get piles() { return piles; }, get info() { return { mode, tut, day, survived, t, fuel, candle, battery, stamina, health, light, gotAxe, home, sel, isNight: isNight(), bag: Bag.slots.filter(Boolean).map(s => s.n + ' ' + s.id).join(', ') }; },
      set(o) { if ('t' in o) t = o.t; if ('fuel' in o) fuel = o.fuel; if ('candle' in o) candle = o.candle; if ('battery' in o) battery = o.battery; if ('health' in o) health = o.health; if ('light' in o) light = o.light; if ('survived' in o) survived = o.survived; } };
  }
}

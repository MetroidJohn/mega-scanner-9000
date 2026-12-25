// Makes the treasure chest of the gold show, js/trick-gold.js: models it with three.js, takes its pictures in the headless browser, and puts them side by side into two files.
// All of it is modelled here, nothing is taken from elsewhere. three.js is only needed for this, the app has nothing of it.
//
//   cd tools/chest && npm install --prefix render three sharp      once; playwright has to be there, too
//   node tools/chest/render.mjs front       img/chest-front.webp: the shut chest in all its poses, and its front wall alone, which is in front of the card. A good minute
//   node tools/chest/render.mjs back        img/chest-back.webp: the treasure, coins and gems, and the lid in all its positions, which are behind the card
//       [--samples 28] [--quality 55]      how many exposures for each picture, and how small the file. What has not changed is not taken again: render/out keeps it
//   node tools/chest/render.mjs look a.png 0 12,-10,4,.7,2,1 ...        a few quick pictures to look at, each pose as in SHEETS, without the layer
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright'), sharp = createRequire(path.join(HERE, 'render/x.js'))('sharp');

// The two files. SIZE: how large a picture of the whole chest would be, in px, 3 for each on the screen. box: the part of it that is kept, left, top, width and height, from the point on
// which the chest stands; the same numbers, divided by 3, are in css/trick-gold.css. A pose: the layer, how many degrees the lid is open, the chest is turned and tilted, how swollen it is,
// how much fire is inside, and whether one sees light instead of the treasure (2: also through the cracks); then another left and top, and how much smaller, if it needs more room
const SIZE = 580, SHEETS = {
  front: { box: [-243, -372, 474, 474], cols: 3, poses: [['all', 0, 0, 0, 0, 0, 0], ['all', 12, -10, 4, .7, 2, 1], ['all', 20, 11, -4, 1.1, 2, 1], ['all', 28, 0, 0, .2, 1.6, 1], ['all', 8, 0, 0, 2.3, 2.6, 2, null, .92], ['front', 110, 0, 0, 0, .8, 0]] },
  back: { box: [-201, -468, 480, 342], cols: 4, poses: [['inside', 110, 0, 0, 0, .8, 0, [-228, -219]], ...[45, 72, 94, 103, 110, 116, 122].map(open => ['lid', open, 0, 0, 0, .8, 0])] },
};
const LOOT = { many: 6, size: 72, top: 252 };                                                              // four coins and two gems, in the free space below the treasure

// ---------- the model: this function runs in the browser ----------
function model(THREE) {
  const { PI, sin, cos, tan, abs, min, max, sqrt, round } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), rad = PI / 180;
  let seed = 7; const between = (a, b) => a + (b - a) * (seed = seed * 16807 % 2147483647) / 2147483647;   // chance, but the same every time

  // x to the right, y up, z to the front. The body is 2 wide, HIGH high and twice DEEP deep, the lid RY high, a wall SKIN thick. The hinge is at the upper edge in the back
  const HIGH = .98, DEEP = .72, RY = .66, SKIN = .11, MID = V(.02, 1.02, 0);
  let swell = 0;
  // The body is narrower at its feet and has a round belly. The lid is made flat, as (x, along the arc from the front to the back in radians, height over it), and rolled up; it is a little higher
  // in the middle. When the chest swells, both get rounder
  const belly = p => { const t = max(0, p.y / HIGH), s = .85 + .15 * t + (.075 + .1 * swell) * sin(PI * min(1, t)); return V(p.x * s, p.y, p.z * s); };
  const roll = p => V(p.x, sin(p.y) * (RY + p.z) * (1 + (.06 + .1 * swell) * (1 - p.x * p.x)), cos(p.y) * (DEEP + p.z));
  // What all is made of: a box with round edges. Its middle, half its size, the radius of the edges, what bends it afterwards, and in how many pieces its flat parts are divided for that
  function block([cx, cy, cz], [hx, hy, hz], r, bend = p => p, mid = 6) {
    r = min(r, hx, hy, hz); const bev = 4, n = 2 * bev + mid, g = new THREE.BoxGeometry(2, 2, 2, n, n, n), P = g.attributes.position, N = g.attributes.normal, half = [hx, hy, hz], C = [cx, cy, cz];
    const place = (u, h) => { const i = round((u + 1) / 2 * n), a = h - r; return i < bev ? -a - r * tan((bev - i) / bev * PI / 4) : i > n - bev ? a + r * tan((i - n + bev) / bev * PI / 4) : -a + 2 * a * (i - bev) / mid; };
    for (let i = 0; i < P.count; i++) {
      // From the nearest point of a smaller box, r away
      const p = [P.getX(i), P.getY(i), P.getZ(i)].map((u, k) => place(u, half[k])), core = p.map((v, k) => max(r - half[k], min(half[k] - r, v))), d = V(...p.map((v, k) => v - core[k])).normalize(), at = V(...core.map((v, k) => v + C[k])).addScaledVector(d, r);
      // Where the surface looks once it is bent: two short steps along it, bent as well
      const t1 = (abs(d.x) < .8 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(), t2 = d.clone().cross(t1), o = bend(at.clone()), step = t => bend(at.clone().addScaledVector(t, 1e-3)).sub(o), q = step(t1).cross(step(t2)).normalize();
      P.setXYZ(i, o.x, o.y, o.z); N.setXYZ(i, q.x, q.y, q.z);
    }
    return g;
  }

  // ---------- what it is made of ----------
  const plain = color => new THREE.MeshBasicMaterial({ color }), mat = (color, roughness, metalness, clearcoat, clearcoatRoughness, more) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness, ...more });
  // The fire inside throws no shadows. So that it does not shine on the planks from behind, these do not see it at all
  const wood = color => Object.assign(mat(color, .66, 0, .18, .3, { envMapIntensity: .5 }), { onBeforeCompile: f => { f.fragmentShader = f.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('NUM_POINT_LIGHTS > 0', '0 > 1')); } });
  const WOODS = ['#0f9161', '#0b7a53', '#14a26e'].map(wood), INNER = mat('#a85a14', .9, 0, 0, 0, { envMapIntensity: .1 }), GOLD = mat('#ff9f04', .4, .28, .6, .2), BRIGHT = mat('#ffcb38', .36, .25, .8, .16), COIN = mat('#ffae12', .4, .25, .5, .2, { emissive: '#ff8a00', emissiveIntensity: .2 });
  const GEMS = ['#ff2d4a', '#2a8cff', '#b04dff'].map(c => mat(c, .12, 0, 1, .05, { flatShading: true, emissive: c, emissiveIntensity: .25 })), GAP = plain('#04261b'), GROOVE = plain('#4d1c05'), KEYHOLE = plain('#240c02'), HEAP = plain('#c85a04');
  // As long as it is shut, one sees only light inside, white in the middle, also through the keyhole, and in the end through every gap
  const CRACK = plain(new THREE.Color(4, 2.6, .5)), LIGHT = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 p; void main() { gl_FragColor = vec4(mix(vec3(5., 4.4, 2.9), vec3(3., 1.55, .22), smoothstep(.25, 1.05, length(vec2(p.x, p.z * 1.35)))), 1.); }' });

  // ---------- the parts, each in its layer: front, inside, lid, or loot0 to loot5 ----------
  const world = new THREE.Scene(), chest = new THREE.Group(), hinge = new THREE.Group(), lid = new THREE.Group(), parts = [];
  hinge.position.set(0, HIGH, -DEEP); lid.position.z = DEEP; hinge.add(lid); chest.add(hinge); world.add(chest);
  function add(layer, material, ...geometries) { for (const g of geometries) { const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = !layer.startsWith('loot'); m.userData = { layer, material }; (layer === 'lid' ? lid : chest).add(m); parts.push(m); } }
  const ball = (r, at) => new THREE.SphereGeometry(r, 20, 14).translate(...at.toArray());

  function build() {
    seed = 7; for (const m of parts.splice(0)) { m.removeFromParent(); m.geometry.dispose(); }
    // Four walls of three planks each. The front, and the side that is turned to the viewer, are in front of the card
    const high = (HIGH - .02) / 3; add('front', GAP, block([0, HIGH / 2, DEEP - .08], [.96, HIGH / 2 - .03, .03], .02, belly), block([.92, HIGH / 2, 0], [.03, HIGH / 2 - .03, DEEP - .06], .02, belly));
    for (let i = 0; i < 3; i++) {
      const y = .01 + high * (i + .5), h = high / 2 - .012 - .009 * swell, wall = (z, r) => block([0, y, z * (DEEP - SKIN / 2)], [.99, h, SKIN / 2], r, belly), side = (x, r) => block([x * (1 - SKIN / 2), y, 0], [SKIN / 2, h, DEEP - .02], r, belly);
      add('front', WOODS[i * 2 % 3], wall(1, .05)); add('front', WOODS[(i * 2 + 1) % 3], side(1, .045)); add('inside', INNER, wall(-1, .03), side(-1, .03));
    }
    // Thick bands of gold with rivets, corners at the feet, and a frame around the mouth
    for (const x of [-.56, .56]) { add('front', GOLD, block([x, HIGH / 2 - .03, DEEP + .012], [.15, HIGH / 2 - .05, .075], .05, belly)); add('front', BRIGHT, ...[.17, .7].map(y => ball(.058, belly(V(x, y, DEEP + .075))))); }
    add('front', GOLD, block([1.012, HIGH / 2 - .03, 0], [.075, HIGH / 2 - .05, .15], .05, belly), ...[[-1, 1], [1, 1], [1, -1]].map(([x, z]) => block([x * .87, .13, z * (DEEP - .13)], [.2, .18, .2], .11, belly)));
    const long = z => block([0, HIGH - .085, z * (DEEP - .035)], [1.06, .095, .1], .055, belly, 10), short = x => block([x * .985, HIGH - .085, 0], [.1, .095, DEEP + .04], .055, belly); add('front', GOLD, long(1), short(1)); add('inside', GOLD, long(-1), short(-1));

    // The lid: five planks, outside and inside, two bands, its two ends with a hoop each, and a frame below
    for (let i = 0; i < 5; i++) { const a = PI / 5 * (i + .5); add('lid', WOODS[(i * 2 + 1) % 3], block([0, a, SKIN / 2 - .02], [.98, PI / 10 - .018 - .012 * swell, SKIN / 2 + .02], .055, roll, 8)); add('lid', INNER, block([0, a, -.035], [.96, PI / 10 - .016, .025], .02, roll, 8)); }
    add('lid', GAP, block([0, PI / 2, .015], [.96, PI / 2 - .02, .012], .01, roll, 14)); add('lid', GROOVE, block([0, PI / 2, -.013], [.96, PI / 2 - .02, .003], .002, roll, 14));
    for (const x of [-.56, .56]) { add('lid', GOLD, block([x, PI / 2, .075], [.15, PI / 2 - .03, .085], .05, roll, 20)); add('lid', BRIGHT, ...[.62, 1.2, 1.78].map(a => ball(.058, roll(V(x, a, .165))))); }
    for (const x of [-.98, .98]) {
      const s = new THREE.Shape(); s.absellipse(0, 0, DEEP - .02, RY - .02, 0, PI);
      add('lid', GOLD, block([x, PI / 2, .05], [.085, PI / 2 - .02, .085], .05, roll, 20)); add('lid', x > 0 ? WOODS[0] : INNER, new THREE.ExtrudeGeometry(s, { depth: .06, bevelEnabled: false, curveSegments: 40 }).rotateY(PI / 2).translate(x - .03, .06, 0));
    }
    add('lid', GOLD, ...[-1, 1].flatMap(s => [block([0, .095, s * (DEEP - .02)], [1.1, .085, .13], .06, undefined, 10), block([s * 1.01, .095, 0], [.11, .085, DEEP + .08], .06)]));

    // The lock, much too large: a shield on a shield, and the hasp, which stays with the lid
    const shield = k => { const s = new THREE.Shape(), w = .34 * k, t = .3 * k, b = -.42 * k, r = .12 * k; s.moveTo(r - w, t); s.lineTo(w - r, t); s.quadraticCurveTo(w, t, w, t - r); s.lineTo(w, -.08 * k); s.quadraticCurveTo(w * .96, b * .72, 0, b); s.quadraticCurveTo(-w * .96, b * .72, -w, -.08 * k); s.lineTo(-w, t - r); s.quadraticCurveTo(-w, t, r - w, t); return s; };
    const solid = (shape, depth, bevel, z) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 24 }).translate(0, HIGH - .3, DEEP + z);
    const hole = new THREE.Shape(); hole.absarc(0, 0, .088, -PI * .3, PI * 1.3); hole.lineTo(-.085, -.215); hole.lineTo(.085, -.215);
    add('front', GOLD, solid(shield(1.12), .1, .05, .07)); add('front', GAP, solid(shield(.9), .04, .012, .16)); add('front', BRIGHT, solid(shield(.8), .06, .04, .21)); add('front', KEYHOLE, solid(hole, .02, 0, .305));
    add('lid', BRIGHT, block([0, .03, DEEP + .17], [.2, .19, .075], .07)); add('lid', GOLD, ball(.065, V(0, .1, DEEP + .245)));

    // The treasure: coins with a raised edge and a star like that of the sparks, their faces up and to the front, on a heap; and a few gems
    const heap = (x, z) => HIGH - .24 + .3 * max(0, 1 - (x / 1.05) ** 2) * max(0, 1 - (z / .85) ** 2), ground = new THREE.PlaneGeometry(1.8, 1.28, 30, 24).rotateX(-PI / 2), P = ground.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, heap(P.getX(i), P.getZ(i)) - .03); add('inside', HEAP, ground);
    const coin = new THREE.LatheGeometry([[0, -.046], [.17, -.046], [.188, -.032], [.188, .032], [.17, .046], [.14, .046], [.125, .026], [0, .026]].map(([x, y]) => new THREE.Vector2(x, y)), 28), s = new THREE.Shape(), r = .098; s.moveTo(0, r); for (const [a, b] of [[r, 0], [0, -r], [-r, 0], [0, r]]) s.quadraticCurveTo(0, 0, a, b);
    const star = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelThickness: .008, bevelSize: .012, bevelSegments: 2, curveSegments: 6 }).rotateX(-PI / 2).translate(0, .026, 0), money = (layer, turned) => { add(layer, COIN, turned(coin.clone())); add(layer, BRIGHT, turned(star.clone())); };
    for (let i = 0; i < 58; i++) { const x = between(-.82, .82), z = -.54 + 1.08 * (i + .5) / 58, a = between(0, 6), up = between(.02, .07), tip = between(.1, .95), lean = between(-.4, .4); money('inside', g => g.rotateY(a).rotateX(tip).rotateZ(lean).translate(x, heap(x, z) + up, z)); }
    const gem = (r, tip, lean, at) => [new THREE.CylinderGeometry(r * .62, r, r * .42, 8).translate(0, r * .21, 0), new THREE.ConeGeometry(r, r * .95, 8).rotateX(PI).translate(0, -r * .47, 0)].map(g => g.toNonIndexed().rotateX(tip).rotateZ(lean).translate(...at.toArray()));
    for (const [i, [x, z, r]] of [[-.42, .3, .15], [.5, .16, .16], [.12, -.3, .14], [-.62, -.22, .12]].entries()) add('inside', GEMS[i % 3], ...gem(r, .5 - i * .3, .4 - i * .35, V(x, heap(x, z) + .13, z)));
    // Some of it for the fountain, each alone in front of the camera
    for (const [i, [tip, lean]] of [[62, 18], [38, -30], [14, 25], [48, 60]].entries()) money('loot' + i, g => g.rotateY(.4 * i).rotateX(tip * rad).rotateZ(-lean * rad).rotateY(27 * rad).translate(...MID.toArray()));
    for (const i of [0, 1]) add('loot' + (4 + i), GEMS[i], ...gem(.17, .75, i ? -.35 : .3, MID));
  }

  // ---------- light and camera ----------
  // From the upper left, from the sky, and strong from behind for a rim of light. They throw shadows; and the fire inside, which does not
  const KEY = V(-2.6, 4.2, 4.4), REAR = V(1.4, 3.4, -5.4), lamp = (color, power) => { const l = new THREE.DirectionalLight(color, power); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -1.8, near: .1, far: 14 }); l.shadow.bias = -.0006; l.shadow.normalBias = .018; l.target.position.set(0, .8, 0); world.add(l, l.target); return l; };
  const key = lamp('#fff0d8', 4.1), sky = lamp('#c8e6ff', 1), rear = lamp('#fff3cf', 16), fire = [-.55, .55].map(x => { const l = new THREE.PointLight('#ffb93a', 1, 0, 2.2); l.position.set(x, HIGH + .16, -.15); chest.add(l); return l; }); world.add(new THREE.HemisphereLight('#9fc8ff', '#7a3a10', .18));
  const camera = new THREE.PerspectiveCamera(29, 1, .1, 40), side = 27 * rad, over = 25 * rad, far = 6.7; camera.position.set(sin(side) * cos(over) * far, MID.y + sin(over) * far, cos(side) * cos(over) * far); camera.lookAt(MID); camera.updateMatrixWorld();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor(0, 0); renderer.autoClear = false;
  // Something for the gold to mirror: a bright window on the upper left, a strip on the right, a pale ceiling, warm ground
  const room = new THREE.Scene(); room.background = new THREE.Color('#5a4a30');
  for (const [color, power, at, size] of [['#ffffff', 9, [-5, 6, 5], [5, 4, 1]], ['#fff0c8', 5, [6, 3, 1], [.5, 6, 5]], ['#ffe0a0', 1.6, [0, 9, 0], [14, .5, 14]], ['#8a4a10', 1, [0, -4, 0], [16, .5, 16]]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), plain(new THREE.Color(color).multiplyScalar(power))); m.position.set(...at); room.add(m); }
  world.environment = new THREE.PMREMGenerator(renderer).fromScene(room, .05).texture; world.environmentIntensity = .34;

  // ---------- taking a picture ----------
  // Many exposures are added up. For each the lamps and the camera are moved a little: so shadows get soft, corners dark, and edges smooth
  const HIDES = new THREE.MeshBasicMaterial({ colorWrite: false }), GONE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), film = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), dark = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); dark.add(film);
  const develop = (fragmentShader, uniforms, blending) => new THREE.ShaderMaterial({ uniforms, depthTest: false, ...blending, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader }), one1 = THREE.OneFactor;
  const expose = develop('uniform sampler2D t; varying vec2 u; void main() { gl_FragColor = texture2D(t, u); }', { t: {} }, { blending: THREE.CustomBlending, blendSrc: one1, blendDst: one1, blendSrcAlpha: one1, blendDstAlpha: one1 });
  // What is very bright gets pale, the rest a little more contrast, and nothing burns out at once
  const print = develop(`uniform sampler2D t; uniform float n; varying vec2 u; void main() { vec4 c = texture2D(t, u) / n; if (c.a > .001) c.rgb /= c.a; vec3 x = c.rgb;
    float l = dot(x, vec3(.3, .55, .15)); x = mix(x, vec3(l * 1.1), .26 * smoothstep(.75, 2.4, l)); x = pow(x * (1. + x * .1) / (1. + x * .38), vec3(1.12)) * 1.12; x = mix(x, 1. - .25 * exp(-(x - .75) / .25), step(.75, x));
    x = mix(12.92 * x, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); gl_FragColor = vec4(clamp(x, 0., 1.) * c.a, c.a); }`, { t: {}, n: {} }, { blending: THREE.NoBlending });
  window.shoot = ({ pose: [layer, open = 0, turn = 0, tilt = 0, fat = 0, glow = 0, hot = 0, , small = 1], samples, size, crop: [left, top, w, h] }) => {
    if (!parts.length || fat !== swell) { swell = fat; build(); }
    chest.rotation.set(0, turn * rad, tilt * rad); chest.scale.setScalar(small); hinge.rotation.x = -open * rad; for (const l of fire) l.intensity = 4.2 * glow; renderer.setSize(w, h, false);
    // Only one layer is seen. The others throw their shadows; and hide what is behind them, if it is the lid that is seen: it is put on top of them later
    for (const m of parts) {
      const { layer: mine, material } = m.userData, own = layer === 'all' ? !mine.startsWith('loot') : mine === layer, treasure = mine === 'inside' && [COIN, BRIGHT, HEAP, ...GEMS].includes(material);
      m.material = !own ? layer === 'lid' && !mine.startsWith('loot') ? HIDES : GONE : hot && (treasure || material === KEYHOLE) ? LIGHT : hot > 1 && material === GAP ? CRACK : material; m.renderOrder = own ? 1 : 0;
    }
    const target = type => new THREE.WebGLRenderTarget(w, h, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), one = target(THREE.HalfFloatType), sum = target(THREE.FloatType), draw = (scene, by, to) => { renderer.setRenderTarget(to); renderer.render(scene, by); };
    const spread = (b, k) => { let f = 1 / b, r = 0; for (; k; k = Math.floor(k / b), f /= b) r += f * (k % b); return r - .5; }; renderer.setRenderTarget(sum); renderer.clear();
    for (let i = 0; i < samples; i++) {
      const s = (i + .5) / samples, a = i * 2.39996, r = .55 * sqrt(s), up = sqrt(1 - s * .93), out = sqrt(1 - up * up);
      key.position.copy(KEY).add(V(cos(a) * r, sin(a) * r, sin(a * 1.7) * .3)); rear.position.copy(REAR).add(V(sin(a * 1.3) * .5, cos(a * 1.3) * .5, 0)); sky.position.set(cos(a) * out * 6, .8 + up * 6, sin(a) * out * 6);
      camera.setViewOffset(size, size, left + spread(2, i + 1), top + spread(3, i + 1), w, h); renderer.setRenderTarget(one); renderer.clear(); draw(world, camera, one); film.material = expose; expose.uniforms.t.value = one.texture; draw(dark, flat, sum);
    }
    camera.clearViewOffset(); film.material = print; print.uniforms.t.value = sum.texture; print.uniforms.n.value = samples; renderer.setRenderTarget(null); renderer.clear(); draw(dark, flat, null); one.dispose(); sum.dispose(); return renderer.domElement.toDataURL('image/png');
  };
  // Where the middle of it, and the point on which it stands, are in the picture, in shares of it
  window.spots = [MID, V(0, 0, 0)].map(v => { const p = v.clone().project(camera); return [(p.x + 1) / 2, (1 - p.y) / 2]; });
}

// ---------- the browser ----------
const server = http.createServer((q, r) => {
  const f = new URL(q.url, 'http://x').pathname, send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
  if (f === '/') return send('text/html', `<!DOCTYPE html><script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script><script type="module">import * as THREE from 'three'; (${model})(THREE);</script>`);
  try { send('text/javascript', fs.readFileSync(path.join(HERE, 'render/node_modules', f))); } catch { r.writeHead(404); r.end(); }
});
await new Promise(ok => server.listen(0, ok));
const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', e => console.log('page:', e.message)); page.on('console', m => m.type() === 'error' && console.log('page:', m.text().slice(0, 400)));
await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.spots, null, { timeout: 20000 });
const [middle, feet] = (await page.evaluate(() => spots)).map(s => s.map(v => Math.round(v * SIZE)));
// A picture, with a dark line around what is there: the shape itself, moved a little in all directions, lies below it
async function shoot(pose, samples, size, crop, line) {
  const png = Buffer.from((await page.evaluate(o => shoot(o), { pose, samples, size, crop })).split(',')[1], 'base64'), { data, info: { width: w, height: h } } = await sharp(png).raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(data.length), near = [], R = Math.ceil(line + 1), INK = [16, 9, 4]; let cut = false;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const much = Math.min(1, line + .5 - Math.hypot(x, y)); if (much > 0) near.push([x, y, much]); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, a = data[i + 3] / 255; let ink = a; if (a < 1) for (const [dx, dy, much] of near) if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) ink = Math.max(ink, data[((y + dy) * w + x + dx) * 4 + 3] / 255 * much);
    const all = a + ink * (1 - a); if (!all) continue; if (!x || !y || x === w - 1 || y === h - 1) cut = true; for (let c = 0; c < 3; c++) out[i + c] = Math.round((data[i + c] * a + INK[c] * ink * (1 - a)) / all); out[i + 3] = Math.round(all * 255);
  }
  if (cut) console.log(`${JSON.stringify(pose)} is cut off at the edge`); return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
const [, , what, ...rest] = process.argv, option = (name, other) => rest.includes('--' + name) ? +rest[rest.indexOf('--' + name) + 1] : other;
if (SHEETS[what]) {
  const { box: [left, top, w, h], cols, poses } = SHEETS[what], samples = option('samples', 28), keep = path.join(HERE, 'render/out'), tiles = []; fs.mkdirSync(keep, { recursive: true });
  for (const [i, pose] of poses.entries()) {
    const file = path.join(keep, `${what}-${i}`), key = JSON.stringify([pose, samples, SHEETS[what].box, `${model}`]), [l, t] = pose[7] || [left, top];
    if (!fs.existsSync(file + '.txt') || fs.readFileSync(file + '.txt', 'utf8') !== key) { fs.writeFileSync(file + '.png', await shoot(pose, samples, SIZE, [feet[0] + l, feet[1] + t, w, h], 4.2)); fs.writeFileSync(file + '.txt', key); }
    tiles.push({ input: file + '.png', left: i % cols * w, top: Math.floor(i / cols) * h });
  }
  if (what === 'back') for (let i = 0; i < LOOT.many; i++) tiles.push({ input: await shoot(['loot' + i], samples, SIZE, [middle[0] - LOOT.size / 2, middle[1] - LOOT.size / 2, LOOT.size, LOOT.size], 3), left: i * LOOT.size, top: LOOT.top });
  const to = path.join(HERE, `../../img/chest-${what}.webp`), all = await sharp({ create: { width: cols * w, height: Math.ceil(poses.length / cols) * h, channels: 4, background: '#0000' } }).composite(tiles).png().toBuffer(); fs.mkdirSync(path.dirname(to), { recursive: true });
  const r = await sharp(all).webp({ quality: option('quality', 55), alphaQuality: 90, smartSubsample: true, effort: 6 }).toFile(to); console.log(`${to}: ${r.width} x ${r.height}, ${Math.round(r.size / 1024)} KB`);
} else if (what === 'look') {
  const [out, ...poses] = rest, size = 480, tiles = []; for (const [i, p] of poses.entries()) tiles.push({ input: await shoot(['all', ...p.split(',').map(Number)], 10, size, [0, 0, size, size], 3.6), left: i * size, top: 0 });
  await sharp({ create: { width: poses.length * size, height: size, channels: 3, background: '#2b1a10' } }).composite(tiles).toFile(out);
} else console.log('front, back or look?');
await browser.close(); server.close(); process.exit(0);

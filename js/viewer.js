/*
 * 3D models: rotating previews on the cards and the big viewer.
 * One WebGL renderer draws everything and is copied into plain 2D canvases,
 * so any number of cards costs a single WebGL context.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const Catalog = window.Catalog;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('pvCanvas');
const statusEl = document.getElementById('pvStatus');
const tools = document.getElementById('pvTools');

const T = {
  uk: { load: 'Завантаження моделі', temp: 'Тимчасова фігура: справжня модель скоро', secret: 'Доступ закрито', fail: 'Не вдалося завантажити модель', tri: 'трикутників' },
  en: { load: 'Loading model', temp: 'Stand-in shape: the real model is coming', secret: 'Access restricted', fail: 'Could not load the model', tri: 'triangles' }
};

/* ---------- renderer + scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();

// photo-studio surroundings: soft boxes that show up as reflections on the paint
(function studio() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: 0x1a2632, side: THREE.BackSide })));
  const box = (w, h, x, y, z, color, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(7, 3, 0, 7, 1, 0xffffff, 9);
  box(1.6, 6, 7, 2.5, 3, 0xfff1e0, 8);
  box(1.6, 6, -6, 2, 5, 0xe6f4ff, 5);
  box(8, 1, 0, 1.2, -8, 0x7fdfff, 7);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(s, 0.02).texture;
  scene.environmentIntensity = 0.65;
  pm.dispose();
})();
const key = new THREE.DirectionalLight(0xfff4e6, 2.1); key.position.set(1.6, 4, 2); scene.add(key);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.25, right: 1.25, top: 1.25, bottom: -1.25, near: 1, far: 8 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 4;
const rim = new THREE.DirectionalLight(0x7fdcff, 1.5); rim.position.set(-4, 1.5, -4); scene.add(rim);

// landing pad: a faint disc with range rings that catches the shadow
const pad = new THREE.Group(); scene.add(pad);
(function () {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d'), g = x.createRadialGradient(512, 512, 0, 512, 512, 512);
  g.addColorStop(0, 'rgba(120,165,195,.50)'); g.addColorStop(0.55, 'rgba(80,125,155,.24)'); g.addColorStop(1, 'rgba(60,100,130,0)');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  x.strokeStyle = 'rgba(150,215,245,.28)'; x.lineWidth = 2;
  [150, 290, 430].forEach(r => { x.beginPath(); x.arc(512, 512, r, 0, 7); x.stroke(); });
  for (let a = 0; a < 72; a++) {
    const t = a * Math.PI / 36, q = a % 6 ? 422 : 408;
    x.beginPath(); x.moveTo(512 + Math.cos(t) * q, 512 + Math.sin(t) * q); x.lineTo(512 + Math.cos(t) * 430, 512 + Math.sin(t) * 430); x.stroke();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const disc = new THREE.CircleGeometry(1.25, 64).rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  const shade = new THREE.Mesh(disc, new THREE.ShadowMaterial({ opacity: 0.62, transparent: true, depthWrite: false }));
  shade.receiveShadow = true; shade.position.y = 0.001; floor.renderOrder = -2; shade.renderOrder = -1;
  pad.add(floor, shade);
})();

const DIR = new THREE.Vector3(1.45, 0.72, 0.62).normalize();
const FOV = 32;
const mainCam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
const thumbCam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
function fitDistance(aspect) { return 0.97 / Math.sin(THREE.MathUtils.degToRad(FOV / 2)) / Math.min(1, aspect * 0.95); }

const controls = new OrbitControls(mainCam, canvas);
controls.enableZoom = false;          // the wheel flips screens; zoom is on the buttons
controls.enablePan = false;
controls.enableDamping = true;
controls.autoRotateSpeed = 1.6;
controls.autoRotate = !reduced;

/* ---------- stand-in shapes until the STL files arrive ---------- */
// NACA 00xx section, chord along x (nose at −x), thickness along z, span along y
function foil(chord, t, n = 18) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos(Math.PI * i / n)) / 2;
    const y = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    up.push([(x - 0.3) * chord, y * chord]); lo.unshift([(x - 0.3) * chord, -y * chord]);
  }
  return up.concat(lo.slice(1, -1));
}
function loft(sections) {             // [{ y, chord, x, z, t, vertical }]
  const rings = sections.map(s => foil(s.chord, s.t || 0.12).map(([a, b]) =>
    s.vertical ? [a + s.x, s.y + b, s.z] : [a + s.x, s.y, b + (s.z || 0)]));
  return skin(rings);
}
function skin(rings) {                // closed surface through a row of outlines
  const pos = [], n = rings[0].length;
  const tri = (...p) => p.forEach(v => pos.push(...v));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const a = rings[r][i], b = rings[r][(i + 1) % n], c = rings[r + 1][(i + 1) % n], d = rings[r + 1][i];
    tri(a, b, c); tri(a, c, d);
  }
  [rings[0], rings[rings.length - 1]].forEach(ring => { for (let i = 1; i < n - 1; i++) tri(ring[0], ring[i], ring[i + 1]); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function clean(g) {
  const o = g.index ? g.toNonIndexed() : g;
  Object.keys(o.attributes).forEach(k => { if (k !== 'position' && k !== 'normal' && !(k === 'color' && g.hasColors)) o.deleteAttribute(k); });
  return o;
}
function lathe(profile) {             // body of revolution along x
  const g = new THREE.LatheGeometry(profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-4), x)), 28);
  return g.rotateZ(Math.PI / 2).scale(-1, 1, 1);
}
function rotor(x, y, z, r) {
  const out = [new THREE.CylinderGeometry(r * 0.13, r * 0.16, r * 0.34, 20).rotateX(Math.PI / 2).translate(x, y, z)];
  for (const s of [1, -1]) out.push(new THREE.BoxGeometry(r, r * 0.13, r * 0.025).rotateX(0.22 * s).translate(s * r / 2, 0, 0).rotateZ(0.6).translate(x, y, z + r * 0.2));
  return out;
}
const SHAPES = {
  kite() {                            // tailless stealth outline for the restricted project, nose at −x
    // half-span station, leading edge, trailing edge, thickness
    const half = [[0, -2.4, 1.2, 0.115], [0.22, -1.8, 1.42, 0.12], [0.45, -1.2, 1.62, 0.1], [0.78, -0.38, 1.34, 0.075], [1.15, 0.05, 1.04, 0.06], [2, 1.02, 1.34, 0.05]];
    const row = half.slice(1).reverse().map(([y, ...r]) => [-y, ...r]).concat(half);
    return [loft(row.map(([y, le, te, t]) => ({ y, chord: te - le, x: le + 0.3 * (te - le), t })))];
  },
  vtol() {
    const p = [lathe([[-1.5, 0], [-1.42, 0.1], [-1.2, 0.18], [-0.8, 0.23], [0.1, 0.22], [0.8, 0.12], [1.3, 0.05], [1.34, 0]])];
    p.push(loft([{ y: -2.5, chord: 0.36, x: 0.08, z: 0.2 }, { y: -1.1, chord: 0.6, x: 0, z: 0.17 }, { y: 1.1, chord: 0.6, x: 0, z: 0.17 }, { y: 2.5, chord: 0.36, x: 0.08, z: 0.2 }]));
    for (const s of [1, -1]) {
      p.push(new THREE.CylinderGeometry(0.045, 0.045, 3, 14).rotateZ(Math.PI / 2).translate(0.35, s * 1.05, 0.12));
      p.push(loft([{ z: 0.12, y: s * 1.05, chord: 0.42, x: 1.68, vertical: true }, { z: 0.72, y: s * 1.05, chord: 0.26, x: 1.8, vertical: true }]));
      p.push(...rotor(-1, s * 1.05, 0.22, 0.5), ...rotor(1.05, s * 1.05, 0.22, 0.5));
    }
    p.push(loft([{ y: -1.05, chord: 0.32, x: 1.8, z: 0.7 }, { y: 1.05, chord: 0.32, x: 1.8, z: 0.7 }]));
    return p;
  },
  quad() {
    const p = [new THREE.CapsuleGeometry(0.3, 0.7, 8, 24).rotateZ(Math.PI / 2).scale(1, 1, 0.55)];
    p.push(new THREE.BoxGeometry(0.9, 0.34, 0.16).translate(0, 0, 0.2));
    p.push(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 24).rotateZ(Math.PI / 2).translate(-0.66, 0, -0.02));
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      const L = 1.35, a = Math.atan2(sy, sx);
      p.push(new THREE.BoxGeometry(L, 0.13, 0.07).translate(L / 2, 0, 0).rotateZ(a));
      p.push(...rotor(Math.cos(a) * L, Math.sin(a) * L, 0.1, 0.62));
      p.push(new THREE.CylinderGeometry(0.03, 0.02, 0.42, 10).rotateX(Math.PI / 2).translate(Math.cos(a) * L, Math.sin(a) * L, -0.2));
    }
    return p;
  }
};

/* ---------- geometry → model that can fly apart ---------- */
function addScatter(geo, perTriangle) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3), step = perTriangle ? 3 : 1;
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i += step) {
    v.randomDirection().multiplyScalar(0.4 + Math.random() * 1.6);
    for (let k = 0; k < step; k++) { a[(i + k) * 3] = v.x; a[(i + k) * 3 + 1] = v.y; a[(i + k) * 3 + 2] = v.z; }
  }
  geo.setAttribute('aRnd', new THREE.BufferAttribute(a, 3));
}
function patch(material, u) {
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 aRnd;\nuniform float uE;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aRnd * uE;');
  };
  return material;
}
function normalise(geo, rotate = [0, 0, 0]) {
  const r = rotate.map(THREE.MathUtils.degToRad);
  geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2])));
  geo.computeBoundingBox();
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2]));
  const size = geo.boundingBox.getSize(new THREE.Vector3()), c = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  geo.computeBoundingSphere();
  const k = 1 / geo.boundingSphere.radius;
  geo.scale(k, k, k);
  // file coordinates → scene coordinates, for propellers and lights
  const matrix = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(turn);
  return { size, matrix, k };
}

/* ---------- paint ---------- */
// Colours come from the STL itself; `finish` in projects.js says how each one shines:
// 'r,g,b' (0–31 as stored in the file) → [metalness, roughness, clear coat, glow]
function addFinish(geo, finish = {}) {
  const c = geo.attributes.color, n = c.count, a = new Float32Array(n * 4), q = new THREE.Color(), cache = {};
  for (let i = 0; i < n; i++) {
    q.fromBufferAttribute(c, i).convertLinearToSRGB();
    const id = [q.r, q.g, q.b].map(v => Math.round(v * 31)).join();
    a.set(cache[id] || (cache[id] = finish[id] || [0, 0.5, 0.35, 0]), i * 4);
  }
  geo.setAttribute('aFin', new THREE.BufferAttribute(a, 4));
}
function paint(u) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 aRnd;\nattribute vec4 aFin;\nuniform float uE;\nvarying vec4 vFin;\nvarying vec3 vObj;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = aFin; vObj = position;\ntransformed += aRnd * uE;');
    sh.fragmentShader = ('varying vec4 vFin;\nvarying vec3 vObj;\n' +
      'float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
      'float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }\n' +
      sh.fragmentShader)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat wear = ns(vObj * 9.) * .6 + ns(vObj * 34.) * .4;\ndiffuseColor.rgb *= .93 + .12 * wear;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFin.y + (wear - .5) * .16, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.x;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFin.w;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vFin.z;');
  };
  return m;
}

/* ---------- propellers and lights ---------- */
const carbon = new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, metalness: 0.1, roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
const alloy = new THREE.MeshStandardMaterial({ color: 0x8d969e, metalness: 0.95, roughness: 0.3 });
function bladeGeo(r, dir) {
  const S = [[0.07, 0.10, 34], [0.18, 0.17, 30], [0.34, 0.20, 22], [0.6, 0.165, 15], [0.85, 0.115, 11], [0.97, 0.07, 9], [1, 0.025, 8]];
  const rings = S.map(([y, ch, deg], i) => {
    const a = THREE.MathUtils.degToRad(deg), t = [0.34, 0.2, 0.13, 0.11, 0.1, 0.1, 0.1][i];
    return foil(ch * r, t, 12).map(([x, z]) => new THREE.Vector3((x * Math.cos(a) + z * Math.sin(a)) * dir, y * r, -x * Math.sin(a) + z * Math.cos(a)));
  });
  const pts = [], n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % n], c = rings[i + 1][(k + 1) % n], d = rings[i + 1][k];
    pts.push(a, b, c, a, c, d);
  }
  return toCreasedNormals(new THREE.BufferGeometry().setFromPoints(pts), 0.9);
}
function smear(r, dir, tip) {         // motion blur trailing behind each blade
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uR: { value: r }, uD: { value: dir }, uA: { value: 1 }, uTip: { value: new THREE.Color(tip) } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vP; uniform float uR, uD, uA; uniform vec3 uTip;\nvoid main(){ float q = length(vP) / uR; float a = mod((1.5707963 - atan(vP.y, vP.x)) * uD, 3.14159265) / 3.14159265;\n' +
      'float k = pow(1. - a, 2.2) * .32 + .04; float edge = smoothstep(.93, .94, q);\n' +
      'gl_FragColor = vec4(mix(vec3(.50, .56, .62), uTip, edge), k * (1. + edge * .25) * smoothstep(.1, .3, q) * smoothstep(1., .985, q) * uA); }'
  });
  return new THREE.Mesh(new THREE.CircleGeometry(r, 72), m);
}
// { at, r, thrust: [x,y,z], dir: ±1, motor: length (if the file has none), tip: colour }, all in file units
function propeller(o) {
  const g = new THREE.Group(), spin = new THREE.Group(), dir = o.dir || 1, tip = o.tip || '#dfe8ef';
  g.position.set(...o.at);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...(o.thrust || [0, 0, 1])).normalize());
  const add = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const blade = bladeGeo(o.r, dir);
  const tipMat = new THREE.MeshStandardMaterial({ color: tip, roughness: 0.45, side: THREE.DoubleSide });
  for (const half of [0, Math.PI]) {
    add(blade, carbon, spin).rotation.z = half;
    const band = add(bladeGeo(o.r, dir).applyMatrix4(new THREE.Matrix4().makeScale(1.04, 1, 1.25)), tipMat, spin);
    band.rotation.z = half;
    band.geometry = tipOnly(band.geometry, o.r * 0.9);
  }
  add(new THREE.CylinderGeometry(o.r * 0.095, o.r * 0.095, o.r * 0.1, 28).rotateX(Math.PI / 2), alloy, spin);
  if (o.motor) {                      // motor between the propeller and the body, spinner on the free end
    const L = o.motor, R = o.r * 0.15;
    add(new THREE.CylinderGeometry(R, R, L * 0.62, 36).rotateX(Math.PI / 2).translate(0, 0, L * 0.42), alloy, spin);
    for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(R * 0.22, R * 0.12, L * 0.4).translate(0, R, L * 0.42).rotateZ(i * Math.PI * 2 / 9), carbon, spin);
    add(new THREE.CylinderGeometry(R * 0.92, R * 0.92, L * 0.28, 36).rotateX(Math.PI / 2).translate(0, 0, L * 0.86), carbon, g);
    const sp = [[0, -o.r * 0.24], [R * 0.45, -o.r * 0.2], [R * 0.8, -o.r * 0.11], [R * 0.95, 0], [R * 0.95, o.r * 0.045]].map(p => new THREE.Vector2(...p));
    add(new THREE.LatheGeometry(sp, 36).rotateX(Math.PI / 2), tipMat, spin);
  }
  const blur = smear(o.r, dir, tip); spin.add(blur);
  g.add(spin);
  return { g, spin, blur, dir };
}
function tipOnly(geo, from) {         // keep the outer end of a blade
  const p = geo.attributes.position, out = [], v = [0, 1, 2].map(() => new THREE.Vector3());
  const cut = (a, b) => a.clone().lerp(b, (from - a.y) / (b.y - a.y));
  for (let i = 0; i < p.count; i += 3) {
    v.forEach((q, k) => q.fromBufferAttribute(p, i + k));
    const poly = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (a.y >= from) poly.push(a.clone()); if ((a.y >= from) !== (b.y >= from)) poly.push(cut(a, b)); }
    for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
  }
  return toCreasedNormals(new THREE.BufferGeometry().setFromPoints(out), 0.9);
}
const glowMap = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.18, 'rgba(255,255,255,.75)'); g.addColorStop(0.45, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
function lamp(o, matrix) {            // { at, color, strobe }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: o.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.position.set(...o.at).applyMatrix4(matrix); s.scale.setScalar(o.size || 0.11);
  return { s, strobe: o.strobe };
}
// the CAD file has flat bars instead of propellers: take them out before fitting real ones
function dropBars(geo, props) {
  const p = geo.attributes.position, keep = [], v = new THREE.Vector3();
  const bars = (props || []).filter(o => o.replace);
  if (!bars.length) return geo;
  for (let i = 0; i < p.count; i += 3) {
    const hit = bars.some(o => [0, 1, 2].every(k => { v.fromBufferAttribute(p, i + k); return Math.abs(v.z - o.at[2]) < 2 && Math.hypot(v.x - o.at[0], v.y - o.at[1]) < o.r + 6; }));
    if (!hit) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const k in geo.attributes) {
    const src = geo.attributes[k].array, a = new Float32Array(keep.length * 3);
    keep.forEach((s, i) => { a[i * 3] = src[s * 3]; a[i * 3 + 1] = src[s * 3 + 1]; a[i * 3 + 2] = src[s * 3 + 2]; });
    out.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  out.hasColors = geo.hasColors;
  return out;
}
// Smooth shading weighted by face area. CAD exports are full of needle-thin triangles whose own
// normals are noise; those borrow the direction of the real faces around them.
function smoothNormals(geo, crease) {
  const p = geo.attributes.position.array, n = p.length / 9, ids = new Map(), corner = new Uint32Array(n * 3);
  const N = new Float32Array(n * 3), area = new Float32Array(n), thin = new Uint8Array(n), faces = [], cos = Math.cos(crease);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    a.fromArray(p, i * 9); b.fromArray(p, i * 9 + 3); c.fromArray(p, i * 9 + 6);
    const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    e.subVectors(b, a).cross(f.subVectors(c, a));
    const l = e.length(); area[i] = l; thin[i] = l / (long || 1) < 0.0004 ? 1 : 0;
    if (l) e.divideScalar(l); e.toArray(N, i * 3);
    for (let k = 0; k < 3; k++) {
      const j = i * 9 + k * 3, h = Math.round(p[j] * 1e5) + ',' + Math.round(p[j + 1] * 1e5) + ',' + Math.round(p[j + 2] * 1e5);
      let id = ids.get(h); if (id === undefined) { id = faces.length; ids.set(h, id); faces.push([]); }
      corner[i * 3 + k] = id; faces[id].push(i);
    }
  }
  for (let i = 0; i < n; i++) if (thin[i]) {
    a.set(0, 0, 0);
    for (let k = 0; k < 3; k++) for (const j of faces[corner[i * 3 + k]]) if (!thin[j]) a.addScaledVector(b.fromArray(N, j * 3), area[j]);
    if (a.lengthSq()) a.normalize().toArray(N, i * 3);
  }
  const out = new Float32Array(p.length);
  for (let i = 0; i < n; i++) {
    b.fromArray(N, i * 3);
    for (let k = 0; k < 3; k++) {
      a.copy(b).multiplyScalar(thin[i] ? 1e-9 : area[i]);
      for (const j of faces[corner[i * 3 + k]]) if (j !== i && !thin[j] && c.fromArray(N, j * 3).dot(b) > cos) a.addScaledVector(c, area[j]);
      if (a.lengthSq() < 1e-30) a.copy(b);
      a.normalize().toArray(out, i * 9 + k * 3);
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return geo;
}
function livery(geo, p, fit) {        // a real aircraft: own colours, propellers, lights
  const u = { uE: { value: 0 }, uT: { value: 0 } }, group = new THREE.Group(), fly = new THREE.Group();
  const triangles = geo.attributes.position.count / 3;
  geo = smoothNormals(geo, 0.45);
  addScatter(geo, true); addFinish(geo, p.finish);
  const mat = paint(u), mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  const extra = new THREE.Group(); extra.matrixAutoUpdate = false; extra.matrix.copy(fit.matrix);
  const props = (p.props || []).map(propeller); props.forEach(o => extra.add(o.g));
  const lamps = (p.lights || []).map(o => lamp(o, fit.matrix));
  fly.add(mesh, extra, ...lamps.map(l => l.s)); group.add(fly);
  return { group, u, mat, edges: null, triangles, fly, mesh, props, lamps, extra, floor: -fit.size.y * fit.k / 2 - 0.17 };
}
function solid(geo) {
  const u = { uE: { value: 0 }, uT: { value: 0 } }, group = new THREE.Group();
  const triangles = geo.attributes.position.count / 3;
  if (triangles < 250000) geo = toCreasedNormals(geo, 0.6);
  else if (!geo.attributes.normal) geo.computeVertexNormals();
  addScatter(geo, true);
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xa9bccb, metalness: 0.25, roughness: 0.48, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), u);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; group.add(mesh);
  let edges = null;
  if (triangles < 250000) {
    edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), new THREE.LineBasicMaterial({ color: 0x38e1ff, transparent: true, opacity: 0.6 }));
    group.add(edges);
  }
  return { group, u, mat, edges, triangles };
}
function cloud() {                    // the secret one: never quite takes shape
  const src = clean(mergeGeometries(SHAPES.kite().map(clean)));
  normalise(src, [-90, 0, 180]);
  const p = src.attributes.position, pts = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const tris = p.count / 3, areas = []; let total = 0;
  for (let i = 0; i < tris; i++) {
    a.fromBufferAttribute(p, i * 3); b.fromBufferAttribute(p, i * 3 + 1); c.fromBufferAttribute(p, i * 3 + 2);
    total += b.sub(a).cross(c.sub(a)).length(); areas.push(total);
  }
  const N = 14000, loose = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const r = Math.random() * total; let lo = 0, hi = tris - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
    let s = Math.random(), t = Math.random(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
    a.fromBufferAttribute(p, lo * 3); b.fromBufferAttribute(p, lo * 3 + 1).sub(a); c.fromBufferAttribute(p, lo * 3 + 2).sub(a);
    a.addScaledVector(b, s).addScaledVector(c, t); pts.push(a.x, a.y, a.z);
    loose[k] = 0.03 + 0.17 * Math.pow(Math.random(), 2.5);      // some points stay near the shape, the rest drift off
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setAttribute('aLoose', new THREE.BufferAttribute(loose, 1));
  addScatter(geo, false);
  const u = { uE: { value: 0 }, uT: { value: 0 } }, group = new THREE.Group(), fly = new THREE.Group();
  const mat = new THREE.PointsMaterial({ toneMapped: false, color: 0xffb547, size: 0.012, transparent: true, opacity: 0.8, depthWrite: false });
  mat.onBeforeCompile = sh => {       // the outline gathers and melts away again; a ripple runs from nose to tail
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 aRnd;\nattribute float aLoose;\nuniform float uE;\nuniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfloat q = (position.x - 1.6 + mod(uT * .55, 4.)) * 5.;\n' +
      'transformed += aRnd * (uE + aLoose * (1.1 + .55 * sin(uT * .7) + .4 * sin(uT * 1.3 + aRnd.x * 9.)) + .07 * exp(-q * q));');
  };
  const mesh = new THREE.Points(geo, mat); mesh.frustumCulled = false; fly.add(mesh); group.add(fly);
  return { group, u, mat, edges: null, secret: true, drift: fly };
}

/* ---------- loading ---------- */
const models = {}, pending = {};
function load(id) {
  if (pending[id]) return pending[id];
  const p = Catalog.get(id);
  pending[id] = (async () => {
    let m;
    if (p.secret) m = cloud();        // a secret project's own file is never requested
    else {
      let geo, real = false, failed = false;
      if (p.model) {
        try {
          geo = dropBars(clean(await new STLLoader().loadAsync(p.model, e => { p._pct = e.total ? Math.round(e.loaded / e.total * 100) : null; writeStatus(); })), p.props);
          real = true;
        } catch (e) { console.error('STL', p.model, e); failed = true; }
      }
      if (!geo) geo = mergeGeometries(SHAPES[p.placeholder || 'quad']().map(clean));
      const fit = normalise(geo, real ? p.rotate : [-90, 0, 0]);
      m = real && geo.hasColors ? livery(geo, p, fit) : solid(geo); m.real = real; m.failed = failed;
    }
    m.group.visible = false; scene.add(m.group); models[id] = m;
    writeStatus();
    return m;
  })();
  return pending[id];
}
function writeStatus() {
  const id = Catalog.current(), p = Catalog.get(id), m = models[id], t = T[Catalog.lang()];
  tools.querySelector('[data-tool=wire]').hidden = !!p.secret;
  if (!m) statusEl.textContent = t.load + (p._pct ? ' ' + p._pct + '%' : '…');
  else if (m.secret) statusEl.textContent = t.secret;
  else if (m.failed) statusEl.textContent = t.fail;
  else if (!m.real) statusEl.textContent = t.temp;
  else {
    statusEl.textContent = m.triangles.toLocaleString(Catalog.lang()) + ' ' + t.tri;
  }
}

/* ---------- drawing ---------- */
function draw(cv, m, cam, fit) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
  if (!w || !h) return;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
  if (cam.aspect !== w / h) { cam.aspect = w / h; fit(); cam.updateProjectionMatrix(); }
  Object.values(models).forEach(o => { o.group.visible = o === m; });
  pad.visible = !m.secret; pad.position.y = m.floor === undefined ? -0.55 : m.floor;
  renderer.render(scene, cam);
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, 0);
}
function fitThumb() { thumbCam.position.copy(DIR).multiplyScalar(fitDistance(thumbCam.aspect)); thumbCam.lookAt(0, 0, 0); }
function fitMain() {
  const d = mainCam.position.lengthSq() ? mainCam.position.clone().normalize() : DIR.clone();
  mainCam.position.copy(d.multiplyScalar(fitDistance(mainCam.aspect)));
}

let mode = null, raf = 0, startedAt = 0, shown = null;
let thumbs = [];
function collectThumbs() {
  thumbs = [...document.querySelectorAll('[data-thumb]')].map(cv => ({ cv, id: cv.dataset.thumb, angle: 0 }));
}
// in the air: a light sway, turning propellers, navigation lights
function alive(m, s, e) {
  const on = 1 - Math.min(1, e * 5);
  m.mesh.castShadow = e < 0.01;
  m.extra.visible = on > 0;
  m.fly.position.y = reduced ? 0 : Math.sin(s * 1.25) * 0.014;
  m.fly.rotation.set(reduced ? 0 : Math.sin(s * 0.83) * 0.022, 0, reduced ? 0 : Math.sin(s * 0.61 + 1) * 0.014);
  m.props.forEach((p, i) => {
    p.spin.rotation.z = reduced ? 0.6 : p.dir * (s * 21 + i * 1.1) % (Math.PI * 2);
    p.spin.scale.setScalar(Math.max(on, 0.001));
    p.blur.material.uniforms.uA.value = reduced ? 0 : on;
  });
  m.lamps.forEach(l => {
    const f = (s % 1.5) / 1.5, flash = l.strobe ? (f < 0.05 || (f > 0.11 && f < 0.16) ? 1 : 0) : 0.8 + 0.2 * Math.sin(s * 3);
    l.s.material.opacity = on * (reduced ? 0.8 : flash);
  });
}
const ease = p => Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
function assemble(m, t, delay) {
  const e = reduced ? 0 : ease((t - startedAt - delay) / 1500);
  m.u.uE.value = e * 1.6; m.u.uT.value = reduced ? 0.7 : t / 1000;
  if (m.edges) m.edges.material.opacity = e > 0.002 ? 0 : 0.6;
  if (m.fly) alive(m, t / 1000, e);
  if (m.drift && !reduced) m.drift.rotation.set(Math.sin(t / 1700) * 0.09, 0, Math.sin(t / 2300) * 0.03);
}
let last = 0;
function loop(t) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (mode === 'experience') {
    thumbs.forEach((th, i) => {
      const m = models[th.id]; if (!m) return;
      if (!reduced) th.angle += dt * (th.cv.closest('.uav').matches(':hover') ? 1.4 : 0.35);
      m.group.rotation.y = th.angle;
      const wire = m.mat.wireframe; m.mat.wireframe = false;
      assemble(m, t, 300 + i * 150);
      draw(th.cv, m, thumbCam, fitThumb);
      m.mat.wireframe = wire;
    });
  } else if (mode === 'project') {
    controls.update(dt);
    const m = models[Catalog.current()];
    if (!m) { canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); return; }
    if (shown !== m) { shown = m; startedAt = t; }     // a freshly loaded model assembles from scratch
    m.group.rotation.y = 0;
    if (!m.secret) m.mat.wireframe = wireOn;
    assemble(m, t, 150);
    draw(canvas, m, mainCam, fitMain);
  }
}
function setMode(id) {
  cancelAnimationFrame(raf); mode = null;
  if (id !== 'experience' && id !== 'project') return;
  mode = id; shown = null; startedAt = last = performance.now();
  if (id === 'experience') Catalog.ids.forEach(load); else { load(Catalog.current()); writeStatus(); }
  raf = requestAnimationFrame(loop);
}

/* ---------- controls ---------- */
let wireOn = false;
function zoom(k) {
  const base = fitDistance(mainCam.aspect), d = THREE.MathUtils.clamp(mainCam.position.length() * k, base * 0.35, base * 1.6);
  mainCam.position.setLength(d);
}
tools.addEventListener('click', e => {
  const b = e.target.closest('[data-tool]'); if (!b) return;
  const t = b.dataset.tool;
  if (t === 'spin') { controls.autoRotate = !controls.autoRotate; b.setAttribute('aria-pressed', controls.autoRotate); }
  if (t === 'wire') { wireOn = !wireOn; b.setAttribute('aria-pressed', wireOn); }
  if (t === 'in') zoom(0.8);
  if (t === 'out') zoom(1.25);
  if (t === 'reset') { mainCam.position.copy(DIR); fitMain(); }
});
tools.querySelector('[data-tool=spin]').setAttribute('aria-pressed', controls.autoRotate);

document.addEventListener('slide:change', e => setMode(e.detail.id));
document.addEventListener('project:change', () => { load(Catalog.current()); writeStatus(); });
document.addEventListener('lang:change', () => { collectThumbs(); writeStatus(); });

mainCam.position.copy(DIR);
collectThumbs();
const active = document.querySelector('.slide.active');
if (active) setMode(active.id);

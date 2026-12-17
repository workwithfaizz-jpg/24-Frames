// 24 Frames — procedural 3D cinema camera (three.js), polished v2.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const BG = '#07080b';

export function buildScene(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!opts.capture, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 16, 34);

  function canvasTex(w, h, draw, srgb = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function noiseTex(size, base, amp, rep) {
    const t = canvasTex(size, size, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let i = 0; i < img.data.length; i += 4) { const v = base + (Math.random() - 0.5) * amp; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      g.putImageData(img, 0, 0);
    }, false);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t;
  }

  // ---------- studio environment (softboxes => long clean reflections) ----------
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050505);
  const softbox = (w, h, color, inten, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(inten), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); envScene.add(m);
  };
  softbox(14, 6, 0xffffff, 2.2, [0, 9, 2]);
  softbox(2, 10, 0xffb45a, 3.0, [-9, 2, -3]);
  softbox(2, 10, 0x8fc0ff, 2.4, [9, 2, -4]);
  softbox(5, 3, 0xffffff, 1.0, [4, 2, 9]);
  softbox(30, 4, 0x15171c, 1, [0, -6, 0.01]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 1.0;

  scene.background = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = BG; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, w * 0.62);
    gr.addColorStop(0, '#1d1a17'); gr.addColorStop(0.45, '#0f0f11'); gr.addColorStop(1, BG);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });

  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 100);

  // ---------- materials ----------
  const fine = noiseTex(256, 128, 60, 6);
  const powder = (color, rough = 0.5, metal = 0.35) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, bumpMap: fine, bumpScale: 0.6, roughnessMap: fine });
  const body = powder(0x1e2024, 0.5, 0.4);
  const bodyDark = powder(0x111215, 0.6, 0.3);
  const plate = new THREE.MeshStandardMaterial({ color: 0x2a2c31, metalness: 0.8, roughness: 0.32 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 1, roughness: 0.22 });
  const aluDark = new THREE.MeshStandardMaterial({ color: 0x5c6068, metalness: 1, roughness: 0.3 });
  const rubberTex = canvasTex(64, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = '#fff'; g.fillRect(0, y, w, 4); } }, false);
  rubberTex.wrapS = rubberTex.wrapT = THREE.RepeatWrapping;
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0e0e0f, roughness: 0.9, bumpMap: rubberTex, bumpScale: 1.5 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xf0a83c, metalness: 0.85, roughness: 0.28 });
  const red = new THREE.MeshStandardMaterial({ color: 0xff2a1e, emissive: 0xff1a10, emissiveIntensity: 2.4, roughness: 0.3 });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });

  const gearTex = canvasTex(1024, 32, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = '#fff'; g.fillRect(x, 0, 4, h); } }, false);
  gearTex.wrapS = THREE.RepeatWrapping;
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.7, roughness: 0.38, bumpMap: gearTex, bumpScale: 3 });
  const scaleTex = canvasTex(2048, 96, (g, w, h) => {
    g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#efece6'; g.font = '600 30px Arial'; g.textAlign = 'center';
    const marks = ['∞', '30', '15', '10', '8', '6', '5', '4', '3.5', '3', '2.5', '2', '1.6'];
    marks.forEach((m, i) => { const x = 100 + i * 64; g.fillText(m, x, 56); g.fillRect(x - 1, 66, 2, 16); });
    for (let x = 100; x < 100 + 12 * 64; x += 16) g.fillRect(x, 74, 1, 8);
  });
  const scaleMat = new THREE.MeshStandardMaterial({ map: scaleTex, metalness: 0.6, roughness: 0.35 });
  const barrelTex = canvasTex(2048, 128, (g, w, h) => {
    g.fillStyle = '#121316'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#efece6'; g.font = '600 38px Arial'; g.textAlign = 'center';
    g.fillText('24 FRAMES   CINE PRIME   35 mm   T1.5', w * 0.25, 72);
    g.fillStyle = '#f0a83c'; g.fillRect(w * 0.25 - 360, 98, 720, 3);
  });
  const barrelMat = new THREE.MeshStandardMaterial({ map: barrelTex, metalness: 0.6, roughness: 0.35 });
  const glass = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.32, color: 0x1c2a55, metalness: 0.1, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [260, 560], envMapIntensity: 3 });

  const rig = new THREE.Group(); scene.add(rig);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = rig) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const rbox = (w, h, d, r, mat, x, y, z, parent = rig) => add(new RoundedBoxGeometry(w, h, d, 5, r), mat, x, y, z, parent);
  const cyl = (rt, rb, len, mat, x, y, z, axis = 'z', parent = rig, seg = 48) => { const m = add(new THREE.CylinderGeometry(rt, rb, len, seg), mat, x, y, z, parent); if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = Math.PI / 2; return m; };
  const screw = (x, y, z, axis) => cyl(0.035, 0.035, 0.03, aluDark, x, y, z, axis, rig, 16);

  // ---------- body (lens points +Z) ----------
  rbox(1.9, 1.7, 2.3, 0.13, body, 0, 0, 0);
  rbox(2.0, 1.8, 0.2, 0.07, plate, 0, 0, 1.18);
  add(new THREE.BoxGeometry(2.0, 1.78, 0.025), amber, 0, 0, 1.06);
  rbox(2.0, 1.8, 0.16, 0.07, plate, 0, 0, -1.18);
  const sidePanel = canvasTex(1400, 900, (g, w, h) => {
    g.fillStyle = '#16171a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f0a83c'; g.beginPath(); g.roundRect(110, 330, 190, 190, 40); g.fill();
    g.fillStyle = '#1a1206'; g.font = '800 104px Arial'; g.textAlign = 'center'; g.fillText('24', 205, 462);
    g.fillStyle = '#d9dbe0'; g.textAlign = 'left'; g.font = '700 150px Arial'; g.fillText('FRAMES', 340, 478);
    g.fillStyle = '#7c818b'; g.font = '500 40px Arial'; g.fillText('CINEMA CAMERA  ·  S35  ·  8K', 346, 560);
    g.strokeStyle = '#2a2c31'; g.lineWidth = 6; g.beginPath(); g.roundRect(40, 40, w - 80, h - 80, 50); g.stroke();
  });
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.25), new THREE.MeshStandardMaterial({ map: sidePanel, metalness: 0.5, roughness: 0.45 }));
  sp.position.set(0.956, -0.05, 0.0); sp.rotation.y = Math.PI / 2; rig.add(sp);
  [[0.5, -0.88], [0.5, 0.88], [-0.6, -0.88], [-0.6, 0.88]].forEach(([y, z]) => screw(0.965, y, z, 'x'));
  // top: fan grille + accessory holes
  const grille = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#1a1b1e'; g.fillRect(0, 0, w, h); for (let r = 40; r < 240; r += 26) { g.beginPath(); g.arc(256, 256, r, 0, 7); g.lineWidth = 12; g.strokeStyle = '#030303'; g.stroke(); } });
  const gr = new THREE.Mesh(new THREE.CircleGeometry(0.4, 64), new THREE.MeshStandardMaterial({ map: grille, metalness: 0.4, roughness: 0.6 }));
  gr.rotation.x = -Math.PI / 2; gr.position.set(0.42, 0.852, -0.5); rig.add(gr);
  [[-0.6, 0.65], [-0.6, -0.75]].forEach(([x, z]) => cyl(0.05, 0.05, 0.02, black, x, 0.856, z, 'y'));
  // left side: LCD + buttons
  rbox(0.06, 1.0, 1.4, 0.03, bodyDark, -0.97, 0.05, -0.2);
  const lcdTex = canvasTex(512, 256, (g) => {
    g.fillStyle = '#0b0e11'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#f0a83c'; g.font = '700 54px monospace'; g.fillText('24.00 FPS', 26, 80);
    g.fillStyle = '#d8dde4'; g.font = '500 36px monospace'; g.fillText('180°   ISO 800', 26, 140); g.fillText('5600K  T1.5', 26, 192);
  });
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.42), new THREE.MeshBasicMaterial({ map: lcdTex, toneMapped: false }));
  lcd.position.set(-1.004, 0.24, -0.15); lcd.rotation.y = -Math.PI / 2; rig.add(lcd);
  for (let i = 0; i < 4; i++) cyl(0.055, 0.055, 0.05, alu, -1.0, -0.22, -0.6 + i * 0.2, 'x');
  cyl(0.08, 0.08, 0.06, red, -1.0, -0.22, 0.3, 'x');
  [[-0.6, 0.55], [-0.6, 0.3], [0.6, 0.55]].forEach(([x, y]) => cyl(0.07, 0.07, 0.14, alu, x, y, -1.3, 'z'));

  // ---------- lens ----------
  cyl(0.6, 0.62, 0.14, alu, 0, 0, 1.35);
  add(new THREE.TorusGeometry(0.58, 0.02, 12, 96), amber, 0, 0, 1.43);
  const lens = new THREE.Group(); lens.position.set(0, 0, 1.42); rig.add(lens);
  const seg = (r, len, mat, z, rot = 0) => { const m = add(new THREE.CylinderGeometry(r, r, len, 128, 1, true), mat, 0, 0, z, lens); m.rotation.x = Math.PI / 2; m.rotation.y = rot; return m; };
  const ring = (ri, ro, z, mat) => add(new THREE.RingGeometry(ri, ro, 128), mat, 0, 0, z, lens);
  seg(0.5, 0.34, barrelMat, 0.17, Math.PI * 0.72);
  const irisGear = seg(0.57, 0.26, gearMat, 0.47); ring(0.5, 0.57, 0.34, plate); ring(0.5, 0.57, 0.6, plate);
  seg(0.53, 0.1, alu, 0.65);
  seg(0.59, 0.18, scaleMat, 0.79, Math.PI * 0.9);
  const focusGear = seg(0.63, 0.36, gearMat, 1.06); ring(0.59, 0.63, 0.88, plate); ring(0.59, 0.63, 1.24, plate);
  seg(0.57, 0.1, alu, 1.29);
  seg(0.66, 0.24, plate, 1.46);
  add(new THREE.TorusGeometry(0.66, 0.018, 10, 128), amber, 0, 0, 1.58, lens);
  ring(0.55, 0.67, 1.585, plate);
  const glassEl = add(new THREE.SphereGeometry(1.0, 128, 32, 0, Math.PI * 2, 0, 0.56), glass, 0, 0, 0.56, lens); glassEl.rotation.x = Math.PI / 2; glassEl.castShadow = false;
  const blades = new THREE.Group(); blades.position.z = 1.38; lens.add(blades);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x2c2f35, metalness: 0.95, roughness: 0.28 });
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.008), bladeMat); const a = i / 9 * Math.PI * 2; b.position.set(Math.cos(a) * 0.25, Math.sin(a) * 0.25, i * 0.002); b.rotation.z = a + 1.25; blades.add(b); }
  add(new THREE.CircleGeometry(0.5, 64), new THREE.MeshBasicMaterial({ color: 0x020203 }), 0, 0, 1.3, lens);
  add(new THREE.TorusGeometry(0.42, 0.006, 8, 128), new THREE.MeshBasicMaterial({ color: 0x7aa6ff, transparent: true, opacity: 0.35 }), 0, 0, 1.5, lens);
  add(new THREE.TorusGeometry(0.2, 0.005, 8, 128), new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.35 }), 0, 0, 1.52, lens);

  // ---------- matte box ----------
  const mb = new THREE.Group(); mb.position.set(0, 0, 3.22); rig.add(mb);
  const sh = new THREE.Shape(); const W = 0.92, H = 0.72, R = 0.12;
  sh.moveTo(-W + R, -H); sh.lineTo(W - R, -H); sh.quadraticCurveTo(W, -H, W, -H + R); sh.lineTo(W, H - R); sh.quadraticCurveTo(W, H, W - R, H); sh.lineTo(-W + R, H); sh.quadraticCurveTo(-W, H, -W, H - R); sh.lineTo(-W, -H + R); sh.quadraticCurveTo(-W, -H, -W + R, -H);
  const hl = new THREE.Path(); hl.absarc(0, 0, 0.7, 0, Math.PI * 2, true); sh.holes.push(hl);
  add(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 48 }), body, 0, 0, -0.08, mb);
  add(new THREE.TorusGeometry(0.71, 0.015, 8, 96), amber, 0, 0, 0.1, mb);
  rbox(1.86, 0.05, 0.14, 0.02, alu, 0, 0.78, 0.02, mb);
  const flagMat = powder(0x0f1012, 0.7, 0.2);
  const tf = rbox(1.8, 0.02, 0.62, 0.008, flagMat, 0, 0.78, 0.36, mb); tf.rotation.x = -0.16;
  const lf = rbox(0.02, 1.36, 0.5, 0.008, flagMat, -0.92, 0, 0.3, mb); lf.rotation.y = -0.2;
  const rf = rbox(0.02, 1.36, 0.5, 0.008, flagMat, 0.92, 0, 0.3, mb); rf.rotation.y = 0.2;
  const bell = add(new THREE.CylinderGeometry(0.72, 0.69, 0.3, 64, 6, true), new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.95, side: THREE.DoubleSide }), 0, 0, 3.02); bell.rotation.x = Math.PI / 2;

  // ---------- baseplate + rods ----------
  rbox(1.5, 0.16, 2.2, 0.05, bodyDark, 0, -0.93, 0.05);
  [-0.4, 0.4].forEach(x => { cyl(0.07, 0.07, 4.4, alu, x, -1.08, 1.05); cyl(0.074, 0.074, 0.06, aluDark, x, -1.08, 3.25); });
  rbox(1.1, 0.24, 0.28, 0.06, body, 0, -1.08, 2.25);
  cyl(0.08, 0.06, 0.82, alu, 0, -0.68, 2.25, 'y');
  const ff = new THREE.Group(); ff.position.set(0.78, -0.6, 2.47); rig.add(ff);
  rbox(0.2, 0.5, 0.28, 0.05, body, 0, 0, 0, ff);
  const ffw = cyl(0.27, 0.27, 0.09, gearMat, 0.15, 0.06, 0, 'x', ff, 64);
  const discTex = canvasTex(256, 256, (g) => { g.fillStyle = '#efece6'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 2; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; g.beginPath(); g.moveTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); g.stroke(); } g.fillStyle = '#f0a83c'; g.beginPath(); g.arc(128, 128, 18, 0, 7); g.fill(); });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 64), new THREE.MeshStandardMaterial({ map: discTex, roughness: 0.6 }));
  disc.position.set(0.2, 0.06, 0); disc.rotation.y = Math.PI / 2; ff.add(disc);
  cyl(0.05, 0.05, 0.16, alu, 0.28, 0.06, 0, 'x', ff, 24);

  // ---------- top handle ----------
  rbox(0.46, 0.12, 1.5, 0.04, plate, 0, 0.91, -0.15);
  const handle = new THREE.Group(); handle.position.set(0, 1.38, 0.05); rig.add(handle);
  const grip = add(new THREE.CylinderGeometry(0.12, 0.12, 1.5, 48), rubber, 0, 0, 0, handle); grip.rotation.x = Math.PI / 2;
  rbox(0.28, 0.44, 0.24, 0.07, body, 0, -0.2, -0.86, handle);
  rbox(0.28, 0.44, 0.24, 0.07, body, 0, -0.2, 0.86, handle);
  cyl(0.125, 0.125, 0.05, amber, 0, 0, 0.995, 'z', handle);
  cyl(0.125, 0.125, 0.05, amber, 0, 0, -0.995, 'z', handle);

  // ---------- V-mount battery ----------
  rbox(1.6, 1.3, 0.14, 0.05, bodyDark, 0, -0.05, -1.32);
  rbox(1.4, 1.1, 0.5, 0.1, powder(0x26282d, 0.55, 0.2), 0, -0.05, -1.64);
  rbox(1.42, 0.12, 0.52, 0.04, amber, 0, 0.33, -1.64);
  for (let i = 0; i < 4; i++) rbox(0.14, 0.045, 0.03, 0.01, new THREE.MeshBasicMaterial({ color: i < 3 ? 0x41d17a : 0x2a2d31, toneMapped: false }), -0.33 + i * 0.22, -0.42, -1.9);

  // ---------- 7" monitor with camera UI ----------
  const mon = new THREE.Group(); mon.position.set(1.45, 1.62, 0.55); mon.rotation.set(-0.08, 0.95, 0); rig.add(mon);
  rbox(1.5, 0.92, 0.12, 0.05, bodyDark, 0, 0, 0, mon);
  const uiTex = canvasTex(1280, 720, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#1b2230'); bg.addColorStop(0.55, '#2a2018'); bg.addColorStop(1, '#0c0d10'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const s = g.createRadialGradient(w * 0.55, h * 0.45, 10, w * 0.55, h * 0.45, 380); s.addColorStop(0, 'rgba(240,168,60,0.55)'); s.addColorStop(1, 'rgba(240,168,60,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
    const fx = 120, fy = 70, fw = w - 240, fh = h - 140, c = 46;
    [[fx, fy, 1, 1], [fx + fw, fy, -1, 1], [fx, fy + fh, 1, -1], [fx + fw, fy + fh, -1, -1]].forEach(([x, y, sx, sy]) => { g.beginPath(); g.moveTo(x + sx * c, y); g.lineTo(x, y); g.lineTo(x, y + sy * c); g.stroke(); });
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1.5; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(fx + fw * i / 3, fy); g.lineTo(fx + fw * i / 3, fy + fh); g.stroke(); g.beginPath(); g.moveTo(fx, fy + fh * i / 3); g.lineTo(fx + fw, fy + fh * i / 3); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 - 22, h / 2); g.lineTo(w / 2 + 22, h / 2); g.moveTo(w / 2, h / 2 - 22); g.lineTo(w / 2, h / 2 + 22); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, 54); g.fillRect(0, h - 54, w, 54);
    g.font = '600 30px monospace'; g.fillStyle = '#ff3b2e'; g.beginPath(); g.arc(34, 27, 11, 0, 7); g.fill(); g.fillText('REC', 54, 38);
    g.fillStyle = '#ffffff'; g.fillText('00:00:24:00', 170, 38); g.fillText('24 FPS', 520, 38); g.fillText('8K 17:9', 700, 38); g.fillStyle = '#f0a83c'; g.fillText('24 FRAMES', w - 230, 38);
    g.fillStyle = '#ffffff'; g.fillText('ISO 800', 30, h - 17); g.fillText('180°', 230, h - 17); g.fillText('5600K', 360, h - 17); g.fillText('T1.5', 520, h - 17);
    for (let i = 0; i < 60; i++) { const v = Math.exp(-Math.pow((i - 26) / 11, 2)) * 34 + Math.random() * 4; g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(w - 280 + i * 4, h - 14 - v, 3, v); }
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.765), new THREE.MeshBasicMaterial({ map: uiTex, toneMapped: false }));
  screen.position.z = 0.062; mon.add(screen);
  rbox(1.54, 0.03, 0.26, 0.01, rubber, 0, 0.47, 0.12, mon);
  const arm = cyl(0.04, 0.04, 0.75, alu, -0.62, -0.62, -0.18, 'y', mon, 16); arm.rotation.z = -0.75;
  add(new THREE.SphereGeometry(0.07, 20, 14), alu, -0.36, -0.36, -0.1, mon);

  rig.position.y = 0.2;
  // put the pivot at the visual centre of the whole rig so it spins and sits dead centre
  const bb = new THREE.Box3().setFromObject(rig); const ctr = bb.getCenter(new THREE.Vector3());
  rig.children.forEach(ch => { ch.position.x -= ctr.x; ch.position.z -= ctr.z; });
  const lensX = -ctr.x, lensZ = 4.3 - ctr.z, midY = 0.2 + (bb.min.y + bb.max.y) / 2 - 0.2;

  // ---------- lights ----------
  const key = new THREE.DirectionalLight(0xfff1e2, 2.2); key.position.set(5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02; key.shadow.radius = 8;
  scene.add(key);
  const rimA = new THREE.SpotLight(0xffa640, 28, 30, 0.45, 0.9, 1.2); rimA.position.set(-6, 5, -7); scene.add(rimA);
  const rimB = new THREE.SpotLight(0x88bbff, 22, 30, 0.45, 0.9, 1.2); rimB.position.set(7, 3, -5); scene.add(rimB);
  const front = new THREE.PointLight(0xdfe8ff, 4, 12, 1.6); front.position.set(0.8, 0.9, 8); scene.add(front);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.75, metalness: 0.0 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.98; floor.receiveShadow = true; scene.add(floor);

  // ---------- post ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.3, 0.5, 0.93); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const vignette = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, amt: { value: 0.55 }, grain: { value: 0.03 }, t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float amt; uniform float grain; uniform float t; varying vec2 vUv; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);} void main(){vec4 c=texture2D(tDiffuse,vUv); vec2 d=vUv-0.5; float v=1.0-amt*dot(d,d)*1.6; c.rgb*=v; c.rgb+=(h(vUv*1000.0)-0.5)*grain; gl_FragColor=c;}',
  });
  composer.addPass(vignette);

  // ---------- animation ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  let progress = 0, mx = 0, my = 0, time = 0, introT = 0, introDone = false;
  const INTRO = 3.6;
  const target = new THREE.Vector3();
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  function resize(w, h) { renderer.setSize(w, h, false); composer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  function frame(dt = 1 / 60) {
    time += dt;
    if (!introDone) { introT += dt; if (introT >= INTRO) { introT = INTRO; introDone = true; } }
    const it = introT / INTRO;
    // intro: flies in from deep back while doing one full 360 turn, eased in/out, settles on the 24 FRAMES side
    const spin = ease(Math.min(1, it));
    rig.rotation.y = -Math.PI * 2 * (1 - spin);
    const fly = easeOut(Math.min(1, it / 0.75));
    const settle = introDone ? 1 : 0;
    const p = ease(Math.min(1, Math.max(0, progress)));
    const narrow = cam.aspect < 0.9;
    const live = (1 - p) * (introDone ? 1 : Math.max(0, (it - 0.85) / 0.15));
    const az = lerp(narrow ? 1.05 : 1.12, 0.0, p) + mx * 0.12 * live + Math.sin(time * 0.3) * 0.03 * live;
    const el = lerp(0.14, 0.02, p) + my * 0.05 * live;
    const dist = lerp(narrow ? 29 : 17, 4.1, p);
    scene.fog.near = dist + 4; scene.fog.far = dist + 20;
    target.set(lerp(0, lensX, p), lerp(narrow ? midY - 0.4 : midY + 0.9, 0.2, p), lerp(0, lensZ, p));
    if (narrow) { const k = 0.55 * (1 - p); target.x -= Math.cos(az) * k; target.z += Math.sin(az) * k; }
    cam.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
    cam.lookAt(target);
    const away = cam.position.clone().sub(target).normalize().multiplyScalar(-22 * (1 - fly));
    rig.position.set(away.x, 0.2 + away.y * 0.3, away.z);
    focusGear.rotation.y = p * 3; irisGear.rotation.y = -p * 2; ffw.rotation.x = p * 6; disc.rotation.z = -p * 6;
    blades.rotation.z = p * 0.6; blades.scale.setScalar(1 + p * 0.25);
    red.emissiveIntensity = 1.6 + Math.sin(time * 4) * 0.9;
    vignette.uniforms.t.value = time % 10;
    composer.render();
  }
  return { renderer, scene, resize, frame, setIntro(t) { introT = t; introDone = t >= INTRO; }, introDone: () => introDone, INTRO, setProgress(p) { progress = p; }, setMouse(x, y) { mx = x; my = y; }, THREE };
}

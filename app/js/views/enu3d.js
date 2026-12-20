/* ============================================================
 * enu3d.js — 东北天三维视图（three.js）
 * 仅在坐标页首次绘制 ENU 卡片时动态加载，保持其它页面轻量。
 * ============================================================ */

import * as THREE from '../../vendor/three.module.min.js';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from '../../vendor/CSS2DRenderer.js';

const CYAN = 0x4ee0ff;
const GREEN = 0xa8ff7a;
const PINK = 0xff6ec7;

function fmtLen(v) {
  const a = Math.abs(v);
  if (a < 0.0005) return '0 m';
  if (a >= 1000) return `${(v / 1000).toFixed(2)} km`;
  if (a >= 100) return `${v.toFixed(0)} m`;
  return `${v.toFixed(1)} m`;
}

export function mountEnu3d(container) {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(3.05, 2.55, 3.75);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'enu3d-canvas';
  container.append(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.className = 'enu3d-labels';
  container.append(labelRenderer.domElement);

  const hint = document.createElement('div');
  hint.className = 'enu3d-hint';
  hint.textContent = '拖动旋转 · 双指缩放';
  container.append(hint);

  /* 灯光 */
  scene.add(new THREE.AmbientLight(0x9fb4ff, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(3, 6, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(PINK, 0.8);
  rim.position.set(-4, 2.5, -3);
  scene.add(rim);

  /* 轨道控制 */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3.4;
  controls.maxDistance = 8.2;
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = Math.PI / 2 - 0.06;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.7;
  controls.target.set(0, 0.5, 0);

  /* 地面 */
  const GROUND = 3.6;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND, GROUND),
    new THREE.MeshBasicMaterial({
      color: 0x0b1d30,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.006;
  scene.add(plane);

  const grid = new THREE.GridHelper(GROUND, 6, 0x2f6a92, 0x1c3149);
  grid.material.transparent = true;
  grid.material.opacity = 0.75;
  grid.position.y = -0.002;
  scene.add(grid);

  /* 坐标轴 */
  const axisLen = 1.72;
  const axes = [
    [new THREE.Vector3(1, 0, 0), CYAN],
    [new THREE.Vector3(0, 0, -1), GREEN],
    [new THREE.Vector3(0, 1, 0), PINK],
  ];
  for (const [dir, color] of axes) {
    scene.add(new THREE.ArrowHelper(dir, new THREE.Vector3(0, 0, 0), axisLen, color, 0.11, 0.05));
  }

  /* 点 */
  const sphere = (radius, color, opacity = 1) =>
    new THREE.Mesh(
      new THREE.SphereGeometry(radius, 22, 18),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.6,
        roughness: 0.3,
        metalness: 0,
        transparent: opacity < 1,
        opacity,
      }),
    );
  const pO = sphere(0.045, CYAN);
  const pPp = sphere(0.032, CYAN, 0.92);
  const pP = sphere(0.06, PINK);
  scene.add(pO, pPp, pP);

  /* 线段 */
  const makeLine = (color, opacity, dashed = false) => {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const material = dashed
      ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.065, gapSize: 0.045 })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    return new THREE.Line(geometry, material);
  };
  const dLine = makeLine(CYAN, 0.95);
  const dropLine = makeLine(GREEN, 0.9, true);
  const slantLine = makeLine(PINK, 0.95);
  scene.add(dLine, dropLine, slantLine);

  /* 角弧 */
  const makeArc = (maxSegments, color) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxSegments * 3), 3));
    geometry.setDrawRange(0, 0);
    return new THREE.Line(
      geometry,
      new THREE.LineDashedMaterial({ color, transparent: true, opacity: 0.9, dashSize: 0.05, gapSize: 0.035 }),
    );
  };
  const azArc = makeArc(64, GREEN);
  const elevArc = makeArc(64, GREEN);
  scene.add(azArc, elevArc);

  /* 文字标签：直接返回 CSS2DObject，visible 才能真正生效 */
  const label = (text, cls) => {
    const el = document.createElement('div');
    el.className = `enu3d-label ${cls || ''}`;
    el.textContent = text;
    const obj = new CSS2DObject(el);
    scene.add(obj);
    return obj;
  };
  const axE = label('E', 'axis e');
  const axN = label('N', 'axis n');
  const axU = label('U', 'axis u');
  axE.position.set(axisLen + 0.12, 0.12, 0);
  axN.position.set(0, 0.12, -(axisLen + 0.12));
  axU.position.set(0, axisLen + 0.12, 0);

  const labO = label('O', 'pt o');
  const labP = label('P', 'pt p');
  const labPp = label('P′', 'pt pp');
  const labD = label('d', 'chip d');
  const labU = label('U', 'chip u');

  /* 尺寸 */
  let width = 0;
  let height = 0;
  let dirty = true;
  const resize = () => {
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const setLine = (line, a, b) => {
    const pos = line.geometry.getAttribute('position');
    pos.setXYZ(0, a.x, a.y, a.z);
    pos.setXYZ(1, b.x, b.y, b.z);
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    if (line.material.isLineDashedMaterial) line.computeLineDistances();
  };

  const setArc = (line, pts) => {
    const pos = line.geometry.getAttribute('position');
    for (let i = 0; i < pts.length; i += 1) pos.setXYZ(i, pts[i].x, pts[i].y, pts[i].z);
    pos.needsUpdate = true;
    line.geometry.setDrawRange(0, pts.length);
    line.geometry.computeBoundingSphere();
    line.computeLineDistances();
  };

  const vec = (x, y, z) => new THREE.Vector3(x, y, z);

  function update(enu, polar) {
    const d = Math.max(0, polar.horizontal);
    const u = enu.u;
    const azDeg = ((polar.azimuth % 360) + 360) % 360;
    const az = (azDeg * Math.PI) / 180;
    const elev = polar.elevation;
    const off = d > 0.0005 || Math.abs(u) > 0.0005;

    /* 归一化到半径 1.8 的展示空间，保持水平距离与高的真实比例 */
    const k = off ? 1.8 / Math.max(d, Math.abs(u)) : 1.8;
    const E = enu.e * k;
    const N = enu.n * k;
    const U = u * k;
    const P = vec(E, U, -N);
    const Pg = vec(E, 0, -N);
    const O = vec(0, 0, 0);

    pP.position.copy(P);
    pPp.position.copy(Pg);
    pP.visible = off;
    pPp.visible = off;

    setLine(dLine, O, Pg);
    dLine.visible = off && d > 0.01;
    setLine(dropLine, Pg, P);
    dropLine.visible = off && Math.abs(U) > 0.004;
    setLine(slantLine, O, P);
    slantLine.visible = off;

    /* 方位角弧（地面，自 N 起顺时针） */
    const rA = Math.max(0.26, Math.min(0.6, d * k * 0.55));
    if (off && d > 0.01 && azDeg > 0.5 && azDeg < 359.5) {
      const steps = 48;
      const pts = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = (az * i) / steps;
        pts.push(vec(rA * Math.sin(t), 0.008, -rA * Math.cos(t)));
      }
      setArc(azArc, pts);
      azArc.visible = true;
    } else {
      azArc.visible = false;
    }

    /* 俯仰角弧（O–P′–P 竖直平面） */
    const rE = Math.max(0.2, Math.min(0.54, Math.min(d, Math.abs(polar.slant)) * k * 0.42));
    if (off && d > 0.01 && Math.abs(elev) > 0.3) {
      const steps = 40;
      const pts = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = (elev * Math.PI * i) / (180 * steps);
        const g = Math.cos(t) * rE;
        pts.push(vec(g * Math.sin(az), rE * Math.sin(t), -g * Math.cos(az)));
      }
      setArc(elevArc, pts);
      elevArc.visible = true;
    } else {
      elevArc.visible = false;
    }

    /* 侧向偏移，给标签让出线面 */
    const groundDir = vec(E, 0, -N);
    if (groundDir.lengthSq() < 1e-10) groundDir.set(0, 0, -1);
    groundDir.normalize();
    const side = vec(-groundDir.z, 0, groundDir.x);
    if (side.x + side.z < 0) side.multiplyScalar(-1);

    labO.position.copy(O).add(vec(0, -0.15, 0));
    labP.position.copy(P).add(vec(0.05, 0.14, 0.05));
    labPp.position.copy(Pg).add(vec(0.1, 0.07, 0.1));
    labP.visible = off;
    labPp.visible = off;

    const dMid = O.clone().lerp(Pg, 0.5).add(side.clone().multiplyScalar(0.26)).add(vec(0, 0.05, 0));
    const uMid = Pg.clone().lerp(P, 0.5).add(side.clone().multiplyScalar(0.28)).add(vec(0, 0.02, 0));

    labD.element.textContent = `d ${fmtLen(d)}`;
    labD.position.copy(dMid);
    labD.visible = off && d > 0.01;

    labU.element.textContent = `U ${fmtLen(u)}`;
    labU.position.copy(uMid);
    labU.visible = off && Math.abs(U) > 0.004;

    dirty = true;
  }

  update({ e: 0, n: 0, u: 0 }, { horizontal: 0, slant: 0, azimuth: 0, elevation: 0 });

  /* 渲染循环 */
  let alive = true;
  let onScreen = true;
  const io = new IntersectionObserver(
    (entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
    },
    { threshold: 0 },
  );
  io.observe(container);

  function dispose() {
    if (!alive) return;
    alive = false;
    io.disconnect();
    ro.disconnect();
    controls.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        list.forEach((m) => m.dispose());
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
    labelRenderer.domElement.remove();
    hint.remove();
  }

  const tick = () => {
    if (!alive) return;
    if (!container.isConnected) {
      dispose();
      return;
    }
    requestAnimationFrame(tick);
    if (!onScreen) return;
    resize();
    const moving = controls.update();
    if (!moving && !dirty) return;
    dirty = false;
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  };
  requestAnimationFrame(tick);

  return { update, dispose };
}

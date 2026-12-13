/* ============================================================
   00-core.js — 상수·팔레트·렌더러·조명·재료·순수 수학·셀프테스트
   ============================================================ */
'use strict';

/* ---------------- 상수 / 팔레트 ---------------- */
const PIXEL_SCALE = 3;          // 높을수록 도트 화질이 거칠어짐
const EYE = 1.7;                // 시선 높이
const PLAYER_R = 0.5;           // 충돌 반경
const WALK = 5.2, RUN = 8.4;    // 이동 속도
const H = 9, T = 1, WH = 7;     // 방 반크기 / 두께 / 벽 높이
const DW = 4, DH = 4.5;         // 문폭 / 문 높이
const ROOM_Z = [0, -34, -68, -102, -136, -170, -204, -238, -272, -306];  // 10개 방
const FOG_COLOR = 0x0a0a16;

const COL = {
  floor: 0x34344a, wall: 0x474759, wall2: 0x3c3c50,
  pillar: 0x52526a, moss: 0x4a6a52, gold: 0xffd27a,
  crystal: 0x7ad0ff, dark: 0x14141f, door: 0x6a5a3a,
  stone: 0x5a5a70, mirror: 0xbfd4e6, beam: 0xfff0b0,
};

/* ---------------- 전역 상태 ---------------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(FOG_COLOR);
scene.fog = new THREE.Fog(FOG_COLOR, 12, 62);

const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 220);
camera.rotation.order = 'YXZ';

let renderer, canvas;
const colliders = [];      // {minX,maxX,minZ,maxZ}
const doors = [];          // 문 객체
const interactables = [];  // {objects, prompt, action, enabled}
const interactMeshes = []; // 레이스캐스트 대상 메시
const animators = [];      // (dt, elapsed)=>void
const keys = {};
let state = 'title';       // title | playing | dialogue | paused | ending
let stage = 0;             // 0..9 진행
let yaw = 0, pitch = 0;
const player = { x: 0, z: 6 };
let shardCount = 0;
let laser = null;          // 빛의 정원 객체
let finaleLamp = null;

/* ---------------- 심연(Pit) · 디딤돌(Island) · 도달 트리거 ----------------
   점프 퍼즐의 바닥 데이터. 바닥은 구멍째 렌더되고(10-world.js),
   플레이어가 발밑(중심)이 틈+디딤돌아님 && 착지 상태면 추락한다(20-player.js). */
const pits = [];      // {minX,maxX,minZ,maxZ} 바닥이 트인 영역
const islands = [];   // 심연 안의 안전한 발판(디딤돌)
const zones = [];     // {minX..maxZ, fired, fn} 플레이어 도달 트리거
const lastSafe = { x: 0, z: 6 };   // 마지막으로 발이 디딘 안전한 자리 (추락 시 리스폰)

function rectOf(x, z, w, d) { return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 }; }
function addPit(x, z, w, d) { pits.push(rectOf(x, z, w, d)); }
function addIsland(x, z, w, d) { islands.push(rectOf(x, z, w, d)); }
function addZone(x, z, w, d, fn) { zones.push(Object.assign(rectOf(x, z, w, d), { fired: false, fn })); }
function inRect(x, z, r) { return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ; }
function pitAt(x, z) { for (const p of pits) if (inRect(x, z, p)) return p; return null; }
function islandAt(x, z) { for (const i of islands) if (inRect(x, z, i)) return i; return null; }
// 틈 위 + 디딤돌 아님 => 떨어져야 함
function overPit(x, z) { return pitAt(x, z) !== null && islandAt(x, z) === null; }

/* ---------------- 모바일 터치 ---------------- */
// 터치 기기 자동 감지 (?touch=1 로 강제 켜기 가능 — 데스크톱 테스트용)
const IS_TOUCH = new URLSearchParams(location.search).has('touch') ||
                 (window.matchMedia && matchMedia('(pointer: coarse)').matches);
const touchMove = { x: 0, z: 0 };   // 가상 조이스틱 벡터 (25-touch.js가 갱신 → 20-player.js가 소비)
let touchRun = false;               // 조이스틱을 끝까지 밀면 달리기 (25-touch.js가 설정 → 20-player.js가 소비)

/* ---------------- 렌더러 (도트 화질) ---------------- */
function initRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  canvas = renderer.domElement;
  document.getElementById('app').appendChild(canvas);
  resize();
  window.addEventListener('resize', resize);
  // rotation/전체화면 전환 시 캔버스 크기 재계산 (모바일 주소창 출몰 포함)
  document.addEventListener('fullscreenchange', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const iw = Math.max(2, Math.floor(w / PIXEL_SCALE));
  const ih = Math.max(2, Math.floor(h / PIXEL_SCALE));
  renderer.setSize(iw, ih, false);          // CSS는 100%로 늘림
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  camera.aspect = iw / ih;
  camera.updateProjectionMatrix();
}

// 포인터 고정 요청 — 실패(백그라운드 탭·제스처 없음)해도 콘솔 에러를 남기지 않음
function lockPointer() {
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* 무시: 다음 클릭 때 재시도 */ }
}

/* ---------------- 전체 화면 ---------------- */
// 사파리(iOS)는 웹 전체화면 API 미지원 → 버튼 숨기고, "홈 화면에 추가"(PWA)로 대체
const CAN_FULLSCREEN = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
function enterFullscreen() {
  const el = document.documentElement;
  let p;
  try { p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch (e) { return; }
  // Android: 전체화면 성공 후 가로 고정 시도 (iOS는 lock 미지원 — 실패해도 게임 정상)
  if (p && p.then) {
    p.then(() => {
      if (IS_TOUCH && screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    }).catch(() => {});
  }
}
function toggleFullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* 무시 */ }
  } else {
    enterFullscreen();
  }
}

/* ---------------- 조명 ---------------- */
function initLights() {
  scene.add(new THREE.AmbientLight(0x505070, 0.55));
  scene.add(new THREE.HemisphereLight(0x707090, 0x1a1a26, 0.5));
  const moon = new THREE.DirectionalLight(0x9aa0c8, 0.55);
  moon.position.set(6, 14, 4);
  scene.add(moon);
}

/* ---------------- 별하늘 ---------------- */
function initStars() {
  const n = 500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 120 + Math.random() * 60;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.6 + 4;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: 0xcfd6ff, size: 1.6, sizeAttenuation: false, fog: false });
  scene.add(new THREE.Points(g, m));
}

/* ---------------- 재료 캐시 ---------------- */
const matCache = {};
function mat(color, opts) {
  opts = opts || {};
  const key = color + '|' + (opts.emissive || 0) + '|' + (opts.basic ? 1 : 0);
  if (matCache[key]) return matCache[key];
  let m;
  if (opts.basic) {
    m = new THREE.MeshBasicMaterial({ color });
  } else {
    m = new THREE.MeshLambertMaterial({ color });
    if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei || 1; }
  }
  if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity != null ? opts.opacity : 1; }
  matCache[key] = m;
  return m;
}

/* ---------------- 박스 추가 헬퍼 ---------------- */
function addBox(w, h, d, color, x, y, z, opts) {
  opts = opts || {};
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  mesh.position.set(x, y, z);
  scene.add(mesh);
  if (opts.collide !== false) addColliderBox(x, z, w, d);
  return mesh;
}
function addColliderBox(x, z, w, d) {
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
}

/* ---------------- 캔버스 텍스처 (기호/비문) ---------------- */
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;   // 도트 느낌
  t.minFilter = THREE.NearestFilter;
  return t;
}
function drawSymbol(ctx, cx, cy, r, shape, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.28);
  ctx.beginPath();
  if (shape === 'circle') { ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
  else if (shape === 'square') { ctx.rect(cx - r, cy - r, r * 2, r * 2); ctx.fill(); }
  else if (shape === 'triangle') {
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r); ctx.lineTo(cx - r, cy + r); ctx.closePath(); ctx.fill();
  } else if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }
}

/* =========================
   순수 수학 (테스트 가능)
   ========================= */
// 레이(2D) vs 거울 세그먼트 교차. 거울: 중심(mx,mz), 각도 th(라디안), 반길이 hl.
// 반환 {t, u} | null. t=레이 진행거리, u=세그먼트 매개변수.
function rayMirror(ox, oz, dx, dz, mx, mz, th, hl) {
  const sx = Math.cos(th), sz = Math.sin(th);      // 거울면 방향
  const det = sx * dz - dx * sz;
  if (Math.abs(det) < 1e-9) return null;            // 평행
  const ex = mx - ox, ez = mz - oz;
  const t = (-ex * sz + sx * ez) / det;
  const u = (dx * ez - dz * ex) / det;
  if (t <= 0 || Math.abs(u) > hl) return null;
  return { t, u };
}
// 방향 벡터 d를 법선 n에 대해 반사.
function reflectDir(dx, dz, nx, nz) {
  const dn = dx * nx + dz * nz;
  return [dx - 2 * dn * nx, dz - 2 * dn * nz];
}
// 원(px,pz,r) vs AABB 콜라이더 목록: 밀어내기 후 위치 반환.
function resolveCircle(px, pz, r, boxes) {
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const b of boxes) {
      const cx = Math.min(Math.max(px, b.minX), b.maxX);
      const cz = Math.min(Math.max(pz, b.minZ), b.maxZ);
      let dx = px - cx, dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 < 1e-9) {
        // 중심이 박스 내부: 가장 얕은 축으로 밀어냄
        const left = px - b.minX, right = b.maxX - px, near = pz - b.minZ, far = b.maxZ - pz;
        const m = Math.min(left, right, near, far);
        if (m === left) px = b.minX - r; else if (m === right) px = b.maxX + r;
        else if (m === near) pz = b.minZ - r; else pz = b.maxZ + r;
      } else {
        const d = Math.sqrt(d2), push = (r - d) / d;
        px += dx * push; pz += dz * push;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return { x: px, z: pz };
}

/* ---------------- 셀프테스트 (콘솔) ---------------- */
function selfTest() {
  const log = [];
  const ok = (name, cond) => log.push((cond ? 'PASS' : 'FAIL') + '  ' + name);
  // 1) 반사: +X 진행, 45도 거울 => +Z
  let n = [-Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)];
  let r = reflectDir(1, 0, n[0], n[1]);
  ok('reflect +X -> +Z (45도)', Math.abs(r[0]) < 1e-6 && Math.abs(r[1] - 1) < 1e-6);
  // 2) 거울 교차: 원점 +X 레이, (5,0) 90도 세로 거울(hl=1) => t=5
  let hit = rayMirror(0, 0, 1, 0, 5, 0, Math.PI / 2, 1);
  ok('rayMirror hit t=5', hit && Math.abs(hit.t - 5) < 1e-6);
  // 3) 평행 거울 => 교차 없음
  ok('rayMirror parallel -> null', rayMirror(0, 0, 1, 0, 5, 0, 0, 1) === null);
  // 4) 세그먼트 밖 => 없음
  ok('rayMirror off-segment -> null', rayMirror(0, 0, 1, 0, 5, 3, Math.PI / 2, 0.5) === null);
  // 5) 충돌: 박스 안에 원 => 밖으로 밀려남
  const box = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  const res = resolveCircle(0, 0, 0.5, [box]);
  ok('resolveCircle pushes out', Math.abs(res.x) >= 1 - 1e-6 || Math.abs(res.z) >= 1 - 1e-6);
  // 6) 충돌: 자유 공간 => 변화 없음
  const free = resolveCircle(5, 5, 0.5, [box]);
  ok('resolveCircle free space', free.x === 5 && free.z === 5);
  // 7) 회귀: 열린 문틈은 통과 가능해야 한다 (상인방에 2D 콜라이더가 붙으면 영구히 막힘)
  const d0 = doors[0];
  d0.setOpen();
  let wx = 0, wz = -7;
  for (let i = 0; i < 24; i++) {
    wz -= 0.25;
    const r = resolveCircle(wx, wz, PLAYER_R, colliders);
    wx = r.x; wz = r.z;
  }
  ok('doorway passable after setOpen', wz <= -12.5);
  // 8) 심연/디딤돌: 틈 위는 추락, 디딤돌 위와 틈 밖은 안전 (임시 데이터로 검증 후 복구)
  const _pitsN = pits.length, _islandsN = islands.length;
  addPit(500, 500, 4, 4);            // 실제 레벨과 먼 임시 틈
  addIsland(500, 500, 1, 1);         // 그 안의 디딤돌
  ok('pit: 틈 위는 추락', overPit(501.5, 500) === true);
  ok('pit: 디딤돌 위는 안전', overPit(500, 500) === false);
  ok('pit: 틈 밖은 안전', overPit(510, 500) === false);
  pits.length = _pitsN; islands.length = _islandsN;
  // 테스트 부작용 되돌리기: 문은 여전히 잠긴 상태여야 함 (레버 풀 때 열려야 함)
  d0.open = false; d0.t = 0; d0.colActive = true; colliders.push(d0.col);
  const pass = log.every(l => l.startsWith('PASS'));
  console.log('%c[환경 self-test]', 'color:#ffd27a', pass ? '모두 통과 ✓' : '실패 있음 ✗');
  log.forEach(l => console.log('  ' + l));
  return pass;
}
window.selfTest = selfTest;

/* ============================================================
   31-laser.js — 빛의 정원: 광대(빛줄기) + 거울 2개 + 수정
   실시간 2D 광선 추적 → 거울 반사 → 수정 도달 시 개방
   퍼즐: 광선 경로 광대→거울1→거울2→수정 (반사 2회).
   거울 2개 모두 조절 가능하고 둘 다 제각각의 각이어야 수정에 도달 —
   한 거울만 돌리면 광선이 수정을 빗나간다.
   ============================================================ */
'use strict';

const CZ2 = ROOM_Z[3];                       // 빛의 정원(3호 방) 중심 z
const EMIT = { x: -7, z: CZ2 - 5, dx: 1, dz: 0 };    // 광대: 남서쪽, +X 방향
const CRY  = { x: -5, z: CZ2 + 2, r: 0.55 };         // 수정 (목표) — 거울2의 서쪽
const MIRROR_HL = 0.8;                                // 거울 반길이
let laserSolved = false;
const mirrors = [];          // {x,z,angle,hl,mesh,adjustable}
let beamSegs = [];           // 빛줄기 세그먼트 풀
let crystalMesh = null, crystalLight = null;

/* ---------------- 광선 추적 ---------------- */
// 레이(2D) vs 원(수정) 첫 교차 거리 | null
function rayCircle(ox, oz, dx, dz, cx, cz, r) {
  const ex = cx - ox, ez = cz - oz;
  const t = ex * dx + ez * dz;
  if (t < 0) return null;
  const d2 = ex * ex + ez * ez - t * t;
  if (d2 > r * r) return null;
  return t - Math.sqrt(r * r - d2);
}
// 레이(2D) vs 방 내부 AABB 탈출 거리
function rayBoxExit(ox, oz, dx, dz, b) {
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (b.maxX - ox) / dx);
  if (dx < -1e-9) t = Math.min(t, (b.minX - ox) / dx);
  if (dz > 1e-9) t = Math.min(t, (b.maxZ - oz) / dz);
  if (dz < -1e-9) t = Math.min(t, (b.minZ - oz) / dz);
  return t === Infinity ? 0 : Math.max(0, t);
}
// 광대→거울 반사 경로를 추적. {pts:[{x,z}...], hit:boolean}
function traceBeam() {
  const pts = [{ x: EMIT.x, z: EMIT.z }];
  let ox = EMIT.x, oz = EMIT.z, dx = EMIT.dx, dz = EMIT.dz;
  let hit = false;
  const bounds = { minX: -H, maxX: H, minZ: CZ2 - H, maxZ: CZ2 + H };
  for (let bounce = 0; bounce < 8; bounce++) {
    let bestT = Infinity, bestM = null;
    for (const m of mirrors) {
      const h = rayMirror(ox, oz, dx, dz, m.x, m.z, m.angle, m.hl);
      if (h && h.t > 1e-4 && h.t < bestT) { bestT = h.t; bestM = m; }
    }
    const ct = rayCircle(ox, oz, dx, dz, CRY.x, CRY.z, CRY.r);
    if (ct != null && ct < bestT) {                    // 수정이 거울보다 먼저
      pts.push({ x: ox + dx * ct, z: oz + dz * ct });
      hit = true; break;
    }
    if (bestM) {                                      // 거울 반사
      ox += dx * bestT; oz += dz * bestT;
      pts.push({ x: ox, z: oz });
      const th = bestM.angle;
      const r = reflectDir(dx, dz, -Math.sin(th), Math.cos(th));
      dx = r[0]; dz = r[1];
      ox += dx * 1e-3; oz += dz * 1e-3;               // 같은 거울 재교차 방지
    } else {                                          // 맞출 대상 없음 → 벽까지
      const t = rayBoxExit(ox, oz, dx, dz, bounds);
      pts.push({ x: ox + dx * t, z: oz + dz * t });
      break;
    }
  }
  return { pts, hit };
}

/* ---------------- 빛줄기 렌더 (세그먼트 풀) ---------------- */
function updateBeam() {
  const { pts, hit } = traceBeam();
  for (let i = 0; i < beamSegs.length; i++) {
    const seg = beamSegs[i];
    if (i < pts.length - 1) {
      const a = pts[i], b = pts[i + 1];
      const ddx = b.x - a.x, ddz = b.z - a.z;
      const len = Math.hypot(ddx, ddz);
      seg.visible = len > 1e-4;
      seg.position.set((a.x + b.x) / 2, 1.5, (a.z + b.z) / 2);
      seg.rotation.y = Math.atan2(-ddz, ddx);
      seg.scale.x = Math.max(len, 1e-4);
    } else seg.visible = false;
  }
  if (hit && !laserSolved) solveLaser();
}

/* ---------------- 거울 / 광대 / 수정 조립 ---------------- */
function makeMirror(x, z, angle, adjustable) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.5), mat(COL.stone));
  post.position.y = 0.55;
  g.add(post);
  const surf = new THREE.Mesh(
    new THREE.BoxGeometry(MIRROR_HL * 2, 0.9, 0.1),
    mat(COL.mirror, { emissive: 0x30404f, ei: 0.6 })
  );
  surf.position.y = 1.5;
  g.add(surf);
  g.position.set(x, 0, z);
  g.rotation.y = -angle;                    // 거울면 법선 = (-sinθ, 0, cosθ)
  scene.add(g);
  addColliderBox(x, z, 0.7, 0.7);
  const m = { x, z, angle, hl: MIRROR_HL, mesh: g, adjustable };
  mirrors.push(m);
  if (adjustable) {
    markInteractable(g, {
      prompt: () => '거울을 돌린다 (45°)',
      enabled: () => !laserSolved,
      action() {
        m.angle += Math.PI / 4;
        g.rotation.y = -m.angle;
        sfx('mirror');
        updateBeam();
      },
    });
  }
  return m;
}

function buildLaser() {
  // 광대 (빛을 쏘는 기구)
  const emit = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), mat(COL.stone));
  body.position.y = 1.5;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.3, 8),
    mat(COL.beam, { emissive: 0xcf9a30, ei: 1 }));
  lens.rotation.z = Math.PI / 2;            // +X를 향함
  lens.position.set(0.5, 1.5, 0);
  emit.add(body, lens);
  emit.position.set(EMIT.x - 0.4, 0, EMIT.z);
  scene.add(emit);
  addColliderBox(EMIT.x - 0.4, EMIT.z, 1, 1);

  // 거울 2개 — 둘 다 조절 가능, 둘 다 필수. 광선 경로: 광대→M1→M2→수정
  // M1(3, CZ2-5): +X→+Z 반사 (해 45°, 시작 -45°≡315° → 2회전)
  // M2(3, CZ2+2): +Z→-X 반사 (해 135°, 시작 45° → 2회전)
  makeMirror(3, CZ2 - 5, -Math.PI / 4, true);
  makeMirror(3, CZ2 + 2, Math.PI / 4, true);

  // 수정 (목표) — 받침 + 발광 오각체
  const ped = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 1.2), mat(COL.stone));
  ped.position.set(CRY.x, 0.5, CRY.z);
  scene.add(ped);
  addColliderBox(CRY.x, CRY.z, 1.2, 1.2);
  crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45),
    mat(COL.crystal, { emissive: 0x1a3a4f, ei: 0.5 }));
  crystalMesh.position.set(CRY.x, 1.5, CRY.z);
  scene.add(crystalMesh);
  crystalLight = new THREE.PointLight(0x7ad0ff, 0, 12);
  crystalLight.position.set(CRY.x, 2, CRY.z);
  scene.add(crystalLight);
  // 어두운 상태의 은은한 맥동
  animators.push((dt, t) => {
    if (!laserSolved) {
      crystalMesh.rotation.y += dt * 0.8;
      crystalMesh.material.emissiveIntensity = 0.4 + Math.sin(t * 2) * 0.2;
    }
  });

  // 빛줄기 세그먼트 풀 (최대 9 반사)
  const beamMat = new THREE.MeshBasicMaterial({ color: COL.beam });
  for (let i = 0; i < 10; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.07), beamMat);
    seg.visible = false;
    scene.add(seg);
    beamSegs.push(seg);
  }
  updateBeam();                             // 초기 광선 1회 추적
  laser = { mirrors, updateBeam };
}

/* ---------------- 풀이: 수정 개화 → 문 개방 ---------------- */
function solveLaser() {
  laserSolved = true;
  sfx('solve');
  crystalMesh.material = mat(COL.gold, { emissive: 0xcf9a30, ei: 1.4 });
  crystalLight.color.setHex(0xffd27a);
  crystalLight.intensity = 1.6;
  beamSegs.forEach(s => s.material.color.setHex(0xffd27a));
  animators.push((dt, t) => {
    crystalMesh.rotation.y += dt * 2;
    crystalLight.intensity = 1.4 + Math.sin(t * 4) * 0.4;
  });
  DOORS[3].setOpen();
  stage = 4;
  showDialogue([
    { text: '빛줄기가 수정에 도달한다.\n수정이 차갑던 어둠을 녹이며 타오른다.' },
    { speaker: '낡은 목소리', text: '"빛은 길들이는 것이 아니라, 유도하는 것이야.\n당신은 빛이 스스로 길을 찾게 해주었네."' },
  ], () => setObjective('메마른 분수로 간다 — 복도를 따라 북쪽으로'));
}
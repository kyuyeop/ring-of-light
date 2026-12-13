/* ============================================================
   10-world.js — wall/door/room/corridor 빌더 + 유적 레이아웃
   ============================================================ */
'use strict';

/* ---------------- 문 ---------------- */
function makeDoor(x, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(DW, DH, 0.6), mat(COL.door, { emissive: 0x2a2010, ei: 0.4 }));
  mesh.position.set(x, DH / 2, z);
  scene.add(mesh);
  // 문장(금테) 장식
  const trim = new THREE.Mesh(new THREE.BoxGeometry(DW + 0.3, 0.3, 0.7), mat(COL.gold, { emissive: 0x604010, ei: 0.6 }));
  trim.position.set(x, DH - 0.2, z);
  scene.add(trim);
  const col = { minX: x - DW / 2, maxX: x + DW / 2, minZ: z - 0.4, maxZ: z + 0.4 };
  colliders.push(col);
  const door = {
    mesh, trim, col, open: false, t: 0, colActive: true,
    setOpen() {
      if (this.open) return;
      this.open = true;
      if (this.colActive) { colliders.splice(colliders.indexOf(this.col), 1); this.colActive = false; }
      sfx('door');
    },
    update(dt) {
      if (this.open && this.t < 1) {
        this.t = Math.min(1, this.t + dt * 1.1);
        const y = (DH / 2) * (1 - this.t) + (-DH / 2 - 0.3) * this.t;
        this.mesh.position.y = y;
        // 금테는 문 상단에 붙어 문과 함께 내려가 바닥 아래로 사라진다 (문틈을 막지 않음)
        this.trim.position.y = y + (DH / 2 - 0.2);
      }
    },
  };
  doors.push(door);
  return door;
}

/* ---------------- 벽 (x축 방향, 중앙에 문틈 가능) ---------------- */
function wallX(cx, cz, len, gap) {
  // gap = {center, width} 이면 문틈 + 상인방
  if (!gap) {
    addBox(len, WH, T, COL.wall, cx, WH / 2, cz);
    return;
  }
  const gL = gap.center - gap.width / 2, gR = gap.center + gap.width / 2;
  const x0 = cx - len / 2, x1 = cx + len / 2;
  if (gL > x0) addBox(gL - x0, WH, T, COL.wall, (x0 + gL) / 2, WH / 2, cz);
  if (x1 > gR) addBox(x1 - gR, WH, T, COL.wall, (gR + x1) / 2, WH / 2, cz);
  // 상인방 (문틈 위) — 머리 위 장식일 뿐; 콜라이더는 2D(Y축 없음)라 붙이면 문틈이 영구히 막힌다
  addBox(gap.width, WH - DH, T, COL.wall2, gap.center, DH + (WH - DH) / 2, cz, { collide: false });
}
/* ---------------- 벽 (z축 방향) ---------------- */
function wallZ(cx, cz, len) {
  addBox(T, WH, len, COL.wall, cx, WH / 2, cz);
}

/* ----------------.floor (구멍=심연 제외하고 분해) ----------------
   직사각형 바닥에서 hole(심연) 직사각형들을 뺀 격자 셀들을 박스로 렌더. */
function addFloorWithHoles(cx, cz, holes) {
  const FX0 = cx - H - T, FX1 = cx + H + T, FZ0 = cz - H - T, FZ1 = cz + H + T;
  const xs = new Set([FX0, FX1]), zs = new Set([FZ0, FZ1]);
  for (const h of holes) { xs.add(h.minX); xs.add(h.maxX); zs.add(h.minZ); zs.add(h.maxZ); }
  const xArr = [...xs].sort((a, b) => a - b), zArr = [...zs].sort((a, b) => a - b);
  for (let i = 0; i < xArr.length - 1; i++) {
    for (let j = 0; j < zArr.length - 1; j++) {
      const x0 = xArr[i], x1 = xArr[i + 1], z0 = zArr[j], z1 = zArr[j + 1];
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      let covered = false;
      for (const h of holes) if (inRect(mx, mz, h)) { covered = true; break; }
      if (!covered) addBox(x1 - x0, 0.5, z1 - z0, COL.floor, mx, -0.25, mz, { collide: false });
    }
  }
}
/* 심연 테두리 (위험 표시 — 얇고 어두운 금빛 띠) */
function addPitRim(r) {
  const w = r.maxX - r.minX, d = r.maxZ - r.minZ, cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2;
  const t = 0.14;
  [[cx, r.minZ + t / 2, w, t], [cx, r.maxZ - t / 2, w, t],
   [r.minX + t / 2, cz, t, d], [r.maxX - t / 2, cz, t, d]].forEach(([x, z, bw, bd]) => {
    addBox(bw, 0.1, bd, 0x6a4a2a, x, 0.05, z, { collide: false });
  });
}
/* 디딤돌 (심연 안의 안전한 발판 — 바닥 높이의 낮은 돌판) */
function addIslandTile(x, z, w, d) {
  addBox(w, 0.12, d, COL.stone, x, 0.06, z, { collide: false });
  // 은은한 가장자리 빛 (안전 표시)
  addBox(w + 0.16, 0.06, d + 0.16, COL.gold, x, 0.02, z, { collide: false, emissive: 0x503808, ei: 0.5 });
}

/* ---------------- 방 빌더 ---------------- */
function buildRoom(cx, cz, opts) {
  opts = opts || {};
  const holes = (opts.holes || []).map(h => rectOf(h.x, h.z, h.w, h.d));
  // 심연/디딤돌 데이터 등록 — 바닥·이끼 빌더가 참조하므로 렌더보다 먼저
  for (const h of (opts.holes || [])) addPit(h.x, h.z, h.w, h.d);
  for (const isl of (opts.islands || [])) addIsland(isl.x, isl.z, isl.w, isl.d);
  // 바닥 (구멍=심연 제외)
  addFloorWithHoles(cx, cz, holes);
  // 이끼 장식 바닥 타일 (심연 위는 제외)
  for (let i = 0; i < 6; i++) {
    const mx = cx + (Math.random() * 2 - 1) * (H - 2);
    const mz = cz + (Math.random() * 2 - 1) * (H - 2);
    if (pitAt(mx, mz)) continue;
    addBox(1.6, 0.06, 1.6, COL.moss, mx, 0.03, mz, { collide: false });
  }
  const len = 2 * H + 2 * T;
  const gapS = opts.southDoor ? { center: cx, width: DW } : null;
  const gapN = opts.northDoor ? { center: cx, width: DW } : null;
  wallX(cx, cz - H - T / 2, len, gapS);   // 남벽
  wallX(cx, cz + H + T / 2, len, gapN);   // 북벽
  wallZ(cx - H - T / 2, cz, len);         // 서벽
  wallZ(cx + H + T / 2, cz, len);         // 동벽
  // 기둥 (구석 장식 + 충돌)
  if (opts.pillars) {
    const o = H - 2.5;
    [[-o, -o], [o, -o], [-o, o], [o, o]].forEach(([px, pz]) => {
      addBox(1.2, WH, 1.2, COL.pillar, cx + px, WH / 2, cz + pz);
    });
  }
  // 심연 테두리 + 디딤돌 타일 렌더
  for (const h of (opts.holes || [])) addPitRim(rectOf(h.x, h.z, h.w, h.d));
  for (const isl of (opts.islands || [])) addIslandTile(isl.x, isl.z, isl.w, isl.d);
}

/* ---------------- 복도 (두 방 연결) ---------------- */
function buildCorridor(zFrom, zTo) {
  const len = zFrom - zTo;
  const cz = (zFrom + zTo) / 2;
  addBox(DW + 2 * T, 0.5, len, COL.floor, 0, -0.25, cz, { collide: false });
  wallZ(-(DW / 2 + T / 2), cz, len);   // 좌측벽
  wallZ((DW / 2 + T / 2), cz, len);    // 우측벽
  return makeDoor(0, cz);
}

/* ----------------_shared 레이아웃 좌표 (퍼즐 빌더가 참조) ---------------- */
// 별의 성소: 3번째 별조각을 얹는 디딤돌 (심연 한가운데) — buildShards도 참조
// 틈 7.4×7.4 한가운데: 가장자리→조각 3.7m > 상호작용 사거리 3.6m → 점프 필수
const SHARD_ISLE = { dx: 5.2, dz: 5.2, w: 1.6, d: 1.6 };

/* ---------------- 전체 유적 조립 (10개 방) ---------------- */
function buildWorld() {
  const R = ROOM_Z;
  const FULL = 18;   // 방 통로 폭 (서벽~동벽 안쪽)

  // 0: 각성의 방 (북벽 막힘, 남문) — 레버 튜토리얼
  buildRoom(0, R[0], { southDoor: true, pillars: true });
  // 1: 메아리의 회랑 — 점프 입문 (가운데 틈 2.5m)
  buildRoom(0, R[1], { southDoor: true, northDoor: true, pillars: true,
    holes: [{ x: 0, z: R[1], w: FULL, d: 2.5 }] });
  // 2: 기호의 전당 — 문양 순서 (입구와 문양돌 사이 틈 2.5m)
  buildRoom(0, R[2], { southDoor: true, northDoor: true, pillars: true,
    holes: [{ x: 0, z: R[2] + 5.75, w: FULL, d: 2.5 }] });
  // 3: 빛의 정원 — 레이저/거울
  buildRoom(0, R[3], { southDoor: true, northDoor: true });
  // 4: 메마른 분수 — 분수대(심연)를 디딤돌 3점으로 건너기 (통로 폭 전체 = 우회 불가)
  buildRoom(0, R[4], { southDoor: true, northDoor: true,
    holes: [{ x: 0, z: R[4], w: FULL, d: 12 }],
    islands: [{ x: 0, z: R[4] + 3.5, w: 3, d: 2 },
              { x: 0, z: R[4], w: 3, d: 2 },
              { x: 0, z: R[4] - 3.5, w: 3, d: 2 }] });
  // 5: 별의 성소 — 별조각 3 + 제단 (3번째 조각은 심연 한가운데 디딤돌 위)
  buildRoom(0, R[5], { southDoor: true, northDoor: true, pillars: true,
    holes: [{ x: SHARD_ISLE.dx, z: R[5] + SHARD_ISLE.dz, w: 7.4, d: 7.4 }],
    islands: [{ x: SHARD_ISLE.dx, z: R[5] + SHARD_ISLE.dz, w: SHARD_ISLE.w, d: SHARD_ISLE.d }] });
  // 6: 울음골 — 틈 3연쇄 점프
  buildRoom(0, R[6], { southDoor: true, northDoor: true,
    holes: [{ x: 0, z: R[6] + 6.75, w: FULL, d: 2.5 },
            { x: 0, z: R[6] + 1.75, w: FULL, d: 2.5 },
            { x: 0, z: R[6] - 3.25, w: FULL, d: 2.5 }] });
  // 7: 심연의 메아리 — 넓은 틈 4.5m (달리기 점프 필수)
  buildRoom(0, R[7], { southDoor: true, northDoor: true,
    holes: [{ x: 0, z: R[7], w: FULL, d: 4.5 }] });
  // 8: 만년등의 앞마당 — 디딤돌 3개 위 기둥 스위치 (틈 건너 기둥을 눌러야 열림)
  buildRoom(0, R[8], { southDoor: true, northDoor: true, pillars: true,
    holes: [{ x: 0, z: R[8], w: FULL, d: 4 }],
    islands: [{ x: -4, z: R[8], w: 2.2, d: 2.2 },
              { x: 0, z: R[8], w: 2.2, d: 2.2 },
              { x: 4, z: R[8], w: 2.2, d: 2.2 }] });
  // 9: 만년등의 심장 (남벽 막힘) — 피날레
  buildRoom(0, R[9], { northDoor: true, pillars: true });

  // 복도 + 문 9개 (door i: 방 i ↔ 방 i+1)
  for (let i = 0; i < 9; i++) buildCorridor(R[i] - 10, R[i + 1] + 10);
  window.DOORS = doors.slice();

  // 각성의 방 장식: 깨어난 제단
  addBox(3, 1, 3, COL.stone, 0, 0.5, R[0] - 3);
}

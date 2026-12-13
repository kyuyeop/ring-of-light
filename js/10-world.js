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

/* ---------------- 방 빌더 ---------------- */
function buildRoom(cx, cz, opts) {
  opts = opts || {};
  // 바닥
  addBox(2 * H + 2 * T, 0.5, 2 * H + 2 * T, COL.floor, cx, -0.25, cz, { collide: false });
  // 이끼 장식 바닥 타일
  for (let i = 0; i < 6; i++) {
    const mx = cx + (Math.random() * 2 - 1) * (H - 2);
    const mz = cz + (Math.random() * 2 - 1) * (H - 2);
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

/* ---------------- 전체 유적 조립 ---------------- */
function buildWorld() {
  // 0: 각성의 방 (북벽 막힘, 남문)
  buildRoom(0, ROOM_Z[0], { southDoor: true, pillars: true });
  // 1: 기호의 전당
  buildRoom(0, ROOM_Z[1], { southDoor: true, northDoor: true, pillars: true });
  // 2: 빛의 정원
  buildRoom(0, ROOM_Z[2], { southDoor: true, northDoor: true });
  // 3: 별의 성소
  buildRoom(0, ROOM_Z[3], { southDoor: true, northDoor: true, pillars: true });
  // 4: 만년등의 심장 (남벽 막힘)
  buildRoom(0, ROOM_Z[4], { northDoor: true, pillars: true });

  // 복도 + 문 (각 방의 시험과 연결)
  buildCorridor(ROOM_Z[0] - 10, ROOM_Z[1] + 10);   // door0 -> 각성 레버
  buildCorridor(ROOM_Z[1] - 10, ROOM_Z[2] + 10);   // door1 -> 문양
  buildCorridor(ROOM_Z[2] - 10, ROOM_Z[3] + 10);   // door2 -> 빛
  buildCorridor(ROOM_Z[3] - 10, ROOM_Z[4] + 10);   // door3 -> 별조각
  // door0..door3 참조 저장
  window.DOORS = doors.slice();

  // 각성의 방 장식: 깨어난 제단
  addBox(3, 1, 3, COL.stone, 0, 0.5, ROOM_Z[0] - 3);
}

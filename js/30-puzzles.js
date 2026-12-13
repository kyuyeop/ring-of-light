/* ============================================================
   30-puzzles.js — 레버(0) · 문양 순서(2) · 별조각+제단(5) · 만년등(9)
   (점프 방 1·4·6·7·8은 32-jump.js)
   ============================================================ */
'use strict';

/* ---------------- 진행 상태 ---------------- */
const RUNE_ORDER = ['triangle', 'circle', 'star', 'square']; // 벽화가 보여주는 순서
const RUNE_PLACEMENT = ['circle', 'star', 'triangle', 'square']; // 돌 배치(뒤섞음)
let runeProgress = 0;
let runesSolved = false;
const runeStones = [];   // {mat, shape}
let shardsTaken = 0;
const shardMeshes = [];

/* =========================
   0호 방 — 각성의 방: 레버
   ========================= */
function buildLever0() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), mat(COL.stone));
  base.position.y = 0.15;
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), mat(COL.gold, { emissive: 0x604010, ei: 0.5 }));
  stick.geometry.translate(0, 0.55, 0);      // 힌지는 아래끝
  stick.position.y = 0.3;
  stick.rotation.z = -0.5;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), mat(COL.gold, { emissive: 0x8a5a15, ei: 0.8 }));
  knob.position.y = 1.12;
  stick.add(knob);
  g.add(base, stick);
  g.position.set(0, 1, ROOM_Z[0] - 3);       // 제단 위
  scene.add(g);

  let pulled = false;
  markInteractable(g, {
    prompt: () => '레버를 당긴다',
    enabled: () => !pulled,
    action() {
      pulled = true;
      sfx('lever');
      let k = 0;
      animators.push((dt) => {
        k = Math.min(1, k + dt * 3.5);
        stick.rotation.z = -0.5 + k * 1.0;
        if (k >= 1) return true;
      });
      DOORS[0].setOpen();
      stage = 1;
      showDialogue([
        { speaker: '낡은 목소리', text: '"여기서부터야. 시험은 열 번.\n첫 번째 시험은, 일어설 용기."' },
        { text: '돌 틈새로 먼지가 일어난다.\n복도 저편, 다음 시험의 회랑이 보인다.' },
      ], () => setObjective('메아리의 회랑으로 간다 — 복도를 따라 북쪽으로'));
    },
  });
}

/* =========================
   2호 방 — 기호의 전당: 문양 순서
   (입구와 문양돌 사이에 틈 2.5m — 뛰어넘어야 문양에 닿는다)
   ========================= */
function buildRunes() {
  const cz = ROOM_Z[2];

  // 벽화(서쪽 벽): 순서를 보여주는 비문
  const muralTex = makeCanvas(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a2a3c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#57576e'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    const step = w / 4;
    RUNE_ORDER.forEach((shape, i) => {
      drawSymbol(ctx, step * i + step / 2, h / 2, 26, shape, '#ffd27a');
      if (i < 3) { // 순서 화살표
        ctx.fillStyle = '#9a94a8';
        const ax = step * (i + 1) - 8;
        ctx.beginPath(); ctx.moveTo(ax, h / 2 - 6); ctx.lineTo(ax + 10, h / 2); ctx.lineTo(ax, h / 2 + 6); ctx.fill();
      }
    });
  });
  const mural = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 3),
    new THREE.MeshBasicMaterial({ map: muralTex })
  );
  mural.position.set(-H + 0.12, 3.6, cz);
  mural.rotation.y = Math.PI / 2;            // 동쪽(방 안)을 향함
  scene.add(mural);

  // 문양 돌 4개 — 문양면이 위를 향하므로, 받침을 0.8로 내려야 서 있는 시선(EYE 1.7)에서 심볼이 잘 보임
  RUNE_PLACEMENT.forEach((shape, i) => {
    const x = -6 + i * 4, z = cz + 2;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.5), mat(COL.stone));
    ped.position.set(x, 0.4, z);
    scene.add(ped);
    addColliderBox(x, z, 1.5, 1.5);

    const tex = makeCanvas(64, 64, (ctx) => drawSymbol(ctx, 32, 32, 22, shape, '#ffd27a'));
    const m = new THREE.MeshBasicMaterial({ map: tex, color: 0x555566 }); // 어두운 상태
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), m);
    face.rotation.x = -Math.PI / 2;          // 위를 향함
    face.position.set(x, 0.82, z);
    scene.add(face);
    runeStones.push({ m, shape });

    markInteractable(ped, {
      prompt: () => '문양에 손을 댄다',
      enabled: () => !runesSolved,
      action() { pressRune(i); },
    });
    markInteractable(face, {
      prompt: () => '문양에 손을 댄다',
      enabled: () => !runesSolved,
      action() { pressRune(i); },
    });
  });
}

function pressRune(i) {
  if (runesSolved) return;
  const shape = RUNE_PLACEMENT[i];
  if (shape === RUNE_ORDER[runeProgress]) {
    runeStones[i].m.color.setHex(0xffffff);  // 점등
    sfx('rune', runeProgress);
    runeProgress++;
    if (runeProgress === 4) {
      runesSolved = true;
      sfx('solve');
      DOORS[2].setOpen();
      stage = 3;
      showDialogue([
        { text: '네 문양이 동시에 빛내뿜는다.\n전당의 측문이 천천히 내려간다.' },
      ], () => setObjective('빛의 정원으로 간다 — 복도를 따라 북쪽으로'));
    }
  } else {
    sfx('wrong');
    toast('문양들이 어두워진다… 순서가 아니다.');
    runeProgress = 0;
    runeStones.forEach(s => s.m.color.setHex(0x555566));
  }
}

/* =========================
   5호 방 — 별의 성소: 별조각 3 + 별제단
   (3번째 조각은 심연 한가운데 디딤돌 위 — 점프해서 주워야 한다)
   ========================= */
function buildShards() {
  const cz = ROOM_Z[5];
  const spots = [
    { x: -7.8, z: cz - 7.8 },   // 서북 기둥 뒤
    { x: 8.0, z: cz - 7.6 },    // 동남 구석
    { x: SHARD_ISLE.dx, z: cz + SHARD_ISLE.dz, y: 1.6 }, // 심연 한가운데 디딤돌 위 (부유)
  ];
  spots.forEach((s, i) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32),
      mat(COL.gold, { emissive: 0xcf9a30, ei: 1 })
    );
    m.position.set(s.x, s.y != null ? s.y : 0.9, s.z);
    scene.add(m);
    shardMeshes.push(m);
    const ph = i * 2.1;
    animators.push((dt, t) => {
      m.rotation.y += dt * 1.6;
      m.position.y = (s.y != null ? s.y : 0.9) + Math.sin(t * 2 + ph) * 0.12;
    });
    markInteractable(m, {
      prompt: () => '별조각을 주운다',
      enabled: () => m.parent != null,
      action() {
        scene.remove(m);
        shardsTaken++;
        document.getElementById('shard-count').textContent = shardsTaken;
        sfx('shard');
        if (shardsTaken >= 3) toast('별조각 3/3 — 모두 모았다! 별제단에 바치자.');
        else toast(`별조각 (${shardsTaken}/3)`);
      },
    });
  });

  // 별제단 (중앙)
  const altar = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.6), mat(COL.stone));
  base.position.y = 0.55;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.3, 1.8), mat(COL.gold, { emissive: 0x503808, ei: 0.5 }));
  top.position.y = 1.25;
  altar.add(base, top);
  altar.position.set(0, 0, cz);
  scene.add(altar);
  addColliderBox(0, cz, 2.6, 2.6);

  markInteractable(altar, {
    prompt: () => '별제단에 바친다',
    enabled: () => stage === 5,
    action() {
      if (shardsTaken < 3) {
        sfx('wrong');
        toast(`조각이 부족하다… (별조각 ${shardsTaken}/3) 성소를 둘러보자.`);
        return;
      }
      sfx('solve');
      DOORS[5].setOpen();
      stage = 6;
      showDialogue([
        { text: '세 조각이 제단 위로 떠오른다.\n별빛이 길을 짜는다 — 다음 시험의 회로가 열린다.' },
      ], () => setObjective('울음골로 간다 — 복도를 따라 북쪽으로'));
    },
  });
}

/* =========================
   9호 방 — 만년등의 심장: 마지막 레버 + 엔딩
   ========================= */
function buildFinale() {
  const cz = ROOM_Z[9];

  // 만년등: 대좌 + 등잔
  addBox(3.4, 1.2, 3.4, COL.stone, 0, 0.6, cz);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.7, 0.8, 8), mat(COL.gold, { emissive: 0x402c08, ei: 0.4 }));
  bowl.position.set(0, 1.6, cz);
  scene.add(bowl);
  const flame = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55),
    new THREE.MeshBasicMaterial({ color: 0x2a2a3a })   // 꺼진 상태
  );
  flame.position.set(0, 2.5, cz);
  scene.add(flame);

  // 마지막 레버
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), mat(COL.stone));
  base.position.y = 0.15;
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), mat(COL.gold, { emissive: 0x604010, ei: 0.5 }));
  stick.geometry.translate(0, 0.55, 0);
  stick.position.y = 0.3;
  stick.rotation.z = -0.5;
  g.add(base, stick);
  g.position.set(2.6, 0, cz + 2.6);
  scene.add(g);

  let pulled = false;
  markInteractable(g, {
    prompt: () => '마지막 레버를 당긴다',
    enabled: () => !pulled && stage === 9,
    action() {
      pulled = true;
      sfx('finale');
      let k = 0;
      animators.push((dt) => {
        k = Math.min(1, k + dt * 3);
        stick.rotation.z = -0.5 + k * 1.0;
        if (k >= 1) return true;
      });
      // 만년등 점등
      flame.material = new THREE.MeshBasicMaterial({ color: COL.gold });
      const light = new THREE.PointLight(0xffd27a, 0, 60);
      light.position.set(0, 3, cz);
      scene.add(light);
      // 모은 빛 3개가 만년등을 맴돈다
      const orbs = [];
      for (let i = 0; i < 3; i++) {
        const o = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
        scene.add(o);
        orbs.push(o);
      }
      animators.push((dt, t) => {
        light.intensity = Math.min(2.2, light.intensity + dt * 1.2);
        flame.rotation.y += dt * 2;
        flame.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
        orbs.forEach((o, i) => {
          const a = t * 1.2 + i * Math.PI * 2 / 3;
          o.position.set(Math.cos(a) * 2.2, 2.5 + Math.sin(t * 2 + i) * 0.3, cz + Math.sin(a) * 2.2);
        });
      });
      showDialogue([
        { speaker: '낡은 목소리', text: '"이제, 기억해.\n빛은 사라진 게 아니야. 당신이 다시 찾아준 것뿐이야."' },
        { text: '만년등이 타오른다.\n가라앉던 환경이 별의 궤도로 다시 오른다.' },
      ], showEnding);
    },
  });
}

/* ---------------- 조립 ---------------- */
function buildPuzzles() {
  buildLever0();
  buildRunes();
  buildShards();
  buildFinale();
  buildJumpRooms();          // 32-jump.js — 점프 방 트리거/스위치
}
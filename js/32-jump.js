/* ============================================================
   32-jump.js — 점프 방: 심연/디딤돌 도달 트리거(1·4·6·7) + 기둥 스위치(8)
   점프 방의 '시험'은 틈 자체 — 남쪽(진행 방향)에 도달하면 클리어 트리거가 발동한다.
   지오메트리는 10-world.js(buildWorld)가 만들고, 여기서는 로직(존/스위치)만 얹는다.
   ============================================================ */
'use strict';

// 점프 방 클리어: 스테이지 상승 + 해당 문 개방 + 대사/목표
function jumpRoomClear(i, lines, objective) {
  stage = i + 1;
  DOORS[i].setOpen();
  showDialogue(lines, () => setObjective(objective));
}

function buildJumpRooms() {
  const R = ROOM_Z;
  const W = 2 * H;                 // 방 통폭 — 존은 방 전체 너트로 잡는다 (플레이어는 항상 벽 안)

  /* 1: 메아리의 회랑 — 점프 입문 (가운데 틈 2.5m) */
  addZone(0, R[1] + 7, W, 3, () =>
    toast('앞에 심연이 놓였다 — Space / 점프 버튼으로 뛰어넘자!'));
  addZone(0, R[1] - 6.5, W, 4, () =>
    jumpRoomClear(1,
      [{ text: '발밑이 트인 틈을 가볍게 뛰어넘었다.\n메아리의 회랑이 첫 점프를 환호한다.' }],
      '기호의 전당으로 간다 — 복도를 따라 북쪽으로'));

  /* 4: 메마른 분수 — 디딤돌 3점_hop (틈 통폭 전체, 우회 불가) */
  addZone(0, R[4] + 7.5, W, 3, () =>
    toast('낡은 디딤돌들 — 분수대 위 돌에서 돌로 뛰어넘자!'));
  addZone(0, R[4] - 7.5, W, 3, () =>
    jumpRoomClear(4,
      [{ text: '메마른 분수의 디딤돌을 하나씩 건너왔다.\n갈라진 분수대 아래, 낡은 메아리가 일어난다.' }],
      '별의 성소로 간다 — 복도를 따라 북쪽으로'));

  /* 6: 울음골 — 틈 3연쇄 (각 2.5m, 띠 2.5m) */
  addZone(0, R[6] - 6.5, W, 4, () =>
    jumpRoomClear(6,
      [{ text: '세 개의 틈, 세 번의 도약.\n울음골은 침묵한다 — 네 발자국을 확인했으므로.' }],
      '심연의 메아리로 간다 — 복도를 따라 북쪽으로'));

  /* 7: 심연의 메아리 — 넓은 틈 4.5m (달리기 점프 필수) */
  addZone(0, R[7] + 7, W, 3, () =>
    toast('넓은 심연 — 제자리 점프로는 못 건넌다. 달리기(Shift / 조이스틱 끝까지) 후 점프!'));
  addZone(0, R[7] - 6, W, 5, () =>
    jumpRoomClear(7,
      [{ text: '달리면서 날아 넓은 심연을 넘었다.\n심연의 메아리가 경이로움으로 네 점프를 비춘다.' }],
      '만년등의 앞마당으로 간다 — 복도를 따라 북쪽으로'));

  buildPillarSwitches();
}

/* 8: 만년등의 앞마당 — 디딤돌 3개 위 기둥 스위치
   스위치는 디딤돌 위에 서 있을 때만 반응한다:
   틈 가장자리(발밑이 디딤돌 아님)에서는 레이스캐스트(3.6m)가 닿아도 enabled가 막아 점프 필수화. */
function buildPillarSwitches() {
  const cz = ROOM_Z[8];
  let pressed = 0;
  [-4, 0, 4].forEach(x => {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.5), mat(COL.pillar));
    post.position.y = 0.65;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22),
      mat(COL.gold, { emissive: 0x604010, ei: 0.5 }));
    orb.position.y = 1.45;
    g.add(post, orb);
    g.position.set(x, 0, cz);
    scene.add(g);

    let done = false;
    markInteractable(g, {
      prompt: () => '기둥 스위치를 누른다',
      // 자기 디딤돌 위에서만 반응: 디딤돌 위는 기둥에서 ≤1.56m, 틈 가장자리는 ≥2m → 1.9m로 분리.
      // (가장자리에서 레이스캐스트 3.6m가 닿아도 막고, 한 디딤돌에서 세 스위치를 몰래 누르는 것도 차단)
      enabled: () => !done && Math.hypot(player.x - x, player.z - cz) < 1.9,
      action() {
        done = true;
        pressed++;
        sfx('rune', pressed);
        orb.material = mat(COL.gold, { emissive: 0xcf9a30, ei: 1.2 });
        animators.push((dt) => { orb.rotation.y += dt * 2; });
        if (pressed === 3) {
          sfx('solve');
          stage = 9;
          DOORS[8].setOpen();
          showDialogue([
            { text: '세 기둥 스위치가 동시에 빛내뿜는다.\n앞마당의 측문이 천천히 내려간다 — 만년등의 심장이 눈앞이다.' },
          ], () => setObjective('만년등의 심장 — 마지막 빛을 켠다'));
        } else {
          toast(`기둥 스위치 (${pressed}/3)`);
        }
      },
    });
  });
}
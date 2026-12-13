/* ============================================================
   20-player.js — 입력·포인터고정·이동·충돌·상호작용 레이스캐스트
   ============================================================ */
'use strict';

const raycaster = new THREE.Raycaster();
raycaster.far = 3.6;
let currentInteract = null;

// 점프(수직): jumpY = 바닥 기준 높이, jumpVel = 수직 속도
const JUMP_V = 7, GRAV = 20;
let jumpVel = 0, jumpY = 0;
function tryJump() {
  if (state === 'playing' && jumpY <= 0) jumpVel = JUMP_V;
}

// 행동: 대화 중이면 넘기고, 플레이 중이면 상호작용 (키보드 E / 터치 버튼 공용)
function tryInteract() {
  if (state === 'dialogue') { advanceDialogue(); return; }
  if (state === 'playing' && currentInteract && currentInteract.enabled()) currentInteract.action();
}

function initInput() {
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === 'KeyE') { tryInteract(); e.preventDefault(); }
    else if (e.code === 'Space') {
      // Space: 대화 중에는 넘기고, 플레이 중에는 점프
      if (state === 'dialogue') advanceDialogue(); else tryJump();
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  // 포인터 고정 (데스크톱 전용 — 터치는 오른쪽 드래그로 시점 조작)
  canvas.addEventListener('click', () => {
    if (IS_TOUCH) return;
    if (state === 'playing' && document.pointerLockElement !== canvas) lockPointer();
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (!locked && state === 'playing') { state = 'paused'; showPause(true); }
    else if (locked && state === 'paused') { state = 'playing'; showPause(false); }
  });
  document.addEventListener('mousemove', e => {
    if (document.pointerLockElement !== canvas) return;
    const s = 0.0065;
    yaw -= e.movementX * s;
    pitch -= e.movementY * s;
    const lim = Math.PI / 2 - 0.05;
    pitch = Math.max(-lim, Math.min(lim, pitch));
  });
}

/* ---------------- 이동 + 충돌 ---------------- */
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function updatePlayer(dt) {
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  if (state !== 'playing') {
    jumpY = 0; jumpVel = 0;
    camera.position.set(player.x, EYE, player.z);
    return;
  }

  camera.getWorldDirection(_fwd); _fwd.y = 0;
  if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1);
  _fwd.normalize();
  _right.crossVectors(_fwd, _up).normalize();

  let mx = 0, mz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) mz += 1;
  if (keys['KeyS'] || keys['ArrowDown']) mz -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  if (IS_TOUCH) { mx += touchMove.x; mz += touchMove.z; }

  if (mx || mz) {
    const speed = (keys['ShiftLeft'] || keys['ShiftRight'] || touchRun) ? RUN : WALK;
    const len = Math.hypot(mx, mz);
    const k = len > 1 ? 1 / len : 1;   // keyboard 대각선만 정규화 — 터치 조이스틱은 아날로그 속도 유지
    const vx = (_fwd.x * mz + _right.x * mx) * k;
    const vz = (_fwd.z * mz + _right.z * mx) * k;
    let nx = player.x + vx * speed * dt;
    let nz = player.z + vz * speed * dt;
    const res = resolveCircle(nx, nz, PLAYER_R, colliders);
    player.x = res.x; player.z = res.z;
  }

  // 점프 물리: 점프 후 포물선 운동, 바닥 복귀 시 착지
  if (jumpY > 0 || jumpVel > 0) {
    jumpVel -= GRAV * dt;
    jumpY += jumpVel * dt;
    if (jumpY <= 0) { jumpY = 0; jumpVel = 0; }
  }

  // 심연: 착지 상태(공중 아님)에서 틈 위(디딤돌 아님)면 추락 → 마지막 안전한 자리로 부드럽게 리스폰
  if (jumpY <= 0) {
    if (overPit(player.x, player.z)) {
      player.x = lastSafe.x; player.z = lastSafe.z;
      jumpVel = 0;
      toast('심연이 당신을 안전한 자리로 돌려보낸다.');
      sfx('fall');
    } else {
      lastSafe.x = player.x; lastSafe.z = player.z;   // 안전한 바닥에 발 디딜 때마다 기록
    }
  }

  // 도달 트리거 (1회성): 플레이어가 존에 들어오면 발동
  for (const z of zones) {
    if (!z.fired && inRect(player.x, player.z, z)) { z.fired = true; z.fn(); }
  }

  camera.position.set(player.x, EYE + jumpY, player.z);
}

/* ---------------- 상호작용 레이스캐스트 ---------------- */
const _wp = new THREE.Vector3();
function updateInteraction() {
  const promptEl = document.getElementById('prompt');
  currentInteract = null;
  if (state !== 'playing') {
    // 대화 중에는 조준기 옆에 '계속' 상자 (터치에서는 탭으로 대화를 넘김 — '탭' 접두어는 생략)
    if (state === 'dialogue') {
      promptEl.innerHTML = IS_TOUCH ? '계속' : '<b>E</b> 계속';
      promptEl.classList.add('show');
    } else {
      promptEl.classList.remove('show');
    }
    return;
  }

  raycaster.setFromCamera({ x: 0, y: 0 }, camera);
  const targets = interactMeshes.filter(m => m.userData.inter && m.userData.inter.enabled());
  const hits = raycaster.intersectObjects(targets, false);
  let inter = hits.length ? hits[0].object.userData.inter : null;

  // 조준이 빗나가도: 가까이+정면(60도) 대상은 자동 인식 (높이가 제각각인 오블젝 대응)
  if (!inter) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);   // 수평 시선 방향
    let bestD = 2.6;
    for (const m of targets) {
      m.getWorldPosition(_wp);
      const dx = _wp.x - player.x, dz = _wp.z - player.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD) continue;
      if (d > 0.8 && (dx * fx + dz * fz) / d < 0.5) continue;
      bestD = d;
      inter = m.userData.inter;
    }
  }

  if (inter) {
    currentInteract = inter;
    promptEl.innerHTML = IS_TOUCH ? inter.prompt() : '<b>E</b> ' + inter.prompt();
    promptEl.classList.add('show');
  } else {
    promptEl.classList.remove('show');
  }
}

/* ---------------- 상호작용 등록 헬퍼 ---------------- */
function markInteractable(group, inter) {
  inter.enabled = inter.enabled || (() => true);
  group.traverse(o => { if (o.isMesh) { o.userData.inter = inter; interactMeshes.push(o); } });
  interactables.push(inter);
}

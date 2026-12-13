/* ============================================================
   50-main.js —_entry_ · 사운드 합성 · 게임 루프 · UI 연결
   ============================================================ */
'use strict';

/* ---------------- 사운드 (Web Audio 합성, 에셋 없음) ---------------- */
let AC = null;
function audio() {
  if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
// 기본 파형: 주파수 f, 길이 dur초, 지연 delay초, 선택적으로 slideTo로 글라이드
function tone(f, dur, type, vol, delay, slideTo) {
  const ac = audio();
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(f, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function sfx(name, arg) {
  try {
    switch (name) {
      case 'lever':   tone(160, 0.12, 'square', 0.1, 0, 90); tone(70, 0.22, 'triangle', 0.16, 0.05); break;
      case 'rune': {  const f = [523, 587, 659, 784][arg % 4]; tone(f, 0.35, 'sine', 0.14); tone(f * 2, 0.25, 'sine', 0.05, 0.02); break; }
      case 'wrong':   tone(180, 0.3, 'sawtooth', 0.09, 0, 70); break;
      case 'solve':   tone(660, 0.4, 'sine', 0.13); tone(880, 0.5, 'sine', 0.13, 0.12); tone(1320, 0.6, 'sine', 0.06, 0.24); break;
      case 'door':    tone(90, 0.7, 'triangle', 0.16, 0, 55); break;
      case 'shard':   tone(1046, 0.15, 'sine', 0.12); tone(1568, 0.25, 'sine', 0.1, 0.08); break;
      case 'mirror':  tone(880, 0.08, 'square', 0.05, 0, 1200); break;
      case 'fall':    tone(320, 0.5, 'sine', 0.09, 0, 70); break;   // abyss fall: soft descending glide
      case 'finale':  [220, 277, 330, 440].forEach((f, i) => tone(f, 2.2, 'sine', 0.09, i * 0.12)); break;
    }
  } catch (e) { /* 오디오 불가 환경 무시 */ }
}

/* ---------------- 일시정지 오버레이 ---------------- */
function showPause(on) {
  document.getElementById('pause').classList.toggle('hidden', !on);
}

/* ---------------- 게임 루프 ---------------- */
let lastT = 0, elapsed = 0, shardsHudShown = false;
function loop(now) {
  requestAnimationFrame(loop);
  const t = now / 1000;
  const dt = Math.min(0.05, t - lastT);
  lastT = t;

  if (state !== 'paused') {
    elapsed += dt;
    for (const d of doors) d.update(dt);
    for (let i = animators.length - 1; i >= 0; i--) {
      if (animators[i](dt, elapsed)) animators.splice(i, 1);
    }
    updatePlayer(dt);
    updateInteraction();
  }
  // 별의 성소(5호 방) 진입 시 별조각 HUD 표시
  if (!shardsHudShown && stage >= 5) {
    shardsHudShown = true;
    document.getElementById('shards').style.display = 'block';
  }
  renderer.render(scene, camera);
}

/* ---------------- 시작 ---------------- */
function startGame() {
  audio();                                   // 사용자 제스처에서 오디오 해제
  enterFullscreen();                         // 시작 버튼 클릭 = 사용자 제스처 → 전체화면 요청
  document.getElementById('title').classList.add('hidden');
  state = 'playing';
  if (!IS_TOUCH) lockPointer();              // 터치는 포인터고정 없음 — 드래그로 시점 조작
  setObjective('제단 위의 레버를 당긴다');
  showDialogue([
    { text: '차가운 돌 바닥. 눈앞은 검다.\n손끝에서 아주 옅은 온기가 올라온다.\n— 아직 무언가는 살아 있다.' },
    { text: IS_TOUCH
      ? '(왼쪽 조이스틱 이동 — 끝까지 밀면 달리기 · 오른쪽 드래그 시점 · 조준기 옆 상자 탭해 상호작용 · 점프 버튼으로 점프)'
      : '(WASD 이동 · 마우스 시점 · E 상호작용 · Shift 달리기 · Space 점프)' },
    { text: '앞으로 여덟 개의 시험이 놓여 있다.\n바닥이 무너져 트인 곳(심연)은 점프와 디딤돌로 건너자.' },
  ], null);
}

/* ---------------- 초기화 ---------------- */
function init() {
  initRenderer();
  initLights();
  initStars();
  buildWorld();
  buildPuzzles();
  buildLaser();
  initInput();
  if (IS_TOUCH) initTouch();

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-restart').addEventListener('click', () => location.reload());
  // 전체 화면 토글 버튼 (API 미지원 기기 — iOS 사파리 등 — 에서는 숨김)
  const fsBtn = document.getElementById('btn-fs');
  if (CAN_FULLSCREEN) {
    fsBtn.classList.add('on');
    fsBtn.addEventListener('click', toggleFullscreen);
  }
  // 일시정지 화면 클릭 → 데스크톱은 포인터 재고정, 터치는 바로 재개
  document.getElementById('pause').addEventListener('click', () => {
    if (state !== 'paused') return;
    if (IS_TOUCH) { state = 'playing'; showPause(false); }
    else lockPointer();
  });
  // 대화 상자 클릭으로도 진행 (포인터 해체 상태 대비)
  document.getElementById('dialogue').addEventListener('click', advanceDialogue);

  selfTest();
  requestAnimationFrame(loop);
}
init();
/* ============================================================
   25-touch.js — 모바일 터치 조작 (조이스틱·시점 드래그·행동/일시정지 버튼)
   00-core.js의 IS_TOUCH가 켜진 경우에만 50-main.js가 호출한다.
   ============================================================ */
'use strict';

function initTouch() {
  document.getElementById('touch-ui').style.display = 'block';

  // 타이틀 조작 안내를 터치용으로 교체
  document.querySelector('#title .controls').innerHTML =
    '<div><b>왼쪽 조이스틱</b></div><div>이동 — 끝까지 밀면 달리기</div>' +
    '<div><b>오른쪽 드래그</b></div><div>시점 돌리기</div>' +
    '<div><b>조준기 옆 상자</b></div><div>상호작용 / 대화 넘기기</div>' +
    '<div><b>점프 버튼</b></div><div>점프</div>' +
    '<div><b>⏸ 버튼</b></div><div>일시정지</div>';
  document.querySelector('#dialogue .hint').innerHTML = '계속하려면 화면을 탭';

  /* ---- 조이스틱 (왼쪽 하단 고정) ---- */
  const base = document.getElementById('stick-base');
  const knob = document.getElementById('stick-knob');
  const R = 52;                       // 노브 최대 변위(px)
  let stickId = null;

  function stickVec(t) {
    const r = base.getBoundingClientRect();
    let dx = t.clientX - (r.left + r.width / 2);
    let dy = t.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    touchRun = d >= R * 0.9;             // Joystick pushed all the way = run (required for running jumps)
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    touchMove.x = dx / R;
    touchMove.z = -dy / R;
  }
  function stickEnd() {
    stickId = null;
    touchRun = false;
    knob.style.transform = 'translate(0,0)';
    touchMove.x = 0; touchMove.z = 0;
  }

  /* ---- 시점 드래그 (오른쪽 60% 영역) ---- */
  const look = document.getElementById('look-area');
  let lookId = null, lookX = 0, lookY = 0;
  const LOOK_SENS = 0.011;

  function lookMove(t) {
    yaw -= (t.clientX - lookX) * LOOK_SENS;
    pitch -= (t.clientY - lookY) * LOOK_SENS;
    const lim = Math.PI / 2 - 0.05;
    pitch = Math.max(-lim, Math.min(lim, pitch));
    lookX = t.clientX; lookY = t.clientY;
  }

  /* ---- 멀티터치 라우팅: 손가락별 touch identifier로 추적 ---- */
  window.addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      if (stickId === null && (t.target === base || base.contains(t.target))) {
        stickId = t.identifier; stickVec(t);
      } else if (lookId === null && (t.target === look || look.contains(t.target))) {
        lookId = t.identifier; lookX = t.clientX; lookY = t.clientY;
      }
    }
  }, { passive: true });

  window.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickVec(t); e.preventDefault(); }
      else if (t.identifier === lookId) { lookMove(t); e.preventDefault(); }
    }
  }, { passive: false });

  function onTouchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) stickEnd();
      else if (t.identifier === lookId) lookId = null;
    }
  }
  window.addEventListener('touchend', onTouchEnd);
  window.addEventListener('touchcancel', onTouchEnd);

  /* ---- 조준기 옆 행동 상자 탭 (E 키 대체) ---- */
  document.getElementById('prompt').addEventListener('touchstart', e => {
    e.preventDefault();
    tryInteract();
  });

  /* ---- 점프 버튼 (Space 키 대체) ---- */
  document.getElementById('btn-jump').addEventListener('touchstart', e => {
    e.preventDefault();
    tryJump();
  });

  /* ---- 일시정지 버튼 ---- */
  document.getElementById('btn-pause-touch').addEventListener('touchstart', e => {
    e.preventDefault();
    if (state === 'playing') {
      stickEnd(); lookId = null;
      state = 'paused'; showPause(true);
    }
  });
}
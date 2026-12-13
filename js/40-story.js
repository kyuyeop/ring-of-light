/* ============================================================
   40-story.js — 대화 상자 · 토스트 · 목표 · 엔딩
   ============================================================ */
'use strict';

let dlgLines = [], dlgIdx = 0, dlgCb = null;
let toastTimer = null;

/* ---------------- 대화 ---------------- */
function showDialogue(lines, cb) {
  dlgLines = lines;
  dlgIdx = 0;
  dlgCb = cb || null;
  state = 'dialogue';
  document.getElementById('dialogue').style.display = 'block';
  renderDialogueLine();
}

function renderDialogueLine() {
  const line = dlgLines[dlgIdx];
  const sp = document.getElementById('dlg-speaker');
  sp.textContent = line.speaker || '';
  sp.style.display = line.speaker ? '' : 'none';
  document.getElementById('dlg-text').textContent = line.text;
}

function advanceDialogue() {
  if (state !== 'dialogue') return;
  dlgIdx++;
  if (dlgIdx < dlgLines.length) { renderDialogueLine(); return; }
  document.getElementById('dialogue').style.display = 'none';
  const cb = dlgCb;
  dlgCb = null;
  state = 'playing';
  if (cb) cb();
}

/* ---------------- 토스트 / 목표 ---------------- */
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function setObjective(text) {
  document.getElementById('objective-text').textContent = text;
}

/* ---------------- 엔딩 ---------------- */
function showEnding() {
  state = 'ending';
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('ending-story').textContent =
    '만년등의 빛이 관측소를 감싸고, 가라앉던 유적이 별의 궤도로 다시 오른다.\n' +
    '아래 세상에서 밤이 밝아진다.\n' +
    '빛의 새김의 임무는 끝났다.\n\n' +
    '플레이해주셔서 감사합니다.';
  document.getElementById('ending').classList.remove('hidden');
}
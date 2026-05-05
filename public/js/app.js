/**
 * app.js — Main application bootstrap and event wiring
 */

(async () => {
  // ── Loading screen ─────────────────────────────────────────────────────────
  const fill  = document.getElementById('loadingFill');
  const label = document.getElementById('loadingLabel');

  function setLoad(pct, msg) {
    fill.style.width = pct + '%';
    label.textContent = msg;
  }

  setLoad(15, 'Setting up UI…');
  await tick(80);

  // ── Init UI ────────────────────────────────────────────────────────────────
  UI.initNav();
  UI.buildReference();
  setLoad(40, 'Loading ASL model…');
  await tick(100);

  // ── Settings ───────────────────────────────────────────────────────────────
  UI.initSettings(
    (ms)   => CameraModule.setHoldMs(ms),
    (conf) => { /* re-init camera with new conf if running */ }
  );

  document.getElementById('showSkeleton').addEventListener('change', (e) => {
    CameraModule.setShowSkeleton(e.target.checked);
  });

  setLoad(65, 'Checking API…');

  // ── API health ─────────────────────────────────────────────────────────────
  await AI.checkHealth();

  setLoad(85, 'Almost ready…');
  await tick(200);

  // ── Camera events ──────────────────────────────────────────────────────────
  CameraModule.setOnLetter((letter) => {
    UI.appendLetter(letter);
    if (UI.getSettings().sound) UI.playClick();
    UI.toast(letter === 'SPACE' ? 'Space' : '+ ' + letter, 900);
  });

  CameraModule.setOnDetect((letter, conf) => {
    // nothing extra needed — UI is updated in camera.js
  });

  // ── Camera button ──────────────────────────────────────────────────────────
  document.getElementById('btnCam').addEventListener('click', () => {
    if (CameraModule.isRunning()) {
      CameraModule.stop();
    } else {
      const conf = parseFloat(document.getElementById('detConf').value);
      CameraModule.start(conf);
    }
  });

  // ── Snapshot ───────────────────────────────────────────────────────────────
  document.getElementById('btnSnap').addEventListener('click', () => {
    CameraModule.snapshot();
  });

  // ── Phrase actions ─────────────────────────────────────────────────────────
  document.getElementById('btnBs').addEventListener('click', () => UI.backspace());
  document.getElementById('btnClear').addEventListener('click', () => {
    UI.clear();
    UI.setAIResult('');
    document.getElementById('aiActions').style.display = 'none';
  });

  document.getElementById('btnCopy').addEventListener('click', () => {
    navigator.clipboard.writeText(UI.getPhrase()).then(() => UI.toast('Phrase copied'));
  });

  // ── Task selection ─────────────────────────────────────────────────────────
  let activeTask = 'expand';
  document.querySelectorAll('.task-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.task-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTask = btn.dataset.task;
    });
  });

  // ── Send to AI ─────────────────────────────────────────────────────────────
  document.getElementById('btnSend').addEventListener('click', async () => {
    const text = UI.getPhrase().trim();
    if (!text) return;

    const settings = UI.getSettings();
    let result;

    if (settings.streaming) {
      result = await AI.processStream(text, activeTask);
    } else {
      result = await AI.process(text, activeTask);
    }

    if (result) {
      if (settings.autoSave) {
        await AI.saveHistory(text, result, activeTask);
      }
      document.getElementById('aiActions').style.display = 'flex';
    }
  });

  // ── AI actions ─────────────────────────────────────────────────────────────
  document.getElementById('btnCopyAI').addEventListener('click', () => {
    const text = document.getElementById('aiResult').textContent;
    navigator.clipboard.writeText(text).then(() => UI.toast('Response copied'));
  });

  document.getElementById('btnSaveHistory').addEventListener('click', async () => {
    const signed = UI.getPhrase().trim();
    const result = document.getElementById('aiResult').textContent;
    if (!signed || !result) return;
    await AI.saveHistory(signed, result, activeTask);
    UI.toast('Saved to history');
  });

  // ── History panel ──────────────────────────────────────────────────────────
  document.querySelector('[data-panel="history"]').addEventListener('click', async () => {
    const items = await AI.loadHistory();
    UI.renderHistory(items);
  });

  document.getElementById('btnClearHistory').addEventListener('click', async () => {
    await AI.clearHistory();
    UI.renderHistory([]);
    UI.toast('History cleared');
  });

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement.tagName.toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      UI.backspace();
    }
    if (e.key === 'Enter' && UI.getPhrase().trim()) {
      const settings = UI.getSettings();
      const text = UI.getPhrase().trim();
      if (settings.streaming) {
        AI.processStream(text, activeTask);
      } else {
        AI.process(text, activeTask);
      }
    }
    if (e.key === ' ' && e.ctrlKey) {
      e.preventDefault();
      if (CameraModule.isRunning()) CameraModule.stop();
      else CameraModule.start();
    }
  });

  // ── Done ───────────────────────────────────────────────────────────────────
  setLoad(100, 'Ready');
  await tick(300);

  document.getElementById('loadingScreen').classList.add('fade');
  document.getElementById('app').classList.add('visible');
  await tick(500);
  document.getElementById('loadingScreen').style.display = 'none';

  // ── Helpers ────────────────────────────────────────────────────────────────
  function tick(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
})();

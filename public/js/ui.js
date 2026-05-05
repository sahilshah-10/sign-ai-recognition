/**
 * ui.js — DOM helpers, toast, panel switching, phrase state
 */

const UI = (() => {
  // ── Toast ──────────────────────────────────────────────────────────────────
  let toastTimer = null;
  function toast(msg, duration = 2200) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  // ── Panel navigation ───────────────────────────────────────────────────────
  function initNav() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = btn.dataset.panel;
        document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('panel-' + panel).classList.add('active');
      });
    });
  }

  // ── Phrase state ───────────────────────────────────────────────────────────
  let phrase = '';

  function getPhrase() { return phrase; }

  function setPhrase(p) {
    phrase = p;
    const display = document.getElementById('phraseDisplay');
    if (!p) {
      display.innerHTML = '<span class="ph-text">Start signing…</span><span class="cursor-blink"></span>';
    } else {
      display.innerHTML = escHtml(p) + '<span class="cursor-blink"></span>';
    }
    const count = p.trim().replace(/\s+/g, '').length;
    document.getElementById('letterCount').textContent =
      count + (count === 1 ? ' letter' : ' letters');

    const hasText = !!p;
    document.getElementById('btnBs').disabled    = !hasText;
    document.getElementById('btnClear').disabled = !hasText;
    document.getElementById('btnCopy').disabled  = !hasText;
    document.getElementById('btnSend').disabled  = !p.trim();
  }

  function appendLetter(letter) {
    if (letter === 'SPACE') {
      setPhrase(phrase + ' ');
    } else {
      setPhrase(phrase + letter);
    }
  }

  function backspace() { setPhrase(phrase.slice(0, -1)); }
  function clear()     { setPhrase(''); }

  // ── Camera status ──────────────────────────────────────────────────────────
  function setCamStatus(label, state) {
    document.getElementById('camStatusLabel').textContent = label;
    const dot = document.getElementById('camStatusDot');
    dot.className = 'status-dot' + (state ? ' ' + state : '');
  }

  // ── API status ─────────────────────────────────────────────────────────────
  function setApiStatus(label, state) {
    document.getElementById('apiStatusLabel').textContent = label;
    const dot = document.getElementById('apiStatusDot');
    dot.className = 'status-dot' + (state ? ' ' + state : '');
  }

  // ── Letter badge ───────────────────────────────────────────────────────────
  function setLetter(ch, active = true) {
    const span = document.getElementById('letterChar');
    span.textContent = ch === 'SPACE' ? '␣' : (ch || '—');
    span.style.color = active && ch ? 'var(--accent)' : 'var(--text3)';
  }

  // ── Confidence bar ─────────────────────────────────────────────────────────
  function setConf(val) {
    document.getElementById('confBar').style.width = Math.round(val * 100) + '%';
  }

  // ── Hold ring ──────────────────────────────────────────────────────────────
  const CIRCUMFERENCE = 2 * Math.PI * 19; // r=19

  function setHoldProgress(progress, letter) {
    const ring = document.getElementById('holdRing');
    const prog = document.getElementById('ringProg');
    const label = document.getElementById('holdLabel');
    if (progress > 0) {
      ring.classList.add('active');
      prog.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
      label.textContent = letter === 'SPACE' ? '␣' : (letter || '');
    } else {
      ring.classList.remove('active');
      prog.style.strokeDashoffset = CIRCUMFERENCE;
    }
  }

  // ── AI result ──────────────────────────────────────────────────────────────
  function setAIResult(text, state = 'result') {
    const el = document.getElementById('aiResult');
    el.innerHTML = '';
    el.style.color = state === 'error' ? 'var(--danger)' : 'var(--text)';
    el.textContent = text;
    document.getElementById('aiActions').style.display = text ? 'flex' : 'none';
  }

  function appendAIChunk(chunk) {
    const el = document.getElementById('aiResult');
    if (el.querySelector('.ai-placeholder')) el.innerHTML = '';
    el.style.color = 'var(--text)';
    el.textContent += chunk;
  }

  function setAILoading(loading) {
    const dots = document.getElementById('typingDots');
    const el   = document.getElementById('aiResult');
    if (loading) {
      dots.classList.add('active');
      el.innerHTML = '';
      el.style.color = 'var(--text2)';
      document.getElementById('aiActions').style.display = 'none';
    } else {
      dots.classList.remove('active');
    }
  }

  // ── History panel ──────────────────────────────────────────────────────────
  function renderHistory(items) {
    const list = document.getElementById('historyList');
    if (!items || !items.length) {
      list.innerHTML = '<div class="empty-state">No history yet. Sign something and save it.</div>';
      return;
    }
    list.innerHTML = items.map((item) => `
      <div class="history-item">
        <div class="history-meta">
          <span>${new Date(item.timestamp).toLocaleString()}</span>
          <span class="history-task-badge">${item.task || 'expand'}</span>
        </div>
        <div class="history-signed">${escHtml(item.signed)}</div>
        <div class="history-response">${escHtml(item.result)}</div>
      </div>
    `).join('');
  }

  // ── ASL Reference ──────────────────────────────────────────────────────────
  function buildReference() {
    const grid = document.getElementById('refGrid');
    Object.entries(ASL.DESCRIPTIONS).forEach(([letter, hint]) => {
      const chip = document.createElement('div');
      chip.className = 'ref-chip';
      chip.title = hint;
      chip.innerHTML = `
        <span class="ref-letter">${letter}</span>
        <span class="ref-hint">${hint.split(',')[0]}</span>
      `;
      grid.appendChild(chip);
    });
  }

  // ── Settings ───────────────────────────────────────────────────────────────
  function initSettings(onHoldChange, onConfChange) {
    const holdInput = document.getElementById('holdDuration');
    const holdVal   = document.getElementById('holdDurationVal');
    holdInput.addEventListener('input', () => {
      holdVal.textContent = (holdInput.value / 1000).toFixed(1) + 's';
      onHoldChange(parseInt(holdInput.value));
    });

    const confInput = document.getElementById('detConf');
    const confVal   = document.getElementById('detConfVal');
    confInput.addEventListener('input', () => {
      confVal.textContent = Math.round(confInput.value * 100) + '%';
      onConfChange(parseFloat(confInput.value));
    });
  }

  function getSettings() {
    return {
      skeleton:    document.getElementById('showSkeleton').checked,
      sound:       document.getElementById('soundFeedback').checked,
      streaming:   document.getElementById('streamMode').checked,
      autoSave:    document.getElementById('autoSave').checked,
    };
  }

  // ── Misc ───────────────────────────────────────────────────────────────────
  function escHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function playClick() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.start(); osc.stop(ctx.currentTime + 0.1);
    } catch (_) {}
  }

  return {
    toast, initNav, initSettings, getSettings, buildReference, renderHistory,
    getPhrase, setPhrase, appendLetter, backspace, clear,
    setCamStatus, setApiStatus,
    setLetter, setConf, setHoldProgress,
    setAIResult, appendAIChunk, setAILoading,
    playClick,
  };
})();

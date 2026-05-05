/**
 * camera.js — MediaPipe Hands + webcam management
 */

const CameraModule = (() => {
  let mpCamera    = null;
  let handsModel  = null;
  let running     = false;
  let showSkeleton = true;

  // Hold state
  let holdLetter  = null;
  let holdStart   = 0;
  let holdTimer   = null;
  let holdMs      = 1100;

  // Callbacks
  let onLetter    = null;  // called when a letter is committed
  let onDetect    = null;  // called every frame with (letter, confidence)

  const video   = document.getElementById('video');
  const overlay = document.getElementById('overlay');
  const ctx     = overlay.getContext('2d');

  // ── Frame handler ──────────────────────────────────────────────────────────
  function onResults(results) {
    overlay.width  = video.videoWidth  || 640;
    overlay.height = video.videoHeight || 480;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    if (!results.multiHandLandmarks || !results.multiHandLandmarks.length) {
      UI.setLetter(null, false);
      UI.setConf(0);
      clearHold();
      if (running) UI.setCamStatus('Camera active · show your hand', 'on');
      return;
    }

    const lm     = results.multiHandLandmarks[0];
    const letter = ASL.classify(lm);
    const conf   = ASL.confidence(lm, letter);

    // Draw skeleton
    if (showSkeleton) {
      drawConnectors(ctx, lm, HAND_CONNECTIONS, {
        color: 'rgba(79,217,245,0.3)', lineWidth: 2,
      });
      drawLandmarks(ctx, lm, {
        color: 'rgba(126,244,192,0.8)', lineWidth: 1, radius: 3,
      });
    }

    UI.setConf(conf);
    UI.setCamStatus('Hand detected', 'detecting');

    if (letter) {
      UI.setLetter(letter, true);
      onDetect && onDetect(letter, conf);
      handleHold(letter);
    } else {
      UI.setLetter('?', false);
      clearHold();
    }
  }

  // ── Hold-to-type logic ─────────────────────────────────────────────────────
  function handleHold(letter) {
    if (letter !== holdLetter) {
      clearHold();
      holdLetter = letter;
      holdStart  = Date.now();

      holdTimer = setTimeout(() => {
        if (holdLetter) {
          onLetter && onLetter(holdLetter);
          holdLetter = null;
          UI.setHoldProgress(0, null);
        }
      }, holdMs);
    } else {
      const elapsed  = Date.now() - holdStart;
      const progress = Math.min(elapsed / holdMs, 1);
      UI.setHoldProgress(progress, letter);
    }
  }

  function clearHold() {
    clearTimeout(holdTimer);
    holdLetter = null;
    UI.setHoldProgress(0, null);
  }

  // ── Start camera ───────────────────────────────────────────────────────────
  async function start(detConf = 0.72) {
    if (running) return;
    UI.setCamStatus('Loading MediaPipe…', '');

    try {
      handsModel = new Hands({
        locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}`,
      });
      handsModel.setOptions({
        maxNumHands:            1,
        modelComplexity:        1,
        minDetectionConfidence: detConf,
        minTrackingConfidence:  0.65,
      });
      handsModel.onResults(onResults);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      video.srcObject = stream;
      await new Promise((res) => { video.onloadedmetadata = res; });

      mpCamera = new Camera(video, {
        onFrame: async () => { await handsModel.send({ image: video }); },
        width: 640, height: 480,
      });
      await mpCamera.start();

      running = true;
      video.classList.add('active');
      document.getElementById('placeholder').classList.add('hidden');
      document.getElementById('scanLine').classList.add('active');

      const btn = document.getElementById('btnCam');
      btn.textContent = 'Stop Camera';
      btn.classList.remove('btn-primary');
      btn.classList.add('btn-danger');
      document.getElementById('btnSnap').disabled = false;
      UI.setCamStatus('Camera active · show your hand', 'on');
    } catch (e) {
      UI.setCamStatus('Camera error', 'err');
      UI.toast('Camera error: ' + e.message, 4000);
      console.error(e);
    }
  }

  // ── Stop camera ────────────────────────────────────────────────────────────
  function stop() {
    if (mpCamera) mpCamera.stop();
    if (video.srcObject) video.srcObject.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    running = false;
    clearHold();

    video.classList.remove('active');
    document.getElementById('placeholder').classList.remove('hidden');
    document.getElementById('scanLine').classList.remove('active');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    UI.setLetter(null, false);
    UI.setConf(0);

    const btn = document.getElementById('btnCam');
    btn.textContent = 'Start Camera';
    btn.classList.add('btn-primary');
    btn.classList.remove('btn-danger');
    document.getElementById('btnSnap').disabled = true;
    UI.setCamStatus('Camera off', '');
  }

  // ── Snapshot ───────────────────────────────────────────────────────────────
  function snapshot() {
    if (!running) return;
    const snap = document.createElement('canvas');
    snap.width  = video.videoWidth;
    snap.height = video.videoHeight;
    const sCtx = snap.getContext('2d');
    sCtx.save();
    sCtx.scale(-1, 1);
    sCtx.drawImage(video, -snap.width, 0);
    sCtx.restore();

    // Overlay skeleton
    sCtx.drawImage(overlay, 0, 0);

    const a = document.createElement('a');
    a.download = 'signai-' + Date.now() + '.png';
    a.href = snap.toDataURL('image/png');
    a.click();
    UI.toast('Snapshot saved');
  }

  // ── Configuration ──────────────────────────────────────────────────────────
  function setHoldMs(ms)       { holdMs = ms; }
  function setShowSkeleton(v)  { showSkeleton = v; }
  function isRunning()         { return running; }

  function setOnLetter(fn)  { onLetter = fn; }
  function setOnDetect(fn)  { onDetect = fn; }

  return { start, stop, snapshot, setHoldMs, setShowSkeleton, isRunning, setOnLetter, setOnDetect };
})();

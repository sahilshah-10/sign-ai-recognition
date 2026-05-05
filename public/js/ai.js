/**
 * ai.js — Client-side API calls to the SignAI backend
 */

const AI = (() => {
  const BASE = '';  // same origin

  // ── Check API health ───────────────────────────────────────────────────────
  async function checkHealth() {
    try {
      const resp = await fetch(BASE + '/api/health');
      const data = await resp.json();
      if (data.hasKey) {
        UI.setApiStatus('Claude connected', 'ok');
      } else {
        UI.setApiStatus('API key missing', 'err');
      }
      return data;
    } catch {
      UI.setApiStatus('Server offline', 'err');
      return null;
    }
  }

  // ── Process signed text (streaming) ───────────────────────────────────────
  async function processStream(text, task) {
    UI.setAILoading(true);

    try {
      const resp = await fetch(BASE + '/api/process/stream', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ text, task }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: resp.statusText }));
        throw new Error(err.error || resp.statusText);
      }

      UI.setAILoading(false);
      UI.setAIResult('', 'result');

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const lines = decoder.decode(value).split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') break;

          try {
            const json = JSON.parse(payload);
            if (json.error) throw new Error(json.error);
            if (json.chunk) {
              fullText += json.chunk;
              UI.appendAIChunk(json.chunk);
            }
          } catch (parseErr) {
            // skip malformed chunks
          }
        }
      }

      return fullText;
    } catch (e) {
      UI.setAILoading(false);
      UI.setAIResult('Error: ' + e.message, 'error');
      return null;
    }
  }

  // ── Process signed text (non-streaming fallback) ───────────────────────────
  async function process(text, task) {
    UI.setAILoading(true);

    try {
      const resp = await fetch(BASE + '/api/process', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ text, task }),
      });

      const data = await resp.json();
      UI.setAILoading(false);

      if (!resp.ok || data.error) {
        UI.setAIResult('Error: ' + (data.error || resp.statusText), 'error');
        return null;
      }

      UI.setAIResult(data.result, 'result');
      return data.result;
    } catch (e) {
      UI.setAILoading(false);
      UI.setAIResult('Error: ' + e.message, 'error');
      return null;
    }
  }

  // ── History ────────────────────────────────────────────────────────────────
  async function saveHistory(signed, result, task) {
    try {
      await fetch(BASE + '/api/history', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ signed, result, task }),
      });
    } catch { /* silent */ }
  }

  async function loadHistory() {
    try {
      const resp = await fetch(BASE + '/api/history');
      return await resp.json();
    } catch {
      return [];
    }
  }

  async function clearHistory() {
    try {
      await fetch(BASE + '/api/history', { method: 'DELETE' });
    } catch { /* silent */ }
  }

  return { checkHealth, process, processStream, saveHistory, loadHistory, clearHistory };
})();

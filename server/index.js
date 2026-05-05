require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// ── Task prompt builders ─────────────────────────────────────────────────────
const TASK_PROMPTS = {
  expand: (text) =>
    `The user communicated the following via ASL sign language: "${text}"\n\nExpand this into a clear, natural, well-formed sentence or short paragraph. Keep it genuine and concise.`,

  reply: (text) =>
    `The user signed this message via ASL: "${text}"\n\nWrite a friendly, natural reply in 2-3 sentences.`,

  question: (text) =>
    `The user signed this question via ASL: "${text}"\n\nAnswer it clearly and helpfully in 2-3 sentences.`,

  translate_fr: (text) =>
    `The user spelled this via sign language: "${text}"\n\nTranslate it into French. Provide only the translation.`,

  translate_es: (text) =>
    `The user spelled this via sign language: "${text}"\n\nTranslate it into Spanish. Provide only the translation.`,

  email: (text) =>
    `The user signed these words: "${text}"\n\nWrite a professional email based on this message. Include a subject line, greeting, body, and sign-off.`,

  summarize: (text) =>
    `The user spelled out the following via sign language: "${text}"\n\nSummarize or clean this up into a polished, clear sentence.`,

  poem: (text) =>
    `The user spelled the following words via ASL sign language: "${text}"\n\nWrite a short, beautiful 4-line poem inspired by these words.`,
};

// ── Routes ────────────────────────────────────────────────────────────────────

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    hasKey: !!process.env.ANTHROPIC_API_KEY,
    timestamp: new Date().toISOString(),
  });
});

// Main AI endpoint
app.post('/api/process', async (req, res) => {
  const { text, task = 'expand' } = req.body;

  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'No text provided.' });
  }

  if (!TASK_PROMPTS[task]) {
    return res.status(400).json({ error: `Unknown task: ${task}` });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({
      error: 'ANTHROPIC_API_KEY is not set. Add it to your .env file.',
    });
  }

  try {
    const message = await anthropic.messages.create({
      model: 'claude-opus-4-5',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: TASK_PROMPTS[task](text.trim()),
        },
      ],
    });

    const result = message.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');

    res.json({
      result,
      task,
      input: text.trim(),
      tokens: message.usage,
    });
  } catch (err) {
    console.error('Claude API error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Streaming endpoint
app.post('/api/process/stream', async (req, res) => {
  const { text, task = 'expand' } = req.body;

  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'No text provided.' });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const stream = await anthropic.messages.create({
      model: 'claude-opus-4-5',
      max_tokens: 1024,
      stream: true,
      messages: [
        {
          role: 'user',
          content: TASK_PROMPTS[task](text.trim()),
        },
      ],
    });

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta?.type === 'text_delta'
      ) {
        res.write(`data: ${JSON.stringify({ chunk: event.delta.text })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('Stream error:', err.message);
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
});

// History (in-memory for demo; swap for a DB in production)
const history = [];

app.post('/api/history', (req, res) => {
  const { signed, result, task } = req.body;
  history.unshift({ signed, result, task, timestamp: Date.now() });
  if (history.length > 50) history.pop();
  res.json({ ok: true });
});

app.get('/api/history', (req, res) => {
  res.json(history);
});

app.delete('/api/history', (req, res) => {
  history.length = 0;
  res.json({ ok: true });
});

// Serve index for all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  SignAI server running → http://localhost:${PORT}`);
  console.log(`  API key: ${process.env.ANTHROPIC_API_KEY ? '✓ loaded' : '✗ missing (add to .env)'}\n`);
});

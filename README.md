# SignAI — Real-Time Sign Language Assistant

A full-stack web app that uses your webcam to detect ASL (American Sign Language) hand signs in real time, then sends your spelled message to Claude AI to generate responses.

---

## Features

- **Real-time hand tracking** via MediaPipe Hands (Google)
- **ASL alphabet recognition** — A to Z + space
- **Claude AI integration** — expand, reply, translate, write emails, poems, and more
- **Streaming responses** — see Claude's reply appear word by word
- **Session history** — save and browse past signed conversations
- **ASL reference chart** — built-in guide for every letter
- **Configurable settings** — hold duration, detection confidence, sound feedback
- **Snapshot** — save a photo of your signing session

---

## Setup

### 1. Clone / download this project

```bash
cd signai
```

### 2. Install dependencies

```bash
npm install
```

### 3. Add your Anthropic API key

```bash
cp .env.example .env
```

Open `.env` and replace `your_anthropic_api_key_here` with your key from:
https://console.anthropic.com/

```
ANTHROPIC_API_KEY=sk-ant-...
```

### 4. Start the server

```bash
npm start
```

### 5. Open in browser

```
http://localhost:3000
```

> Use **Chrome** or **Edge** for best webcam support.

---

## How to Use

1. Click **Start Camera** and allow webcam access
2. Hold an ASL hand sign steady in front of your camera
3. A hold-progress ring appears — keep the sign for ~1 second to register the letter
4. Your spelled phrase appears in the box
5. Choose an AI task (Expand / Reply / Translate / Email / etc.)
6. Click **Send to Claude** — the response streams in live

### Tips for best results
- Good front lighting (face a window or lamp)
- Plain background behind your hand
- Keep your hand within the camera frame
- Sign clearly and hold each letter steady

### Keyboard shortcuts
| Key | Action |
|-----|--------|
| `Backspace` | Delete last letter |
| `Enter` | Send to Claude |
| `Ctrl + Space` | Toggle camera |

---

## Project Structure

```
signai/
├── server/
│   └── index.js          # Express server + Claude API proxy
├── public/
│   ├── index.html         # Main HTML
│   ├── css/
│   │   └── style.css      # All styles
│   └── js/
│       ├── asl.js         # ASL hand sign classifier
│       ├── camera.js      # MediaPipe camera module
│       ├── ui.js          # DOM / UI helpers
│       ├── ai.js          # API client (fetch + streaming)
│       └── app.js         # Main bootstrap & event wiring
├── .env.example           # Environment variable template
├── .env                   # Your secrets (not committed)
└── package.json
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Hand tracking | MediaPipe Hands (Google) |
| AI | Anthropic Claude Opus 4 |
| Backend | Node.js + Express |
| Frontend | Vanilla JS (no framework) |
| Fonts | Syne + DM Mono (Google Fonts) |

---

## Customising

**Change the AI model** — edit `server/index.js`:
```js
model: 'claude-opus-4-5'  // swap to claude-sonnet-4-5 for faster/cheaper
```

**Add new AI tasks** — add to `TASK_PROMPTS` in `server/index.js` and a new `.task-btn` in `index.html`.

**Adjust hold time** — use the Settings panel in the app, or change the default in `camera.js`:
```js
let holdMs = 1100;  // milliseconds
```

---

## Deploying

This is a standard Node.js app. Deploy to:
- **Railway**: `railway up`
- **Render**: connect your repo, set `ANTHROPIC_API_KEY` as an env var
- **Heroku**: `git push heroku main`
- **VPS**: `pm2 start server/index.js`

Make sure to set `ANTHROPIC_API_KEY` as an environment variable on your host.

---

## Privacy

- Video is processed entirely **in your browser** by MediaPipe — no video data is sent to any server
- Only the spelled text (e.g. "HELLO WORLD") is sent to the backend for AI processing
- The backend does not log or store video

---

Built with MediaPipe + Claude · Made for LinkedIn demo

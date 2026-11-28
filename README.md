# 🎬 Open Source Higgsfield Studio

[![License: MIT](https://img.shields.io/badge/License-MIT-6366f1.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-18b96f?logo=nodedotjs)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178c6?logo=typescript)](https://www.typescriptlang.org)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-8.x-007808?logo=ffmpeg)](https://ffmpeg.org)
[![Powered by Treg](https://img.shields.io/badge/Powered_by-Treg_Tool_Router-6366f1)](https://treg.to)

> **Autonomous AI UGC Video Ad Generator** — open-source recreation of Higgsfield AI, powered by [Treg](https://treg.to) (the "OpenRouter for agent tools"), LivePortrait, EchoMimic, F5-TTS zero-shot voice cloning, and FFmpeg.

---

## ✨ What This Does

Commercial platforms like Higgsfield lock creators into expensive proprietary SaaS. This repo **replicates the entire production pipeline** using open tool protocols:

| Feature | Implementation |
|---|---|
| 🎭 **Character Consistency** | PuLID face-lock with custom photo upload |
| 📝 **Viral Script Engine** | 5 hook archetypes + ViMax critic scoring |
| 🎙️ **Voice Synthesis** | Fish Audio / F5-TTS zero-shot voice cloning |
| 🎬 **Video Generation** | Seedance 2.5, Wan 2.1, Veo 2, LivePortrait, EchoMimic |
| 🎵 **Audio Mix** | Procedural lo-fi bed + SFX + sidechain ducking |
| 📺 **Captions** | Kinetic word-by-word karaoke ASS subtitles |
| 📐 **Multi-Format** | 9:16, 16:9, and 1:1 aspect ratios |
| 🚀 **Publishing** | TikTok Ads, Meta Ads, Webhook, Slack |
| 📊 **A/B Testing** | 3-hook campaign matrix with CSV export |
| 🔄 **Real-time HUD** | SSE-driven live pipeline progress bar |

---

## 🏗️ Architecture

```mermaid
graph TD
    CLI[CLI / Web Studio] --> PIPE[HiggsfieldPipeline]
    PIPE --> CHAR[CharacterEngine<br/>PuLID Face-Lock]
    PIPE --> SCRIPT[ScriptGenerator<br/>ViMax Hook Critic]
    PIPE --> AUDIO[AudioEngine<br/>Fish Audio / F5-TTS]
    PIPE --> VIDEO[VideoEngine<br/>Seedance / LivePortrait]
    PIPE --> COMP[VideoCompositor<br/>FFmpeg + ASS + SFX]
    CHAR --> TREG[Treg Tool Proxy]
    AUDIO --> TREG
    VIDEO --> TREG
    TREG -->|live| MODELS[Seedance 2.5<br/>Wan 2.1 · Veo 2<br/>LivePortrait · EchoMimic]
    TREG -->|no key| SIM[Local Simulation Mode]
    COMP --> OUT[Master MP4 + ASS + ZIP]
    OUT --> PUB[SocialPublisher<br/>TikTok · Meta · Webhook]
```

---

## 🚀 Quick Start

### 1. Prerequisites
- Node.js v18+
- FFmpeg 5+ (with libx264, aac, subtitle filters)

### 2. Install
```bash
git clone https://github.com/ecomtrading25-wq/open-higgsfield-studio.git
cd open-higgsfield-studio
npm install
```

### 3. Configure
```bash
cp .env.example .env
```
Optionally add your [Treg API token](https://treg.to) to `TREG_API_KEY`. Without it, the pipeline runs in **local simulation mode** — perfect for testing workflow logic and FFmpeg output.

### 4. Generate via CLI
```bash
# Single video
npx ts-node src/cli.ts generate -p "AI Flow Suite" -s "relatable_rant"

# With specific model and aspect ratio
npx ts-node src/cli.ts generate -p "HyperFocus App" -s "pov_storytelling" -m "liveportrait-v1" --aspect "9:16"

# 3-hook A/B campaign batch
npx ts-node src/cli.ts batch -p "NovaSynth Plugin"
```

### 5. Launch Web Studio UI
```bash
npx ts-node src/server.ts
# → http://localhost:3000
```

Or build first:
```bash
npm run build
node dist/server.js
```

---

## 🎛️ Hook Styles

| Style | Description | Virality |
|---|---|---|
| `relatable_rant` | "Stop scrolling if you're sick of..." | ⭐⭐⭐⭐⭐ |
| `pov_storytelling` | "POV: You just discovered the tool founders gatekeep" | ⭐⭐⭐⭐⭐ |
| `secret_hack` | "I can't believe nobody is talking about this yet" | ⭐⭐⭐⭐ |
| `unboxing_reveal` | Tactile unboxing + quality reveal | ⭐⭐⭐⭐ |
| `reaction` | Shocked reaction + demo reveal | ⭐⭐⭐⭐ |

---

## 🎭 Video Models

| Model | Best For |
|---|---|
| `seedance-2.5` | Fast, multi-scene character continuity |
| `wan-2.1` | Cinematic physics & motion quality |
| `veo-2` | Ultra high-motion scenes |
| `liveportrait-v1` | Lip-sync talking-head from photo |
| `echomimic-v2` | Upper-body gestures + voice sync |

---

## 🔌 Treg Integration

[Treg](https://treg.to) is an open-source unified tool router (think "OpenRouter but for AI agent tools"). It proxies calls to:
- Video generation APIs (Seedance, Wan, Veo)
- Voice synthesis (Fish Audio, ElevenLabs, F5-TTS)
- Image generation (Flux PuLID, InstantID)
- Avatar animation (LivePortrait, EchoMimic)

**Without a Treg key**, all tool calls fall back to local simulation mode — mock URLs are returned and FFmpeg renders a real procedural video locally.

---

## 📁 Project Structure

```
src/
├── types.ts               # Full TypeScript type definitions
├── tregClient.ts          # Treg proxy client + simulation fallback
├── characterEngine.ts     # PuLID face-lock & reference sheet generation
├── scriptGenerator.ts     # 5-scene UGC script + ViMax hook critic
├── audioEngine.ts         # Fish Audio TTS + F5-TTS zero-shot cloning
├── videoEngine.ts         # Seedance / Wan / Veo / LivePortrait / EchoMimic
├── videoCompositor.ts     # FFmpeg pipeline: music bed, SFX, ASS subtitles
├── pipeline.ts            # Master pipeline orchestrator with SSE progress
├── campaignMatrix.ts      # 3-hook A/B batch engine + CSV export
├── publisher.ts           # Social dispatch (TikTok, Meta, Webhook, Slack)
├── cli.ts                 # Commander CLI interface
└── server.ts              # Express server + 2026 Web Studio UI
skills/
└── make-ugc/SKILL.md     # AI agent skill definition (Claude/Cursor/Codex)
```

---

## 🌐 API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/generate` | POST | Run single video pipeline |
| `/api/batch-generate` | POST | Run 3-hook A/B matrix |
| `/api/progress-stream` | GET | SSE real-time pipeline HUD |
| `/api/history` | GET | List all past job manifests |
| `/api/export/:jobId` | GET | Download ZIP bundle (MP4+ASS+CSV) |
| `/api/publish` | POST | Dispatch to TikTok/Meta/Webhook |

---

## 🤝 Contributing

PRs welcome! Especially:
- Real F5-TTS local inference wrapper (`F5_TTS_LOCAL=true`)
- Remotion-based animated caption alternative
- More hook archetypes
- Actual Treg API integrations once endpoints stabilize

---

## 📄 License

MIT — build anything you want.

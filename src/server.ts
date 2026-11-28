import express from 'express';
import archiver from 'archiver';
import { HiggsfieldPipeline } from './pipeline';
import { CampaignMatrixEngine } from './campaignMatrix';
import { SocialPublisher } from './publisher';
import * as path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';

dotenv.config();

const app = express();
const defaultPort = Number(process.env.PORT) || 3000;
const outputDir = path.resolve(process.env.OUTPUT_DIR || './output');

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve outputs statically so browser can stream videos directly
app.use('/output', express.static(outputDir));

const pipeline = new HiggsfieldPipeline();
const matrixEngine = new CampaignMatrixEngine(pipeline);
const publisher = new SocialPublisher();

// SSE progress subscriber set
const progressSubscribers: Set<express.Response> = new Set();

function broadcastProgress(data: any) {
  for (const client of progressSubscribers) {
    client.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}

app.get('/api/progress-stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  progressSubscribers.add(res);
  req.on('close', () => {
    progressSubscribers.delete(res);
  });
});

app.post('/api/publish', async (req, res) => {
  try {
    const { jobId, platform, webhookUrl } = req.body;
    const manifestPath = path.join(outputDir, `${jobId}_manifest.json`);
    if (!fs.existsSync(manifestPath)) {
      res.status(404).json({ error: `Manifest not found for job ${jobId}` });
      return;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    const result = await publisher.dispatchPublish(manifest, {
      platform: platform || 'webhook',
      webhookUrl,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/history', (_req, res) => {
  try {
    const files = fs.readdirSync(outputDir);
    const manifests = files
      .filter((f) => f.endsWith('_manifest.json'))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(outputDir, f), 'utf-8'));
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => new Date(b.metadata?.generatedAt || 0).getTime() - new Date(a.metadata?.generatedAt || 0).getTime());

    res.json({ jobs: manifests });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/generate', async (req, res) => {
  try {
    const { product, target, style, model, aspectRatio, characterOverrides, voicePreset, vocalEnergy, voiceoverOptions } = req.body;
    const result = await pipeline.run({
      productName: product || 'SaaS Growth Engine',
      targetAudience: target || 'Startup Founders',
      hookStyle: style || 'relatable_rant',
      videoModel: model || 'seedance-2.5',
      aspectRatio: aspectRatio || '9:16',
      characterOverrides,
      voicePreset: voicePreset || 'fish-audio-us-female-energy',
      vocalEnergy: vocalEnergy || 'candid_conversational',
      voiceoverOptions,
      onProgress: (prog) => {
        broadcastProgress({ type: 'progress', ...prog });
      },
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/batch-generate', async (req, res) => {
  try {
    const { product, target, model, characterOverrides } = req.body;
    const matrixResult = await matrixEngine.runBatchCampaign(
      product || 'SaaS Growth Engine',
      target || 'Startup Founders & Creators',
      {
        videoModel: model || 'seedance-2.5',
        characterOverrides,
      }
    );
    res.json(matrixResult);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/export/:jobId', (req, res) => {
  try {
    const { jobId } = req.params;
    const files = fs.readdirSync(outputDir);
    const jobFiles = files.filter((f) => f.startsWith(jobId));

    if (jobFiles.length === 0) {
      res.status(404).json({ error: `No files found for job ${jobId}` });
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${jobId}.zip"`);

    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.on('error', (err: Error) => {
      res.status(500).json({ error: err.message });
    });
    archive.pipe(res);

    for (const file of jobFiles) {
      archive.file(path.join(outputDir, file), { name: file });
    }

    // Manifest ad copy text
    const manifestFile = jobFiles.find((f) => f.endsWith('_manifest.json'));
    if (manifestFile) {
      try {
        const manifest = JSON.parse(fs.readFileSync(path.join(outputDir, manifestFile), 'utf-8'));
        const adCopyText = [
          `Product: ${manifest.product || 'N/A'}`,
          `Character: ${manifest.character?.name || 'N/A'}`,
          `Hook Style: ${manifest.metadata?.hookStyle || 'N/A'}`,
          `Vocal Energy: ${manifest.metadata?.vocalEnergy || 'N/A'}`,
          `Video Model: ${manifest.metadata?.videoModel || 'N/A'}`,
          `Generated: ${manifest.metadata?.generatedAt || 'N/A'}`,
          '',
          '--- Scenes ---',
          ...(manifest.scenes || []).map((s: any) =>
            `Scene ${s.index} (${s.type}, ${s.durationSeconds}s): ${s.narration}`
          ),
        ].join('\n');
        archive.append(adCopyText, { name: `${jobId}_ad_copy.txt` });
      } catch {}
    }

    archive.finalize();
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/', (_req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HIGGSFIELD // OS Studio (2026 Creative Director)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #030712;
      --surface-1: #0B0F19;
      --surface-2: #111827;
      --surface-3: #1F2937;
      --border: rgba(255, 255, 255, 0.08);
      --border-focus: rgba(99, 102, 241, 0.6);
      --accent: #6366F1;
      --accent-light: #818CF8;
      --accent-glow: rgba(99, 102, 241, 0.25);
      --cyan: #06B6D4;
      --cyan-glow: rgba(6, 182, 212, 0.2);
      --pink: #EC4899;
      --emerald: #10B981;
      --text-1: #F9FAFB;
      --text-2: #9CA3AF;
      --text-3: #6B7280;
      --font: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      --mono: 'JetBrains Mono', monospace;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    
    body {
      background-color: var(--bg);
      background-image: 
        radial-gradient(ellipse 80% 50% at 50% -20%, rgba(99, 102, 241, 0.15), transparent),
        radial-gradient(circle at 100% 100%, rgba(6, 182, 212, 0.08), transparent 40%);
      color: var(--text-1);
      font-family: var(--font);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
    }

    /* Top Navigation Bar */
    nav.topbar {
      height: 64px;
      border-bottom: 1px solid var(--border);
      background: rgba(11, 15, 25, 0.7);
      backdrop-filter: blur(20px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 28px;
      position: sticky;
      top: 0;
      z-index: 50;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .brand-logo {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: linear-gradient(135deg, var(--accent), var(--cyan));
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 0 16px var(--accent-glow);
    }

    .brand-logo svg {
      width: 18px;
      height: 18px;
      fill: white;
    }

    .brand-title {
      font-size: 1.05rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .version-tag {
      font-family: var(--mono);
      font-size: 0.65rem;
      padding: 2px 7px;
      background: rgba(99, 102, 241, 0.15);
      color: var(--accent-light);
      border: 1px solid rgba(99, 102, 241, 0.3);
      border-radius: 9999px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .top-actions {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .status-indicator {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.8rem;
      color: var(--text-2);
      font-family: var(--mono);
      background: rgba(17, 24, 39, 0.6);
      padding: 6px 12px;
      border-radius: 9999px;
      border: 1px solid var(--border);
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--emerald);
      box-shadow: 0 0 8px var(--emerald);
      animation: pulse 2s infinite ease-in-out;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.85); }
    }

    /* Main Layout Grid */
    .studio-container {
      display: grid;
      grid-template-columns: 460px 1fr;
      flex: 1;
      height: calc(100vh - 64px);
      overflow: hidden;
    }

    /* Left Control Sidebar */
    aside.sidebar {
      background: rgba(11, 15, 25, 0.5);
      border-right: 1px solid var(--border);
      backdrop-filter: blur(16px);
      overflow-y: auto;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .mode-toggle-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 4px;
      gap: 4px;
    }

    .mode-tab {
      background: transparent;
      border: none;
      color: var(--text-2);
      padding: 9px 12px;
      font-size: 0.82rem;
      font-weight: 600;
      border-radius: 7px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .mode-tab.active {
      background: var(--surface-3);
      color: #fff;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    }

    .section-title {
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-3);
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-2);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .field-label-desc {
      font-size: 0.72rem;
      color: var(--cyan);
      font-family: var(--mono);
    }

    input[type="text"], select, textarea {
      width: 100%;
      background: rgba(17, 24, 39, 0.8);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 14px;
      color: var(--text-1);
      font-size: 0.88rem;
      font-family: var(--font);
      outline: none;
      transition: all 0.15s ease;
    }

    input[type="text"]:focus, select:focus, textarea:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-glow);
      background: #111827;
    }

    /* Preset Chips */
    .chip-scroll {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 4px;
    }

    .chip-scroll::-webkit-scrollbar { height: 3px; }
    .chip-scroll::-webkit-scrollbar-thumb { background: var(--surface-3); border-radius: 99px; }

    .chip {
      white-space: nowrap;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 0.75rem;
      color: var(--text-2);
      cursor: pointer;
      font-weight: 500;
      transition: all 0.15s ease;
    }

    .chip:hover {
      color: #fff;
      border-color: var(--accent);
      background: rgba(99, 102, 241, 0.12);
    }

    /* Upload Dropzones */
    .drop-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .dropzone-card {
      border: 1px dashed var(--border);
      background: rgba(17, 24, 39, 0.5);
      border-radius: 10px;
      padding: 14px 10px;
      text-align: center;
      cursor: pointer;
      position: relative;
      transition: all 0.2s ease;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100px;
    }

    .dropzone-card:hover {
      border-color: var(--accent);
      background: rgba(99, 102, 241, 0.05);
    }

    .dropzone-card input[type="file"] {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
      width: 100%;
      height: 100%;
    }

    .drop-icon {
      font-size: 1.4rem;
      margin-bottom: 4px;
    }

    .drop-title {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-1);
    }

    .drop-hint {
      font-size: 0.65rem;
      color: var(--text-3);
      margin-top: 2px;
    }

    .preview-thumb {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid var(--accent);
      display: none;
      margin-bottom: 4px;
    }

    /* Primary Generate Button */
    .btn-generate {
      background: linear-gradient(135deg, #6366F1, #4F46E5);
      color: white;
      border: none;
      padding: 14px 20px;
      border-radius: 10px;
      font-size: 0.95rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      box-shadow: 0 4px 20px var(--accent-glow);
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      position: sticky;
      bottom: 0;
      margin-top: auto;
    }

    .btn-generate:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 28px rgba(99, 102, 241, 0.4);
    }

    .btn-generate:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }

    /* Main Stage / Canvas */
    main.stage {
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      background: rgba(3, 7, 18, 0.6);
      padding: 32px;
      gap: 28px;
    }

    .stage-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid var(--border);
      padding-bottom: 16px;
    }

    .stage-title {
      font-size: 1.4rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .stage-actions {
      display: flex;
      gap: 10px;
    }

    .btn-outline {
      background: var(--surface-1);
      border: 1px solid var(--border);
      color: var(--text-2);
      font-size: 0.8rem;
      font-weight: 600;
      padding: 7px 14px;
      border-radius: 7px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }

    .btn-outline:hover {
      color: #fff;
      border-color: var(--accent);
    }

    /* Live Video Player Hub */
    .player-hero-card {
      display: grid;
      grid-template-columns: 340px 1fr;
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 16px 40px rgba(0,0,0,0.4);
    }

    .video-viewport {
      background: #000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      position: relative;
    }

    .video-viewport video {
      max-height: 520px;
      width: 100%;
      border-radius: 10px;
      box-shadow: 0 8px 30px rgba(0,0,0,0.8);
      background: #070913;
    }

    .metadata-panel {
      padding: 28px;
      display: flex;
      flex-direction: column;
      gap: 18px;
      border-left: 1px solid var(--border);
      overflow-y: auto;
    }

    /* ViMax Critic Radar Widget */
    .critic-card {
      background: rgba(6, 182, 212, 0.06);
      border: 1px solid rgba(6, 182, 212, 0.25);
      border-radius: 12px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .critic-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--cyan);
      letter-spacing: 0.04em;
    }

    .critic-metrics {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .metric-pill {
      background: rgba(17, 24, 39, 0.8);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px;
    }

    .metric-pill .label { font-size: 0.7rem; color: var(--text-3); text-transform: uppercase; }
    .metric-pill .value { font-size: 1.2rem; font-weight: 800; font-family: var(--mono); color: #fff; margin-top: 2px; }

    /* Scene Storyboard Timeline */
    .timeline-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-top: 6px;
    }

    .scene-block {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: all 0.2s ease;
    }

    .scene-block:hover {
      border-color: rgba(99, 102, 241, 0.5);
      transform: translateY(-2px);
    }

    .scene-meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
      font-family: var(--mono);
      font-weight: 600;
      color: var(--accent-light);
    }

    .scene-narration {
      font-size: 0.84rem;
      line-height: 1.45;
      color: var(--text-1);
    }

    .scene-camera {
      font-size: 0.72rem;
      color: var(--text-3);
      font-style: italic;
    }

    /* History Gallery Grid */
    .history-card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 16px;
    }

    .gallery-item {
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: all 0.15s ease;
    }

    .gallery-item:hover {
      border-color: var(--accent);
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(0,0,0,0.3);
    }

    .gallery-title {
      font-size: 0.95rem;
      font-weight: 700;
      color: #fff;
    }

    .gallery-sub {
      font-size: 0.78rem;
      color: var(--text-2);
      display: flex;
      align-items: center;
      gap: 6px;
    }
  </style>
</head>
<body>
  <!-- Topbar -->
  <nav class="topbar">
    <div class="brand">
      <div class="brand-logo">
        <svg viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
      </div>
      <div class="brand-title">
        HIGGSFIELD // OS
        <span class="version-tag">2026.1 Autonomous</span>
      </div>
    </div>
    <div class="top-actions">
      <div class="status-indicator">
        <div class="status-dot"></div>
        <span>Treg Mesh Active</span>
      </div>
    </div>
  </nav>

  <!-- Studio Container -->
  <div class="studio-container">
    <!-- Sidebar Controls -->
    <aside class="sidebar">
      <!-- Mode Toggle -->
      <div class="mode-toggle-group">
        <button class="mode-tab active" id="tabSingle" onclick="setMode('single')">
          ⚡ Single Cut
        </button>
        <button class="mode-tab" id="tabBatch" onclick="setMode('batch')">
          🔥 3-Hook A/B Matrix
        </button>
      </div>

      <!-- Quick Niche Presets -->
      <div class="field-group">
        <span class="section-title">✨ Industry Presets</span>
        <div class="chip-scroll">
          <button class="chip" onclick="applyPreset('saas')">💻 SaaS / AI Agent</button>
          <button class="chip" onclick="applyPreset('ecommerce')">🛍️ DTC Hardware</button>
          <button class="chip" onclick="applyPreset('mobile')">📱 Mobile App</button>
          <button class="chip" onclick="applyPreset('fitness')">💪 Gym & Recovery</button>
        </div>
      </div>

      <!-- Form Inputs -->
      <form id="campaignForm" style="display: contents;">
        <div class="field-group">
          <label class="field-label">Target Product / Offer</label>
          <input type="text" id="productInput" value="AI Autonomous Creative Engine" required />
        </div>

        <div class="field-group">
          <label class="field-label">Audience Persona</label>
          <input type="text" id="targetInput" value="Growth founders & social marketers" required />
        </div>

        <!-- Creator Face-Lock & Voice Cloner -->
        <div class="field-group">
          <label class="field-label">
            <span>🎭 Creator Identity Anchors</span>
            <span class="field-label-desc" id="pulidWeightVal">PuLID 88%</span>
          </label>
          <div class="drop-grid">
            <div class="dropzone-card" id="faceDrop">
              <input type="file" id="faceFileInput" accept="image/*" />
              <img id="facePreview" class="preview-thumb" alt="Face" />
              <div class="drop-icon" id="faceIcon">📸</div>
              <div class="drop-title">Creator Face</div>
              <div class="drop-hint">Drop selfie for PuLID lock</div>
            </div>

            <div class="dropzone-card" id="voiceDrop">
              <input type="file" id="voiceFileInput" accept="audio/*" />
              <div class="drop-icon" id="voiceIcon">🎙️</div>
              <div class="drop-title">Voice Clone</div>
              <div class="drop-hint">10s audio for F5-TTS</div>
            </div>
          </div>
          <input type="range" id="faceWeightSlider" min="50" max="100" value="88" style="accent-color: var(--accent); margin-top: 6px;" oninput="document.getElementById('pulidWeightVal').innerText = 'PuLID ' + this.value + '%'" />
        </div>

        <!-- Video & Avatar Engine -->
        <div class="field-group">
          <label class="field-label">Generative Video / Avatar Model</label>
          <select id="engineSelect">
            <option value="liveportrait-v1">🎭 LivePortrait v1 (Lip Sync & Natural Head Tilt)</option>
            <option value="echomimic-v2">🗣️ EchoMimic v2 (Upper Body Gestures & Voice Sync)</option>
            <option value="seedance-2.5" selected>⚡ Seedance 2.5 (Fast Multi-Scene Continuity)</option>
            <option value="wan-2.1">🎥 Wan 2.1 (Cinematic Physics)</option>
            <option value="veo-2">🌟 Google Veo 2 (Ultra High-Motion)</option>
          </select>
        </div>

        <!-- Aspect Ratio & Hook Style -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div class="field-group">
            <label class="field-label">Canvas Format</label>
            <select id="aspectSelect">
              <option value="9:16">📱 9:16 Vertical</option>
              <option value="16:9">💻 16:9 Landscape</option>
              <option value="1:1">🟦 1:1 Square</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">Hook Archetype</label>
            <select id="hookSelect">
              <option value="relatable_rant">Relatable Rant</option>
              <option value="pov_storytelling">POV Storytelling</option>
              <option value="secret_hack">Secret Tech Hack</option>
              <option value="unboxing_reveal">Tactile Unboxing</option>
              <option value="reaction">Shocked Reaction</option>
            </select>
          </div>
        </div>

        <!-- Vocal Pacing -->
        <div class="field-group">
          <label class="field-label">Vocal Cadence & Dynamic Energy</label>
          <select id="energySelect">
            <option value="candid_conversational" selected>Candid Conversational (Natural)</option>
            <option value="hyper_enthusiastic">Hyper Enthusiastic (1.12x + Pitch Up)</option>
            <option value="secretive_whisper">Secretive Whisper (Intimate Mystery)</option>
            <option value="urgent_breaking">Urgent Breaking (Fast Pacing)</option>
          </select>
        </div>

        <button type="submit" id="submitBtn" class="btn-generate">
          <span>⚡ Generate Master Video Ad</span>
        </button>
      </form>
    </aside>

    <!-- Main Stage -->
    <main class="stage">
      <div class="stage-header">
        <div>
          <h1 class="stage-title">Autonomous Creative Canvas</h1>
          <p style="color: var(--text-2); font-size: 0.85rem; margin-top: 4px;">Storyboarding, kinetic captions, layered audio, and video synthesis</p>
        </div>
        <div class="stage-actions">
          <span id="exportHub"></span>
        </div>
      </div>

      <!-- Feed Container -->
      <div id="stageFeed">
        <div style="text-align: center; padding: 60px 20px; color: var(--text-3);">
          <div style="font-size: 2.4rem; margin-bottom: 12px;">🎬</div>
          <p style="font-weight: 600; color: var(--text-2);">Ready to synthesize your campaign.</p>
          <p style="font-size: 0.85rem; margin-top: 4px;">Select a preset or upload your face & voice note, then click Generate.</p>
        </div>
      </div>

      <!-- History Section -->
      <div>
        <h2 style="font-size: 1.1rem; font-weight: 700; margin-bottom: 16px;">📂 Past Generated Productions</h2>
        <div id="historyGrid" class="history-card-grid">
          <p style="color: var(--text-3); font-size: 0.85rem;">Loading past jobs...</p>
        </div>
      </div>
    </main>
  </div>

  <script>
    let currentMode = 'single';
    let customFaceBase64 = null;
    let customVoiceBase64 = null;

    const form = document.getElementById('campaignForm');
    const submitBtn = document.getElementById('submitBtn');
    const stageFeed = document.getElementById('stageFeed');
    const historyGrid = document.getElementById('historyGrid');
    const exportHub = document.getElementById('exportHub');

    function setMode(mode) {
      currentMode = mode;
      document.getElementById('tabSingle').classList.toggle('active', mode === 'single');
      document.getElementById('tabBatch').classList.toggle('active', mode === 'batch');
      if (mode === 'batch') {
        submitBtn.innerHTML = '<span>🔥 Generate 3-Hook A/B Matrix</span>';
      } else {
        submitBtn.innerHTML = '<span>⚡ Generate Master Video Ad</span>';
      }
    }

    // Photo input handler
    const faceInput = document.getElementById('faceFileInput');
    faceInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          customFaceBase64 = event.target.result;
          const prev = document.getElementById('facePreview');
          prev.src = customFaceBase64;
          prev.style.display = 'block';
          document.getElementById('faceIcon').style.display = 'none';
        };
        reader.readAsDataURL(file);
      }
    });

    // Voice input handler
    const voiceInput = document.getElementById('voiceFileInput');
    voiceInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          customVoiceBase64 = event.target.result;
          document.getElementById('voiceIcon').innerText = '✅';
          document.getElementById('voiceDrop').querySelector('.drop-title').innerText = 'Voice Loaded';
        };
        reader.readAsDataURL(file);
      }
    });

    const presets = {
      saas: {
        product: 'SuperDesign Treg Proxy',
        target: 'AI developers & growth architects',
        style: 'secret_hack',
        energy: 'candid_conversational'
      },
      ecommerce: {
        product: 'Lumina Sleep Recovery Ring',
        target: 'Biohackers and fitness enthusiasts',
        style: 'unboxing_reveal',
        energy: 'hyper_enthusiastic'
      },
      mobile: {
        product: 'HabitForge Autonomous Planner',
        target: 'Creators and busy founders',
        style: 'pov_storytelling',
        energy: 'urgent_breaking'
      },
      fitness: {
        product: 'HydraPulse Electrolytes',
        target: 'Runners and marathon athletes',
        style: 'reaction',
        energy: 'hyper_enthusiastic'
      }
    };

    function applyPreset(key) {
      const p = presets[key];
      if (p) {
        document.getElementById('productInput').value = p.product;
        document.getElementById('targetInput').value = p.target;
        document.getElementById('hookSelect').value = p.style;
        document.getElementById('energySelect').value = p.energy;
      }
    }

    async function loadHistory() {
      try {
        const res = await fetch('/api/history');
        const data = await res.json();
        if (data.jobs && data.jobs.length > 0) {
          renderJob(data.jobs[0]);
          let html = '';
          data.jobs.forEach(j => {
            html += '<div class="gallery-item" onclick=\\'renderJob(' + JSON.stringify(j).replace(/'/g, "&apos;") + ')\\'>';
            html += '<div class="gallery-title">' + (j.product || 'Campaign') + '</div>';
            html += '<div class="gallery-sub">' + (j.character?.name || 'Creator') + ' • ' + (j.metadata?.videoModel || 'model') + ' • ' + (j.script?.totalDurationSeconds || 22) + 's</div>';
            html += '</div>';
          });
          historyGrid.innerHTML = html;
        } else {
          historyGrid.innerHTML = '<p style="color: var(--text-3);">No past videos found.</p>';
        }
      } catch (e) {
        historyGrid.innerHTML = '<p style="color: var(--text-3);">Failed to load history.</p>';
      }
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;

      const payload = {
        product: document.getElementById('productInput').value,
        target: document.getElementById('targetInput').value,
        model: document.getElementById('engineSelect').value,
        aspectRatio: document.getElementById('aspectSelect').value,
        style: document.getElementById('hookSelect').value,
        vocalEnergy: document.getElementById('energySelect').value,
        characterOverrides: {
          customPhotoBase64: customFaceBase64,
          faceLockWeight: Number(document.getElementById('faceWeightSlider').value) / 100,
        },
        voiceoverOptions: {
          useF5Cloning: !!customVoiceBase64,
          referenceAudioClip: customVoiceBase64,
        }
      };

      stageFeed.innerHTML = '<div style="text-align: center; padding: 60px 20px;"><div style="font-size: 2.2rem; margin-bottom: 12px; animation: pulse 1s infinite;">⚡</div><p id="hudStageTitle" style="font-weight: 700; color: #fff; font-size: 1.1rem;">Autonomous Pipeline Initializing...</p><div style="width: 280px; height: 6px; background: var(--surface-3); border-radius: 99px; margin: 16px auto; overflow: hidden;"><div id="hudProgressBar" style="width: 15%; height: 100%; background: linear-gradient(90deg, var(--accent), var(--cyan)); transition: width 0.3s ease;"></div></div><p id="hudDetailText" style="color: var(--text-2); font-size: 0.82rem; font-family: var(--mono);">Preparing neural compute nodes...</p></div>';

      // Connect SSE stream for live HUD updates
      const sse = new EventSource('/api/progress-stream');
      sse.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'progress') {
            const pct = Math.round((data.step / data.totalSteps) * 100);
            const titleEl = document.getElementById('hudStageTitle');
            const barEl = document.getElementById('hudProgressBar');
            const detailEl = document.getElementById('hudDetailText');
            if (titleEl) titleEl.innerText = 'Step ' + data.step + '/5: ' + data.stageName;
            if (barEl) barEl.style.width = pct + '%';
            if (detailEl) detailEl.innerText = data.detail;
          }
        } catch {}
      };

      try {
        if (currentMode === 'batch') {
          const res = await fetch('/api/batch-generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          renderBatch(data);
        } else {
          const res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          renderJob(data);
        }
        async function publishCampaign(jobId) {
      const platform = prompt('Select publish target: "tiktok_ads", "meta_ads", or "webhook"', 'tiktok_ads');
      if (!platform) return;
      try {
        const res = await fetch('/api/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobId, platform })
        });
        const data = await res.json();
        alert('🚀 [Publish Success]\\n' + data.message);
      } catch (e) {
        alert('Publish failed: ' + e.message);
      }
    }

    loadHistory();
      } catch (err) {
        stageFeed.innerHTML = '<p style="color: var(--pink); text-align: center;">Error: ' + err.message + '</p>';
      } finally {
        submitBtn.disabled = false;
        setMode(currentMode);
      }
    });

    function renderJob(data) {
      if (!data) return;

      const jobId = data.jobId || (data.outputVideoUrl ? data.outputVideoUrl.split('/').pop().replace('_master.mp4', '') : 'job');
      exportHub.innerHTML = '<button onclick="publishCampaign(\\'' + jobId + '\\')" class="btn-outline" style="border-color: var(--cyan); color: var(--cyan);">🚀 1-Click Publish</button> <a href="/api/export/' + jobId + '" class="btn-outline">📦 ZIP Bundle</a> <a href="' + data.outputVideoUrl + '" download class="btn-outline" style="border-color: var(--accent); color: #fff;">⬇️ Master MP4</a>';

      let html = '<div class="player-hero-card">';
      html += '<div class="video-viewport">';
      if (data.outputVideoUrl) {
        html += '<video controls autoplay loop playsinline src="' + data.outputVideoUrl + '"></video>';
      } else {
        html += '<div style="color: var(--text-3);">Preview unavailable</div>';
      }
      html += '</div>';

      html += '<div class="metadata-panel">';
      html += '<div>';
      html += '<h2 style="font-size: 1.25rem; font-weight: 800; color: #fff; margin-bottom: 4px;">' + (data.product || 'Master Cut') + '</h2>';
      html += '<p style="font-size: 0.82rem; color: var(--text-2);">' + (data.character?.name || 'Creator') + ' • ' + (data.metadata?.videoModel || 'seedance-2.5') + ' • ' + (data.metadata?.aspectRatio || '9:16') + '</p>';
      html += '</div>';

      if (data.script?.hookScore) {
        html += '<div class="critic-card">';
        html += '<div class="critic-header"><span>🎯 ViMax Critic Evaluation</span><span>AI Directed</span></div>';
        html += '<div class="critic-metrics">';
        html += '<div class="metric-pill"><div class="label">Virality Score</div><div class="value">' + data.script.hookScore.viralityScore + '/100</div></div>';
        html += '<div class="metric-pill"><div class="label">3s Retention</div><div class="value">' + data.script.hookScore.retentionPredictionPct + '%</div></div>';
        html += '</div>';
        html += '<p style="font-size: 0.78rem; color: var(--text-2); line-height: 1.4;"><em>"' + data.script.hookScore.feedback + '"</em></p>';
        html += '</div>';
      }

      html += '<div>';
      html += '<span class="section-title">🎞️ Scene Storyboard Breakdown</span>';
      html += '<div class="timeline-strip">';
      (data.scenes || []).forEach(s => {
        html += '<div class="scene-block">';
        html += '<div class="scene-meta-row"><span>SCENE ' + s.index + '</span><span>' + s.durationSeconds + 's</span></div>';
        html += '<div class="scene-narration">"' + s.narration + '"</div>';
        html += '<div class="scene-camera">' + s.cameraMovement + '</div>';
        html += '</div>';
      });
      html += '</div></div>';

      html += '</div></div>';
      stageFeed.innerHTML = html;
    }

    function renderBatch(matrix) {
      let html = '<div style="margin-bottom: 14px; padding: 14px; background: rgba(16,185,129,0.08); border: 1px solid var(--emerald); border-radius: 10px;">';
      html += '<h2 style="color: var(--emerald); font-size: 1.1rem; font-weight: 700;">🔥 3-Hook A/B Campaign Matrix</h2>';
      html += '<p style="color: var(--text-2); font-size: 0.85rem; margin-top: 2px;">' + matrix.totalVariants + ' video variations ready for ad network deployment</p>';
      html += '</div>';

      html += '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px;">';
      (matrix.variations || []).forEach((v, idx) => {
        html += '<div style="background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px;">';
        html += '<div style="font-weight: 700; color: var(--accent-light); font-size: 0.95rem;">Variant ' + String.fromCharCode(65 + idx) + ': ' + v.hookName + '</div>';
        if (v.result?.outputVideoUrl) {
          html += '<video controls playsinline style="width: 100%; border-radius: 8px; background: #000;" src="' + v.result.outputVideoUrl + '"></video>';
          html += '<div style="text-align: right;"><a href="' + v.result.outputVideoUrl + '" download class="btn-outline" style="font-size: 0.72rem; padding: 4px 10px;">⬇️ Download MP4</a></div>';
        }
        html += '<div style="background: var(--surface-2); padding: 10px; border-radius: 8px; font-size: 0.82rem; color: #fff;">' + v.adCopy + '</div>';
        html += '<div style="font-size: 0.75rem; color: var(--cyan);">' + v.hashtags.join(' ') + '</div>';
        html += '</div>';
      });
      html += '</div>';

      stageFeed.innerHTML = html;
    }

    async function publishCampaign(jobId) {
      const platform = prompt('Select publish target: "tiktok_ads", "meta_ads", or "webhook"', 'tiktok_ads');
      if (!platform) return;
      try {
        const res = await fetch('/api/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobId, platform })
        });
        const data = await res.json();
        alert('🚀 [Publish Success]\\n' + data.message);
      } catch (e) {
        alert('Publish failed: ' + e.message);
      }
    }

    loadHistory();
  </script>
</body>
</html>
  `);
});

function startServer(portToTry: number) {
  const server = app.listen(portToTry, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 [HIGGSFIELD // OS Studio 2026] Live at:`);
    console.log(`👉 http://localhost:${portToTry}`);
    console.log(`======================================================\n`);
  });

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[Open Higgsfield] Port ${portToTry} in use, trying port ${portToTry + 1}...`);
      startServer(portToTry + 1);
    } else {
      console.error('[Open Higgsfield] Server error:', err);
    }
  });
}

startServer(defaultPort);

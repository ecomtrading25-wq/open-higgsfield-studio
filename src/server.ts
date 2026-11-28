import express from 'express';
import archiver from 'archiver';
import { HiggsfieldPipeline } from './pipeline';
import { CampaignMatrixEngine } from './campaignMatrix';
import { SocialPublisher } from './publisher';
import { ScriptGenerator } from './scriptGenerator';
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
const scriptGen = new ScriptGenerator();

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

app.post('/api/draft-script', (req, res) => {
  try {
    const { product, target, style } = req.body;
    const script = scriptGen.generateUGCScript(
      product || 'SaaS Growth Engine',
      target || 'Startup Founders',
      style || 'relatable_rant'
    );
    res.json({ script, hookScore: script.hookScore });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/score-hook', (req, res) => {
  try {
    const { hookText, hookStyle } = req.body;
    const mockScene = {
      index: 1,
      type: 'hook' as const,
      durationSeconds: 3,
      narration: hookText || '',
      visualPrompt: '',
      cameraMovement: '',
      emotion: '',
      bRollRequired: false,
    };
    const score = scriptGen.evaluateHookViMax(mockScene, hookStyle || 'relatable_rant');
    res.json(score);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/generate', async (req, res) => {
  try {
    const { product, target, style, model, aspectRatio, characterOverrides, voicePreset, vocalEnergy, voiceoverOptions, customScript } = req.body;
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
      customScript,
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
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HIGGSFIELD // OS Studio 2026 — Light & New Age</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    /* ========================================================
       2026 LIGHT & NEW AGE SPATIAL DESIGN SYSTEM
       ======================================================== */
    :root {
      /* 2026 Light Luminescence (Default) */
      --bg: #F8FAFC;
      --bg-gradient: 
        radial-gradient(at 0% 0%, rgba(99, 102, 241, 0.09) 0px, transparent 50%),
        radial-gradient(at 100% 0%, rgba(6, 182, 212, 0.08) 0px, transparent 50%),
        radial-gradient(at 50% 100%, rgba(236, 72, 153, 0.05) 0px, transparent 50%),
        radial-gradient(at 100% 100%, rgba(16, 185, 129, 0.04) 0px, transparent 40%);
      --surface-1: #FFFFFF;
      --surface-2: #F1F5F9;
      --surface-3: #E2E8F0;
      --surface-card: rgba(255, 255, 255, 0.82);
      --surface-glass: rgba(255, 255, 255, 0.75);
      --surface-input: #FFFFFF;
      --border: rgba(15, 23, 42, 0.08);
      --border-subtle: rgba(15, 23, 42, 0.04);
      --border-focus: rgba(99, 102, 241, 0.55);
      --border-card: rgba(226, 232, 240, 0.9);
      --text-1: #0F172A;
      --text-2: #475569;
      --text-3: #94A3B8;
      --accent: #4F46E5;
      --accent-light: #6366F1;
      --accent-glow: rgba(79, 70, 229, 0.16);
      --accent-gradient: linear-gradient(135deg, #4F46E5, #6366F1 50%, #06B6D4 100%);
      --cyan: #0284C7;
      --cyan-light: #06B6D4;
      --cyan-glow: rgba(6, 182, 212, 0.15);
      --emerald: #059669;
      --emerald-light: #10B981;
      --pink: #E11D48;
      --card-shadow: 0 10px 30px -4px rgba(15, 23, 42, 0.06), 0 4px 12px -2px rgba(15, 23, 42, 0.03);
      --hero-shadow: 0 25px 60px -12px rgba(79, 70, 229, 0.12), 0 12px 24px -4px rgba(15, 23, 42, 0.05);
      --font: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      --mono: 'JetBrains Mono', monospace;
    }

    [data-theme="dark"] {
      /* 2026 Obsidian Void */
      --bg: #030712;
      --bg-gradient: 
        radial-gradient(ellipse 80% 50% at 50% -20%, rgba(99, 102, 241, 0.18), transparent),
        radial-gradient(circle at 100% 100%, rgba(6, 182, 212, 0.08), transparent 40%),
        radial-gradient(circle at 0% 100%, rgba(236, 72, 153, 0.06), transparent 40%);
      --surface-1: #0B0F19;
      --surface-2: #111827;
      --surface-3: #1F2937;
      --surface-card: rgba(11, 15, 25, 0.78);
      --surface-glass: rgba(17, 24, 39, 0.7);
      --surface-input: rgba(17, 24, 39, 0.85);
      --border: rgba(255, 255, 255, 0.08);
      --border-subtle: rgba(255, 255, 255, 0.04);
      --border-focus: rgba(99, 102, 241, 0.6);
      --border-card: rgba(255, 255, 255, 0.08);
      --text-1: #F9FAFB;
      --text-2: #9CA3AF;
      --text-3: #6B7280;
      --accent: #6366F1;
      --accent-light: #818CF8;
      --accent-glow: rgba(99, 102, 241, 0.25);
      --accent-gradient: linear-gradient(135deg, #6366F1, #818CF8 50%, #06B6D4 100%);
      --cyan: #06B6D4;
      --cyan-light: #22D3EE;
      --cyan-glow: rgba(6, 182, 212, 0.2);
      --emerald: #10B981;
      --emerald-light: #34D399;
      --pink: #EC4899;
      --card-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
      --hero-shadow: 0 25px 60px -12px rgba(0, 0, 0, 0.7);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      background-color: var(--bg);
      background-image: var(--bg-gradient);
      background-attachment: fixed;
      color: var(--text-1);
      font-family: var(--font);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
      transition: background 0.3s ease, color 0.3s ease;
    }

    /* Ambient Spatial Aura Header */
    nav.topbar {
      height: 68px;
      border-bottom: 1px solid var(--border);
      background: var(--surface-glass);
      backdrop-filter: blur(24px) saturate(180%);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 32px;
      position: sticky;
      top: 0;
      z-index: 50;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
      transition: all 0.3s ease;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .brand-logo {
      width: 38px;
      height: 38px;
      border-radius: 11px;
      background: var(--accent-gradient);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 20px var(--accent-glow);
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .brand-logo:hover {
      transform: scale(1.05) rotate(2deg);
    }

    .brand-logo svg {
      width: 20px;
      height: 20px;
      fill: white;
    }

    .brand-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .brand-title {
      font-size: 1.12rem;
      font-weight: 800;
      letter-spacing: -0.025em;
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--text-1);
    }

    .version-tag {
      font-family: var(--mono);
      font-size: 0.65rem;
      font-weight: 600;
      padding: 2px 8px;
      background: rgba(99, 102, 241, 0.1);
      color: var(--accent);
      border: 1px solid rgba(99, 102, 241, 0.25);
      border-radius: 9999px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .top-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    /* Theme Switcher Toggle */
    .theme-toggle-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 9999px;
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--text-2);
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
      transition: all 0.2s ease;
    }

    .theme-toggle-btn:hover {
      color: var(--text-1);
      border-color: var(--accent);
      box-shadow: 0 4px 12px var(--accent-glow);
      transform: translateY(-1px);
    }

    .status-indicator {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.78rem;
      color: var(--text-2);
      font-family: var(--mono);
      background: var(--surface-1);
      padding: 7px 14px;
      border-radius: 9999px;
      border: 1px solid var(--border);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--emerald-light);
      box-shadow: 0 0 10px var(--emerald-light);
      animation: pulse 2s infinite ease-in-out;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.85); }
    }

    /* Main Spatial Studio Grid */
    .studio-container {
      display: grid;
      grid-template-columns: 480px 1fr;
      flex: 1;
      height: calc(100vh - 68px);
      overflow: hidden;
    }

    /* Left Control Sidebar */
    aside.sidebar {
      background: var(--surface-glass);
      border-right: 1px solid var(--border);
      backdrop-filter: blur(28px) saturate(180%);
      overflow-y: auto;
      padding: 28px 24px;
      display: flex;
      flex-direction: column;
      gap: 22px;
      transition: background 0.3s ease;
    }

    /* Mode Segmented Controls */
    .mode-toggle-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 5px;
      gap: 6px;
    }

    .mode-tab {
      background: transparent;
      border: none;
      color: var(--text-2);
      padding: 10px 14px;
      font-size: 0.84rem;
      font-weight: 700;
      border-radius: 9px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .mode-tab.active {
      background: var(--surface-1);
      color: var(--accent);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
    }

    [data-theme="dark"] .mode-tab.active {
      background: var(--surface-3);
      color: #FFFFFF;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    }

    .section-title {
      font-size: 0.72rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.09em;
      color: var(--text-3);
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .field-label {
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--text-1);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .field-label-desc {
      font-size: 0.72rem;
      color: var(--cyan);
      font-family: var(--mono);
      font-weight: 600;
    }

    input[type="text"], select, textarea {
      width: 100%;
      background: var(--surface-input);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 11px 16px;
      color: var(--text-1);
      font-size: 0.9rem;
      font-family: var(--font);
      outline: none;
      transition: all 0.18s ease;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
    }

    input[type="text"]:focus, select:focus, textarea:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-glow);
    }

    /* Radiant Preset Chips */
    .chip-scroll {
      display: flex;
      gap: 7px;
      overflow-x: auto;
      padding-bottom: 4px;
    }

    .chip-scroll::-webkit-scrollbar { height: 3px; }
    .chip-scroll::-webkit-scrollbar-thumb { background: var(--surface-3); border-radius: 99px; }

    .chip {
      white-space: nowrap;
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 0.76rem;
      color: var(--text-2);
      cursor: pointer;
      font-weight: 600;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
      transition: all 0.16s ease;
    }

    .chip:hover {
      color: var(--accent);
      border-color: var(--accent);
      background: var(--surface-2);
      transform: translateY(-1px);
    }

    /* Spatial Dropzone Cards */
    .drop-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .dropzone-card {
      border: 1.5px dashed var(--border);
      background: var(--surface-1);
      border-radius: 12px;
      padding: 16px 12px;
      text-align: center;
      cursor: pointer;
      position: relative;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 110px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
    }

    .dropzone-card:hover {
      border-color: var(--accent);
      background: var(--surface-2);
      transform: translateY(-2px);
      box-shadow: 0 8px 20px var(--accent-glow);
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
      font-size: 1.6rem;
      margin-bottom: 5px;
    }

    .drop-title {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--text-1);
    }

    .drop-hint {
      font-size: 0.68rem;
      color: var(--text-3);
      margin-top: 2px;
    }

    .preview-thumb {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid var(--accent);
      display: none;
      margin-bottom: 4px;
    }

    /* 2026 Primary Action Button */
    .btn-generate {
      background: var(--accent-gradient);
      color: #FFFFFF;
      border: none;
      padding: 15px 22px;
      border-radius: 12px;
      font-size: 0.98rem;
      font-weight: 800;
      letter-spacing: -0.01em;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      box-shadow: 0 8px 24px var(--accent-glow);
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      position: sticky;
      bottom: 0;
      margin-top: auto;
    }

    .btn-generate:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 32px var(--accent-glow);
    }

    .btn-generate:disabled {
      opacity: 0.55;
      cursor: not-allowed;
      transform: none;
    }

    /* Main Stage / Spatial Canvas */
    main.stage {
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 36px 40px;
      gap: 32px;
    }

    .stage-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid var(--border);
      padding-bottom: 20px;
    }

    .stage-title {
      font-size: 1.6rem;
      font-weight: 900;
      letter-spacing: -0.03em;
      color: var(--text-1);
    }

    .stage-subtitle {
      color: var(--text-2);
      font-size: 0.88rem;
      margin-top: 4px;
    }

    .stage-actions {
      display: flex;
      gap: 10px;
    }

    .btn-outline {
      background: var(--surface-1);
      border: 1px solid var(--border);
      color: var(--text-2);
      font-size: 0.82rem;
      font-weight: 700;
      padding: 8px 16px;
      border-radius: 9px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
      transition: all 0.16s ease;
    }

    .btn-outline:hover {
      color: var(--accent);
      border-color: var(--accent);
      box-shadow: 0 4px 14px var(--accent-glow);
      transform: translateY(-1px);
    }

    /* Spatial Video Player Hero Card */
    .player-hero-card {
      display: grid;
      grid-template-columns: 360px 1fr;
      background: var(--surface-card);
      border: 1px solid var(--border-card);
      border-radius: 20px;
      overflow: hidden;
      box-shadow: var(--hero-shadow);
      backdrop-filter: blur(28px) saturate(180%);
    }

    .video-viewport {
      background: #000000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      position: relative;
    }

    .video-viewport video {
      max-height: 540px;
      width: 100%;
      border-radius: 12px;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.6);
      background: #0B0F19;
    }

    .metadata-panel {
      padding: 32px;
      display: flex;
      flex-direction: column;
      gap: 22px;
      border-left: 1px solid var(--border);
      overflow-y: auto;
    }

    /* ViMax Critic Spatial Card */
    .critic-card {
      background: linear-gradient(135deg, rgba(6, 182, 212, 0.06), rgba(99, 102, 241, 0.04));
      border: 1px solid rgba(6, 182, 212, 0.25);
      border-radius: 14px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .critic-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.85rem;
      font-weight: 800;
      color: var(--cyan);
      letter-spacing: 0.03em;
    }

    .critic-metrics {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .metric-pill {
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
    }

    .metric-pill .label {
      font-size: 0.7rem;
      font-weight: 700;
      color: var(--text-3);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .metric-pill .value {
      font-size: 1.35rem;
      font-weight: 900;
      font-family: var(--mono);
      color: var(--text-1);
      margin-top: 3px;
    }

    /* Audio Equalizer Visualizer */
    .equalizer-bar-strip {
      display: flex;
      align-items: flex-end;
      gap: 3px;
      height: 18px;
    }

    .eq-bar {
      width: 3px;
      background: var(--accent);
      border-radius: 99px;
      animation: eqBounce 1.2s infinite ease-in-out;
    }

    .eq-bar:nth-child(2) { animation-delay: 0.2s; }
    .eq-bar:nth-child(3) { animation-delay: 0.4s; }
    .eq-bar:nth-child(4) { animation-delay: 0.1s; }
    .eq-bar:nth-child(5) { animation-delay: 0.3s; }

    @keyframes eqBounce {
      0%, 100% { height: 4px; }
      50% { height: 16px; }
    }

    /* Scene Storyboard Strip */
    .timeline-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px;
      margin-top: 8px;
    }

    .scene-block {
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 9px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .scene-block:hover {
      border-color: var(--accent);
      transform: translateY(-2px);
      box-shadow: 0 6px 18px var(--accent-glow);
    }

    .scene-meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
      font-family: var(--mono);
      font-weight: 700;
      color: var(--accent);
    }

    .scene-narration {
      font-size: 0.85rem;
      line-height: 1.45;
      color: var(--text-1);
    }

    .scene-camera {
      font-size: 0.72rem;
      color: var(--text-3);
      font-style: italic;
    }

    /* Past Productions History Grid */
    .history-card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 18px;
    }

    .gallery-item {
      background: var(--surface-1);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: var(--card-shadow);
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .gallery-item:hover {
      border-color: var(--accent);
      transform: translateY(-3px);
      box-shadow: 0 12px 28px var(--accent-glow);
    }

    .gallery-title {
      font-size: 1rem;
      font-weight: 800;
      color: var(--text-1);
    }

    .gallery-sub {
      font-size: 0.8rem;
      color: var(--text-2);
      display: flex;
      align-items: center;
      gap: 8px;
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
      <div class="brand-info">
        <div class="brand-title">
          HIGGSFIELD // OS Studio
          <span class="version-tag">2026.4 Spatial</span>
        </div>
      </div>
    </div>
    <div class="top-actions">
      <!-- Light / Dark Theme Switcher -->
      <button class="theme-toggle-btn" id="themeToggleBtn" onclick="toggleTheme()">
        <span id="themeIcon">🌙</span>
        <span id="themeText">Obsidian Dark</span>
      </button>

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
        <span class="section-title">✨ 2026 Viral Presets</span>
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
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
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
          <label class="field-label">
            <span>Vocal Cadence & Energy</span>
            <div class="equalizer-bar-strip">
              <div class="eq-bar"></div>
              <div class="eq-bar"></div>
              <div class="eq-bar"></div>
              <div class="eq-bar"></div>
              <div class="eq-bar"></div>
            </div>
          </label>
          <select id="energySelect">
            <option value="candid_conversational" selected>Candid Conversational (Natural)</option>
            <option value="hyper_enthusiastic">Hyper Enthusiastic (1.12x + Pitch Up)</option>
            <option value="secretive_whisper">Secretive Whisper (Intimate Mystery)</option>
            <option value="urgent_breaking">Urgent Breaking (Fast Pacing)</option>
          </select>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: auto; position: sticky; bottom: 0; background: var(--surface-glass); backdrop-filter: blur(20px); padding-top: 10px;">
          <button type="button" onclick="preflightScript()" class="btn-outline" style="border-color: var(--accent); color: var(--accent); font-weight: 800; padding: 13px 8px; justify-content: center; border-radius: 12px; font-size: 0.85rem;">
            <span>📝 Pre-Flight</span>
          </button>
          <button type="submit" id="submitBtn" class="btn-generate" style="margin-top: 0; padding: 13px 12px; font-size: 0.88rem;">
            <span>⚡ Generate</span>
          </button>
        </div>
      </form>
    </aside>

    <!-- Main Stage -->
    <main class="stage">
      <div class="stage-header">
        <div>
          <h1 class="stage-title">Autonomous Creative Canvas</h1>
          <p class="stage-subtitle">Storyboarding, kinetic captions, layered audio mixing, and neural video synthesis</p>
        </div>
        <div class="stage-actions">
          <span id="exportHub"></span>
        </div>
      </div>

      <!-- Feed Container -->
      <div id="stageFeed">
        <div style="text-align: center; padding: 70px 20px; color: var(--text-3);">
          <div style="font-size: 2.8rem; margin-bottom: 14px;">🎬</div>
          <p style="font-weight: 700; color: var(--text-1); font-size: 1.15rem;">Ready to synthesize your campaign.</p>
          <p style="font-size: 0.88rem; margin-top: 6px; color: var(--text-2);">Select an industry preset or drop a creator face, then hit Generate.</p>
        </div>
      </div>

      <!-- History Section -->
      <div>
        <h2 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 18px; color: var(--text-1);">📂 Past Generated Productions</h2>
        <div id="historyGrid" class="history-card-grid">
          <p style="color: var(--text-3); font-size: 0.88rem;">Loading past productions...</p>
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

    // Theme Toggle Logic (Light Luminescence ↔ Obsidian Void)
    function initTheme() {
      const savedTheme = localStorage.getItem('higgsfield_theme') || 'light';
      document.documentElement.setAttribute('data-theme', savedTheme);
      updateThemeUI(savedTheme);
    }

    function toggleTheme() {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('higgsfield_theme', next);
      updateThemeUI(next);
    }

    function updateThemeUI(theme) {
      const icon = document.getElementById('themeIcon');
      const text = document.getElementById('themeText');
      if (theme === 'dark') {
        icon.innerText = '☀️';
        text.innerText = 'Luminescent Light';
      } else {
        icon.innerText = '🌙';
        text.innerText = 'Obsidian Dark';
      }
    }

    initTheme();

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

    function renderJob(data) {
      if (!data) return;

      const jobId = data.jobId || (data.outputVideoUrl ? data.outputVideoUrl.split('/').pop().replace('_master.mp4', '') : 'job');
      exportHub.innerHTML = '<button onclick="publishCampaign(\\'' + jobId + '\\')" class="btn-outline" style="border-color: var(--cyan); color: var(--cyan);">🚀 1-Click Publish</button> <a href="/api/export/' + jobId + '" class="btn-outline">📦 ZIP Bundle</a> <a href="' + data.outputVideoUrl + '" download class="btn-outline" style="border-color: var(--accent); color: var(--accent);">⬇️ Master MP4</a>';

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
      html += '<h2 style="font-size: 1.35rem; font-weight: 900; color: var(--text-1); margin-bottom: 4px;">' + (data.product || 'Master Cut') + '</h2>';
      html += '<p style="font-size: 0.85rem; color: var(--text-2);">' + (data.character?.name || 'Creator') + ' • ' + (data.metadata?.videoModel || 'seedance-2.5') + ' • ' + (data.metadata?.aspectRatio || '9:16') + '</p>';
      html += '</div>';

      if (data.script?.hookScore) {
        html += '<div class="critic-card">';
        html += '<div class="critic-header"><span>🎯 ViMax Critic Evaluation</span><span>AI Directed</span></div>';
        html += '<div class="critic-metrics">';
        html += '<div class="metric-pill"><div class="label">Virality Score</div><div class="value">' + data.script.hookScore.viralityScore + '/100</div></div>';
        html += '<div class="metric-pill"><div class="label">3s Retention</div><div class="value">' + data.script.hookScore.retentionPredictionPct + '%</div></div>';
        html += '</div>';
        html += '<p style="font-size: 0.82rem; color: var(--text-2); line-height: 1.45;"><em>"' + data.script.hookScore.feedback + '"</em></p>';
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
      let html = '<div style="margin-bottom: 16px; padding: 18px; background: rgba(16,185,129,0.08); border: 1px solid var(--emerald); border-radius: 14px;">';
      html += '<h2 style="color: var(--emerald); font-size: 1.15rem; font-weight: 800;">🔥 3-Hook A/B Campaign Matrix</h2>';
      html += '<p style="color: var(--text-2); font-size: 0.88rem; margin-top: 3px;">' + matrix.totalVariants + ' video variations ready for ad network deployment</p>';
      html += '</div>';

      html += '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px;">';
      (matrix.variations || []).forEach((v, idx) => {
        html += '<div style="background: var(--surface-1); border: 1px solid var(--border); border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 12px; box-shadow: var(--card-shadow);">';
        html += '<div style="font-weight: 800; color: var(--accent); font-size: 1rem;">Variant ' + String.fromCharCode(65 + idx) + ': ' + v.hookName + '</div>';
        if (v.result?.outputVideoUrl) {
          html += '<video controls playsinline style="width: 100%; border-radius: 10px; background: #000;" src="' + v.result.outputVideoUrl + '"></video>';
          html += '<div style="text-align: right;"><a href="' + v.result.outputVideoUrl + '" download class="btn-outline" style="font-size: 0.76rem; padding: 5px 12px;">⬇️ Download MP4</a></div>';
        }
        html += '<div style="background: var(--surface-2); padding: 12px; border-radius: 10px; font-size: 0.85rem; color: var(--text-1);">' + v.adCopy + '</div>';
        html += '<div style="font-size: 0.78rem; color: var(--cyan); font-weight: 600;">' + v.hashtags.join(' ') + '</div>';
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

    let currentPreflightScript = null;
    let hookDebounceTimer = null;

    async function preflightScript() {
      const product = document.getElementById('productInput').value;
      const target = document.getElementById('targetInput').value;
      const style = document.getElementById('hookSelect').value;

      stageFeed.innerHTML = '<div style="text-align: center; padding: 60px 20px;"><div style="font-size: 2.2rem; margin-bottom: 12px; animation: pulse 1s infinite;">📝</div><p style="font-weight: 800; color: var(--text-1); font-size: 1.15rem;">Synthesizing 5-Scene Viral Arc & ViMax Stop-Rate...</p></div>';

      try {
        const res = await fetch('/api/draft-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product, target, style })
        });
        const data = await res.json();
        currentPreflightScript = data.script;
        renderPreflightStudio(data.script);
      } catch (err) {
        stageFeed.innerHTML = '<p style="color: var(--pink); text-align: center;">Pre-flight failed: ' + err.message + '</p>';
      }
    }

    function renderPreflightStudio(script) {
      exportHub.innerHTML = '<button onclick="executeRender(currentPreflightScript)" class="btn-generate" style="padding: 9px 18px; font-size: 0.85rem; position: static;">🚀 Render Video from this Script</button>';

      let html = '<div style="display: flex; flex-direction: column; gap: 20px;">';
      html += '<div style="background: linear-gradient(135deg, rgba(79, 70, 229, 0.08), rgba(6, 182, 212, 0.06)); border: 1px solid rgba(79, 70, 229, 0.25); border-radius: 16px; padding: 22px; display: flex; align-items: center; justify-content: space-between;">';
      html += '<div><span style="font-size: 0.72rem; font-family: var(--mono); font-weight: 800; color: var(--accent); text-transform: uppercase;">⚡ 2026 Live Script Studio</span><h2 style="font-size: 1.3rem; font-weight: 900; color: var(--text-1); margin-top: 4px;">' + script.productName + '</h2><p style="font-size: 0.82rem; color: var(--text-2);">Hook Archetype: ' + script.hookStyle + ' • Total Pacing: ' + script.totalDurationSeconds + 's</p></div>';
      html += '<button onclick="executeRender(currentPreflightScript)" class="btn-generate" style="padding: 11px 22px; font-size: 0.9rem; position: static;">🚀 Render Video</button>';
      html += '</div>';

      if (script.hookScore) {
        html += '<div class="critic-card" id="preflightCriticCard">';
        html += '<div class="critic-header"><span>🎯 ViMax Live Stop-Rate Radar</span><span id="preflightPacingBadge" style="font-family: var(--mono); color: var(--accent);">' + script.hookScore.recommendedPacing + '</span></div>';
        html += '<div class="critic-metrics">';
        html += '<div class="metric-pill"><div class="label">Virality Score</div><div class="value" id="radarVirality">' + script.hookScore.viralityScore + '/100</div></div>';
        html += '<div class="metric-pill"><div class="label">3s Retention Prediction</div><div class="value" id="radarRetention">' + script.hookScore.retentionPredictionPct + '%</div></div>';
        html += '</div>';
        html += '<p style="font-size: 0.82rem; color: var(--text-2); line-height: 1.45;" id="radarFeedback"><em>"' + script.hookScore.feedback + '"</em></p>';
        html += '</div>';
      }

      html += '<div><span class="section-title">✏️ Interactive Storyboard (Edit Lines to Re-score)</span>';
      html += '<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 8px;">';

      script.scenes.forEach((s, idx) => {
        html += '<div class="scene-block" style="padding: 18px;">';
        html += '<div class="scene-meta-row"><span>SCENE ' + s.index + ' — ' + s.type.toUpperCase() + ' (' + s.durationSeconds + 's)</span><span style="color: var(--text-3); font-style: italic;">' + s.cameraMovement + '</span></div>';
        html += '<textarea rows="2" style="margin-top: 8px; font-weight: 500; line-height: 1.4;" oninput="updateSceneNarration(' + idx + ', this.value)">' + s.narration + '</textarea>';
        html += '</div>';
      });

      html += '</div></div></div>';
      stageFeed.innerHTML = html;
    }

    function updateSceneNarration(index, text) {
      if (!currentPreflightScript) return;
      currentPreflightScript.scenes[index].narration = text;

      if (index === 0) {
        clearTimeout(hookDebounceTimer);
        hookDebounceTimer = setTimeout(async () => {
          try {
            const res = await fetch('/api/score-hook', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ hookText: text, hookStyle: document.getElementById('hookSelect').value })
            });
            const score = await res.json();
            currentPreflightScript.hookScore = score;
            const viralityEl = document.getElementById('radarVirality');
            const retentionEl = document.getElementById('radarRetention');
            const feedbackEl = document.getElementById('radarFeedback');
            const pacingEl = document.getElementById('preflightPacingBadge');
            if (viralityEl) viralityEl.innerText = score.viralityScore + '/100';
            if (retentionEl) retentionEl.innerText = score.retentionPredictionPct + '%';
            if (feedbackEl) feedbackEl.innerHTML = '<em>"' + score.feedback + '"</em>';
            if (pacingEl) pacingEl.innerText = score.recommendedPacing;
          } catch {}
        }, 250);
      }
    }

    function executeRender(customScript) {
      const payload = {
        product: document.getElementById('productInput').value,
        target: document.getElementById('targetInput').value,
        model: document.getElementById('engineSelect').value,
        aspectRatio: document.getElementById('aspectSelect').value,
        style: document.getElementById('hookSelect').value,
        vocalEnergy: document.getElementById('energySelect').value,
        customScript,
        characterOverrides: {
          customPhotoBase64: customFaceBase64,
          faceLockWeight: Number(document.getElementById('faceWeightSlider').value) / 100,
        },
        voiceoverOptions: {
          useF5Cloning: !!customVoiceBase64,
          referenceAudioClip: customVoiceBase64,
        }
      };
      runPipelineWithPayload(payload);
    }

    async function runPipelineWithPayload(payload) {
      submitBtn.disabled = true;
      stageFeed.innerHTML = '<div style="text-align: center; padding: 60px 20px;"><div style="font-size: 2.4rem; margin-bottom: 14px; animation: pulse 1s infinite;">⚡</div><p id="hudStageTitle" style="font-weight: 800; color: var(--text-1); font-size: 1.15rem;">Autonomous Pipeline Initializing...</p><div style="width: 320px; height: 7px; background: var(--surface-3); border-radius: 99px; margin: 18px auto; overflow: hidden;"><div id="hudProgressBar" style="width: 15%; height: 100%; background: var(--accent-gradient); transition: width 0.3s ease;"></div></div><p id="hudDetailText" style="color: var(--text-2); font-size: 0.85rem; font-family: var(--mono);">Preparing neural compute nodes...</p></div>';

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
        loadHistory();
      } catch (err) {
        stageFeed.innerHTML = '<p style="color: var(--pink); text-align: center;">Error: ' + err.message + '</p>';
      } finally {
        submitBtn.disabled = false;
        setMode(currentMode);
      }
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      executeRender(currentPreflightScript);
    });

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

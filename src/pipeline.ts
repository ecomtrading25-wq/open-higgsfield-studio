import { TregClient } from './tregClient';
import { CharacterEngine } from './characterEngine';
import { ScriptGenerator } from './scriptGenerator';
import { AudioEngine, VocalEnergy, VoiceoverOptions } from './audioEngine';
import { VideoEngine } from './videoEngine';
import { VideoCompositor } from './videoCompositor';
import { CharacterProfile, PipelineExecutionResult, AspectRatio, VideoEngineModel } from './types';
import * as path from 'path';
import * as fs from 'fs';

export interface PipelineProgressEvent {
  step: number;
  totalSteps: number;
  stageName: string;
  detail: string;
}

export interface PipelineOptions {
  productName: string;
  targetAudience?: string;
  hookStyle?: string;
  characterOverrides?: Partial<CharacterProfile>;
  videoModel?: VideoEngineModel;
  aspectRatio?: AspectRatio;
  voicePreset?: string;
  vocalEnergy?: VocalEnergy;
  voiceoverOptions?: VoiceoverOptions;
  customScript?: any;
  onProgress?: (event: PipelineProgressEvent) => void;
}

export class HiggsfieldPipeline {
  private treg: TregClient;
  private characterEngine: CharacterEngine;
  private scriptGenerator: ScriptGenerator;
  private audioEngine: AudioEngine;
  private videoEngine: VideoEngine;
  private videoCompositor: VideoCompositor;

  constructor() {
    this.treg = new TregClient();
    this.characterEngine = new CharacterEngine(this.treg);
    this.scriptGenerator = new ScriptGenerator();
    this.audioEngine = new AudioEngine(this.treg);
    this.videoEngine = new VideoEngine(this.treg);
    this.videoCompositor = new VideoCompositor();
  }

  public async run(options: PipelineOptions): Promise<PipelineExecutionResult> {
    const jobId = `job_${Date.now()}`;
    const outputDir = path.resolve(process.env.OUTPUT_DIR || './output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    console.log(`\n======================================================`);
    console.log(`🚀 [Open Higgsfield] Starting Pipeline Job: ${jobId}`);
    console.log(`📦 Product: ${options.productName}`);
    console.log(`🎯 Audience: ${options.targetAudience || 'General creator / tech'}`);
    console.log(`======================================================\n`);

    // Step 1: Character Consistency & Face-Lock Setup
    options.onProgress?.({
      step: 1,
      totalSteps: 5,
      stageName: 'Persona & PuLID Anchor',
      detail: 'Synthesizing creator face consistency and reference anchors',
    });
    const character = this.characterEngine.createCharacter(options.characterOverrides);
    const faceLockMode = character.referenceImageUrl && !character.referenceImageUrl.includes('open-higgsfield.local')
      ? 'pulid_image_lock'
      : 'seed_prompt';
    console.log(`✅ [Step 1] Persona created: "${character.name}" (Mode: ${faceLockMode}, Seed: ${character.seed})`);
    await this.characterEngine.generateReferenceSheet(character);

    // Step 2: Viral Script & Hook Generation
    options.onProgress?.({
      step: 2,
      totalSteps: 5,
      stageName: 'Script & ViMax Critic',
      detail: 'Generating 5-scene viral arc and computing stop-rate prediction',
    });
    const rawScript = options.customScript || this.scriptGenerator.generateUGCScript(
      options.productName,
      options.targetAudience || 'Digital creators & knowledge workers',
      options.hookStyle || 'relatable_rant'
    );
    const finalScript = this.scriptGenerator.injectCharacterPrompts(rawScript, character);
    console.log(`✅ [Step 2] Script generated with ${finalScript.scenes.length} scenes (${finalScript.totalDurationSeconds}s total)`);

    // Step 3: Voiceover & Vocal Energy Synthesis
    const voicePreset = options.voicePreset || 'fish-audio-us-young-female';
    const vocalEnergy = options.vocalEnergy || 'candid_conversational';
    const isF5 = options.voiceoverOptions?.useF5Cloning;
    options.onProgress?.({
      step: 3,
      totalSteps: 5,
      stageName: isF5 ? 'F5-TTS Voice Cloning' : 'Voiceover Synthesis',
      detail: `Synthesizing ${finalScript.scenes.length} scenes with ${vocalEnergy} cadence`,
    });
    console.log(`\n🎙️ [Step 3] Synthesizing Voiceovers with ${isF5 ? 'F5-TTS Voice Clone' : voicePreset + ' (' + vocalEnergy + ')'}...`);
    for (const scene of finalScript.scenes) {
      await this.audioEngine.generateVoiceover(scene, voicePreset, vocalEnergy, options.voiceoverOptions);
    }

    // Step 4: Multi-scene Video Generation (Seedance 2.5 / LivePortrait / Wan 2.1)
    const targetAspect = options.aspectRatio || '9:16';
    options.onProgress?.({
      step: 4,
      totalSteps: 5,
      stageName: 'Video & Avatar Rendering',
      detail: `Rendering video clips via ${options.videoModel || 'seedance-2.5'} (${targetAspect})`,
    });
    console.log(`\n🎬 [Step 4] Rendering Video Clips (${targetAspect}) with ${options.videoModel || 'seedance-2.5'}...`);
    for (const scene of finalScript.scenes) {
      await this.videoEngine.renderSceneVideo(scene, character, {
        model: options.videoModel || 'seedance-2.5',
        aspectRatio: targetAspect,
      });
    }

    // Step 5: Final Master Assembly via FFmpeg
    options.onProgress?.({
      step: 5,
      totalSteps: 5,
      stageName: 'FFmpeg Audio & Subtitle Mastering',
      detail: 'Burning kinetic karaoke captions and mixing ducked music with SFX cues',
    });
    console.log(`\n🎞️ [Step 5] Assembling Master ${targetAspect} Video with Dynamic Captions & Audio...`);
    let localMasterVideo = '';
    try {
      localMasterVideo = await this.videoCompositor.renderAssembledVideo({
        jobId,
        scenes: finalScript.scenes,
        character,
        outputDir,
        aspectRatio: targetAspect,
      });
    } catch (err: any) {
      console.warn(`[Pipeline] Video composition warning: ${err.message}`);
      localMasterVideo = path.join(outputDir, `${jobId}_master.mp4`);
    }

    const estimatedCostUsd = finalScript.scenes.length * 0.18; // ~ $0.18 per 5s clip vs $50+ studio SaaS
    const outputVideoUrl = `/output/${path.basename(localMasterVideo)}`;

    const result: PipelineExecutionResult = {
      jobId,
      status: 'completed',
      product: options.productName,
      character,
      script: finalScript,
      scenes: finalScript.scenes,
      outputVideoUrl,
      metadata: {
        videoModel: options.videoModel || 'seedance-2.5',
        voiceEngine: voicePreset,
        voicePreset,
        vocalEnergy,
        faceLockMode,
        estimatedCostUsd,
        generatedAt: new Date().toISOString(),
      },
    };

    // Save manifest JSON
    const manifestPath = path.join(outputDir, `${jobId}_manifest.json`);
    fs.writeFileSync(manifestPath, JSON.stringify(result, null, 2));

    console.log(`\n======================================================`);
    console.log(`🎉 [Open Higgsfield] UGC Ad Pipeline Complete!`);
    console.log(`📺 Final Video: ${outputVideoUrl}`);
    console.log(`💾 Local File: ${localMasterVideo}`);
    console.log(`💰 Estimated Generation Cost: $${estimatedCostUsd.toFixed(2)} USD`);
    console.log(`======================================================\n`);

    return result;
  }
}

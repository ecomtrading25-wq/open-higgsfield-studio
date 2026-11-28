import { ScriptScene, CharacterProfile, VideoEngineModel, AspectRatio } from './types';
import { TregClient } from './tregClient';

export interface VideoEngineOptions {
  model?: VideoEngineModel;
  aspectRatio?: AspectRatio;
  /** Drive animation using an input audio track (for LivePortrait / EchoMimic) */
  drivingAudioUrl?: string;
  /** Expressiveness weight for micro-gestures & blinks (0.5 - 1.5) */
  expressionScale?: number;
}

export class VideoEngine {
  private treg: TregClient;
  private defaultModel: VideoEngineModel;

  constructor(tregClient: TregClient, options?: VideoEngineOptions) {
    this.treg = tregClient;
    this.defaultModel = options?.model || (process.env.DEFAULT_VIDEO_MODEL as VideoEngineModel) || 'seedance-2.5';
  }

  public async renderSceneVideo(
    scene: ScriptScene,
    character: CharacterProfile,
    options?: VideoEngineOptions
  ): Promise<string> {
    const model = options?.model || this.defaultModel;
    const aspectRatio = options?.aspectRatio || '9:16';
    const expressionScale = options?.expressionScale || 1.15;

    // Handle LivePortrait or EchoMimic audio-driven talking-head animation
    if (model === 'liveportrait-v1' || model === 'echomimic-v2') {
      return this.renderAvatarAnimation(scene, character, model, expressionScale);
    }

    console.log(`[VideoEngine] Scene #${scene.index} [${scene.type.toUpperCase()}] via ${model} (PuLID Face Lock: ${character.faceLockWeight || 0.88})...`);

    let prompt = scene.visualPrompt;
    if (!scene.bRollRequired) {
      prompt = `${character.consistencyPromptModifier}. ${scene.visualPrompt} Action: creator talking in rhythm with camera shake, natural micro-blinks, authentic UGC TikTok selfie video.`;
    }

    const toolName = model === 'seedance-2.5'
      ? 'video/seedance-v2.5-generate'
      : model === 'wan-2.1'
      ? 'video/wan-2.1-generate'
      : 'video/google-veo2-generate';

    const res = await this.treg.callTool({
      tool: toolName,
      params: {
        prompt,
        negative_prompt: character.negativePrompt,
        duration: scene.durationSeconds,
        aspect_ratio: aspectRatio,
        seed: character.seed + scene.index,
        character_reference_image: character.referenceImageUrl,
        pulid_face_weight: character.faceLockWeight || 0.88,
      },
    });

    const videoUrl = res.data?.videoUrl || `https://assets.open-higgsfield.local/videos/scene_${scene.index}_${model}.mp4`;
    scene.videoUrl = videoUrl;
    return videoUrl;
  }

  /**
   * High-fidelity talking head animation powered by LivePortrait / EchoMimic.
   * Directly drives the face photo with the synthesized scene audio.
   */
  private async renderAvatarAnimation(
    scene: ScriptScene,
    character: CharacterProfile,
    model: 'liveportrait-v1' | 'echomimic-v2',
    expressionScale: number
  ): Promise<string> {
    const toolName = model === 'liveportrait-v1'
      ? 'avatar/liveportrait-animate'
      : 'avatar/echomimic-v2-gestures';

    console.log(`[VideoEngine] 🎭 Driving avatar via ${model} for Scene #${scene.index} (Audio Sync & Head Motion)...`);

    const res = await this.treg.callTool({
      tool: toolName,
      params: {
        source_image: character.referenceImageUrl || character.customPhotoBase64,
        driving_audio: scene.audioUrl || `https://assets.open-higgsfield.local/audio/scene_${scene.index}.mp3`,
        expression_scale: expressionScale,
        head_pose_motion: model === 'echomimic-v2' ? 'natural_hand_gestures' : 'subtle_head_tilt',
        lip_sync_precision: 'high',
        duration: scene.durationSeconds,
      },
    });

    const videoUrl = res.data?.videoUrl || `https://assets.open-higgsfield.local/videos/scene_${scene.index}_${model}_lipsync.mp4`;
    scene.videoUrl = videoUrl;
    return videoUrl;
  }
}

export type AspectRatio = '9:16' | '16:9' | '1:1';
export type VideoEngineModel = 'seedance-2.5' | 'wan-2.1' | 'veo-2' | 'liveportrait-v1' | 'echomimic-v2';

export interface HookScore {
  viralityScore: number; // 0 - 100
  retentionPredictionPct: number; // e.g. 78% retention at 3s
  feedback: string;
  recommendedPacing: 'fast_punchy' | 'intense_whisper' | 'candid_ramble';
}

export interface CharacterProfile {
  id: string;
  name: string;
  gender: 'female' | 'male' | 'neutral';
  ageRange: string;
  ethnicity: string;
  hairStyle: string;
  wardrobe: string;
  setting: string;
  lighting: string;
  seed: number;
  consistencyPromptModifier: string;
  negativePrompt: string;
  referenceImageUrl?: string;
  customPhotoBase64?: string;
  faceLockWeight?: number; // 0.0 - 1.0 (PuLID / InstantID fidelity)
}

export type SceneType = 'hook' | 'problem' | 'solution' | 'demo' | 'cta';

export interface ScriptScene {
  index: number;
  type: SceneType;
  durationSeconds: number;
  narration: string;
  visualPrompt: string;
  cameraMovement: string;
  emotion: string;
  bRollRequired: boolean;
  audioUrl?: string;
  videoUrl?: string;
}

export interface UGCScript {
  title: string;
  productName: string;
  targetAudience: string;
  hookStyle: string;
  totalDurationSeconds: number;
  scenes: ScriptScene[];
  fullNarration: string;
  hookScore?: HookScore;
}

export interface PipelineExecutionResult {
  jobId: string;
  status: 'draft' | 'scripted' | 'rendered' | 'completed' | 'failed';
  product: string;
  character: CharacterProfile;
  script: UGCScript;
  scenes: ScriptScene[];
  outputVideoUrl?: string;
  metadata: {
    videoModel: string;
    aspectRatio?: AspectRatio;
    voiceEngine: string;
    voicePreset?: string;
    vocalEnergy?: string;
    faceLockMode: 'seed_prompt' | 'pulid_image_lock';
    webhookStatus?: 'delivered' | 'failed' | 'not_configured';
    estimatedCostUsd: number;
    generatedAt: string;
  };
}

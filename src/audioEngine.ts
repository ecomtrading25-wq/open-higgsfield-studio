import { ScriptScene } from './types';
import { TregClient } from './tregClient';

export type VocalEnergy = 'hyper_enthusiastic' | 'candid_conversational' | 'secretive_whisper' | 'urgent_breaking';

export interface VoiceoverOptions {
  voicePreset?: string;
  vocalEnergy?: VocalEnergy;
  /** Base64 or URL of a 5-10s voice sample for F5-TTS zero-shot cloning */
  referenceAudioClip?: string;
  useF5Cloning?: boolean;
}

export class AudioEngine {
  private treg: TregClient;

  constructor(tregClient: TregClient) {
    this.treg = tregClient;
  }

  public async generateVoiceover(
    scene: ScriptScene,
    voicePreset: string = 'fish-audio-us-female-energy',
    vocalEnergy: VocalEnergy = 'candid_conversational',
    options?: VoiceoverOptions
  ): Promise<string> {
    const isF5Clone = options?.useF5Cloning && !!options?.referenceAudioClip;

    console.log(
      `[AudioEngine] Voiceover Scene ${scene.index} (${scene.type}) [${isF5Clone ? 'F5-TTS Zero-Shot Clone' : 'Energy: ' + vocalEnergy}]: "${scene.narration.slice(0, 36)}..."`
    );

    if (isF5Clone) {
      const response = await this.treg.callTool({
        tool: 'audio/f5-tts-zero-shot-clone',
        params: {
          text: scene.narration,
          reference_audio: options.referenceAudioClip,
          emotion: scene.emotion,
          speed: 1.05,
          flow_matching_steps: 32,
        },
      });

      const audioUrl = response.data?.audioUrl || `https://assets.open-higgsfield.local/audio/scene_${scene.index}_f5_clone.mp3`;
      scene.audioUrl = audioUrl;
      return audioUrl;
    }

    let speed = 1.05;
    let pitchShift = 0;

    switch (vocalEnergy) {
      case 'hyper_enthusiastic':
        speed = 1.12;
        pitchShift = 1.5;
        break;
      case 'secretive_whisper':
        speed = 0.98;
        pitchShift = -1.0;
        break;
      case 'urgent_breaking':
        speed = 1.15;
        pitchShift = 0.5;
        break;
      case 'candid_conversational':
      default:
        speed = 1.05;
        pitchShift = 0;
        break;
    }

    const response = await this.treg.callTool({
      tool: 'audio/fish-audio-tts',
      params: {
        text: scene.narration,
        voice_id: voicePreset,
        speed,
        pitch: pitchShift,
        emotion: scene.emotion,
      },
    });

    const audioUrl = response.data?.audioUrl || `https://assets.open-higgsfield.local/audio/scene_${scene.index}.mp3`;
    scene.audioUrl = audioUrl;
    return audioUrl;
  }
}

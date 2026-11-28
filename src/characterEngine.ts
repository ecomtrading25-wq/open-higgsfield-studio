import { CharacterProfile } from './types';
import { TregClient } from './tregClient';
import * as fs from 'fs';
import * as path from 'path';

export class CharacterEngine {
  private treg: TregClient;

  constructor(tregClient: TregClient) {
    this.treg = tregClient;
  }

  public createCharacter(overrides?: Partial<CharacterProfile>): CharacterProfile {
    const seed = overrides?.seed || Math.floor(Math.random() * 899999) + 100000;
    const name = overrides?.name || (overrides?.gender === 'male' ? 'Alex Morgan' : 'Maya Lin');
    const gender = overrides?.gender || 'female';
    const ageRange = overrides?.ageRange || 'mid 20s';
    const ethnicity = overrides?.ethnicity || 'mixed ethnicity, natural warm skin tone';
    const hairStyle = overrides?.hairStyle || 'brunette wavy shoulder-length hair parted slightly off-center';
    const wardrobe = overrides?.wardrobe || 'casual modern oversized heather-grey hoodie, minimalist gold ear huggies';
    const setting = overrides?.setting || 'sunlit modern aesthetic apartment bedroom, soft bokeh Monstera plant and neutral tones';
    const lighting = overrides?.lighting || 'soft morning window key-light with gentle rim-lighting, flattering natural beauty diffusion';
    const faceLockWeight = overrides?.faceLockWeight ?? 0.88;

    let referenceImageUrl = overrides?.referenceImageUrl;

    // If custom photo is provided as base64, persist to avatars folder
    if (overrides?.customPhotoBase64) {
      const avatarDir = path.resolve('./output/avatars');
      if (!fs.existsSync(avatarDir)) {
        fs.mkdirSync(avatarDir, { recursive: true });
      }
      const avatarFileName = `custom_${seed}.png`;
      const avatarFilePath = path.join(avatarDir, avatarFileName);
      const cleanBase64 = overrides.customPhotoBase64.replace(/^data:image\/\w+;base64,/, '');
      fs.writeFileSync(avatarFilePath, Buffer.from(cleanBase64, 'base64'));
      referenceImageUrl = `/output/avatars/${avatarFileName}`;
      console.log(`[CharacterEngine] Saved custom reference face image to: ${avatarFilePath}`);
    }

    const consistencyPromptModifier = [
      `UGC creator style portrait of ${name}`,
      `${gender}, ${ageRange}, ${ethnicity}`,
      `${hairStyle}`,
      `wearing ${wardrobe}`,
      `in ${setting}`,
      `${lighting}`,
      `shot on iPhone 16 Pro front camera, 4k ultra-realistic, natural skin texture, visible pores, no plastic smoothing, authentic TikTok creator vibe`,
    ].join(', ');

    const negativePrompt = [
      'uncanny valley',
      'plastic fake skin',
      'airbrushed over-smoothed render',
      'studio fashion photoshoot backdrop',
      'cgi 3d anime cartoon illustration',
      'extra limbs',
      'deformed fingers',
      'blurry low-res compression artifacts',
    ].join(', ');

    return {
      id: `char_${seed}`,
      name,
      gender,
      ageRange,
      ethnicity,
      hairStyle,
      wardrobe,
      setting,
      lighting,
      seed,
      consistencyPromptModifier,
      negativePrompt,
      referenceImageUrl: referenceImageUrl || `https://assets.open-higgsfield.local/avatars/char_${seed}.png`,
      faceLockWeight,
    };
  }

  public async generateReferenceSheet(profile: CharacterProfile): Promise<string> {
    if (profile.referenceImageUrl && !profile.referenceImageUrl.includes('open-higgsfield.local')) {
      console.log(`[CharacterEngine] Using user-provided reference face for PuLID conditioning: ${profile.referenceImageUrl}`);
      return profile.referenceImageUrl;
    }

    console.log(`[CharacterEngine] Generating face-lock reference sheet for "${profile.name}" (Seed: ${profile.seed})`);
    
    const res = await this.treg.callTool({
      tool: 'media/flux-pulid-generate',
      params: {
        prompt: profile.consistencyPromptModifier,
        negative_prompt: profile.negativePrompt,
        seed: profile.seed,
        aspect_ratio: '9:16',
        steps: 28,
        guidance: 3.5,
        face_lock_fidelity: profile.faceLockWeight || 0.88,
      },
    });

    return res.data?.imageUrl || profile.referenceImageUrl || '';
  }
}

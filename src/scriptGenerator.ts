import { CharacterProfile, ScriptScene, UGCScript, HookScore } from './types';

export class ScriptGenerator {
  public generateUGCScript(productName: string, targetAudience: string, hookStyle: string = 'relatable_rant'): UGCScript {
    const scenes: ScriptScene[] = this.buildScenesForHook(productName, hookStyle);
    const fullNarration = scenes.map(s => s.narration).join(' ');
    const totalDurationSeconds = scenes.reduce((acc, s) => acc + s.durationSeconds, 0);

    // ViMax-style Critic Evaluation
    const hookScore = this.evaluateHookViMax(scenes[0], hookStyle);

    return {
      title: `${productName} Viral UGC Ad`,
      productName,
      targetAudience,
      hookStyle,
      totalDurationSeconds,
      scenes,
      fullNarration,
      hookScore,
    };
  }

  private buildScenesForHook(productName: string, hookStyle: string): ScriptScene[] {
    if (hookStyle === 'pov_storytelling') {
      return [
        {
          index: 1,
          type: 'hook',
          durationSeconds: 3,
          narration: `POV: You just discovered the exact tool top tech founders have been quietly gatekeeping.`,
          visualPrompt: `POV shot walking briskly down a sunny street, glancing down at glowing smartphone, authentic vlog motion`,
          cameraMovement: 'natural walking handheld wobble',
          emotion: 'conspiratorial and excited',
          bRollRequired: false,
        },
        {
          index: 2,
          type: 'problem',
          durationSeconds: 4,
          narration: `I used to juggle five different disconnected apps just to stay afloat every single week.`,
          visualPrompt: `Creator sitting at desk with messy workspace, rubbing temples in exhaustion`,
          cameraMovement: 'subtle push-in',
          emotion: 'tired and overwhelmed',
          bRollRequired: false,
        },
        {
          index: 3,
          type: 'solution',
          durationSeconds: 5,
          narration: `Then I switched to ${productName}. Everything connected instantly with zero setup time.`,
          visualPrompt: `Smiling creator tapping smartphone screen, crisp aesthetic UI reflecting on face`,
          cameraMovement: 'pan to smartphone screen',
          emotion: 'relief and pure delight',
          bRollRequired: true,
        },
        {
          index: 4,
          type: 'demo',
          durationSeconds: 6,
          narration: `Just hit one toggle and your entire pipeline runs autonomously while you sleep.`,
          visualPrompt: `Top-down POV showing sleek dashboard running fast tasks automatically`,
          cameraMovement: 'smooth POV zoom',
          emotion: 'satisfaction and awe',
          bRollRequired: true,
        },
        {
          index: 5,
          type: 'cta',
          durationSeconds: 4,
          narration: `Drop a comment or check the link below to get early community access!`,
          visualPrompt: `Creator smiling warmly, giving an enthusiastic thumbs up to camera`,
          cameraMovement: 'gentle pull-back',
          emotion: 'friendly invitation',
          bRollRequired: false,
        },
      ];
    }

    if (hookStyle === 'unboxing_reveal') {
      return [
        {
          index: 1,
          type: 'hook',
          durationSeconds: 3,
          narration: `My package finally arrived! If this actually works like the internet says, my mind is blown.`,
          visualPrompt: `Close-up selfie camera, creator cutting open a sleek matte black packaging with excited expression`,
          cameraMovement: 'fast whip-pan to unboxing knife',
          emotion: 'hyper excitement and anticipation',
          bRollRequired: false,
        },
        {
          index: 2,
          type: 'problem',
          durationSeconds: 4,
          narration: `Every other product I ordered broke in a week or felt completely cheap.`,
          visualPrompt: `Creator gesturing at a pile of cheap failed products with disappointed shrug`,
          cameraMovement: 'handheld sweep',
          emotion: 'skeptical disappointment',
          bRollRequired: false,
        },
        {
          index: 3,
          type: 'solution',
          durationSeconds: 5,
          narration: `Holding ${productName} in my hands right now—the build quality is utterly premium.`,
          visualPrompt: `Product beauty shot in hands, studio-level natural lighting highlighting textures`,
          cameraMovement: 'macro rotating pan around product',
          emotion: 'stunned awe',
          bRollRequired: true,
        },
        {
          index: 4,
          type: 'demo',
          durationSeconds: 6,
          narration: `Look at the instant tactile response. It worked on the very first try without even checking the manual.`,
          visualPrompt: `POV hands demonstrating live product action in action, tactile satisfaction`,
          cameraMovement: 'crisp top-down focus',
          emotion: 'pure joy',
          bRollRequired: true,
        },
        {
          index: 5,
          type: 'cta',
          durationSeconds: 4,
          narration: `Their current batch is almost sold out. Link in bio if you want to grab one today!`,
          visualPrompt: `Creator holding product close to camera with huge smile and nod`,
          cameraMovement: 'slight camera punch-in',
          emotion: 'urgent recommendation',
          bRollRequired: false,
        },
      ];
    }

    // Default: Relatable Rant / Secret Hack
    return [
      {
        index: 1,
        type: 'hook',
        durationSeconds: 3,
        narration: `Stop scrolling if you're sick and tired of wasting hours trying to keep up with ${productName.toLowerCase() || 'your workflow'}.`,
        visualPrompt: `Close-up selfie camera angle, creator gasping with authentic shock, holding phone, looking directly into camera with wide expressive eyes`,
        cameraMovement: 'subtle natural handheld wobble, quick zoom punch-in',
        emotion: 'shocked and relatable urgency',
        bRollRequired: false,
      },
      {
        index: 2,
        type: 'problem',
        durationSeconds: 4,
        narration: `I literally spent months testing everything on the market, and 99% of them are completely bloated, overpriced, and impossible to use.`,
        visualPrompt: `Medium selfie shot, creator shaking head in relatable frustration, gesturing with hand, eye-level bedroom lighting`,
        cameraMovement: 'steady handheld motion',
        emotion: 'mild frustration and honesty',
        bRollRequired: false,
      },
      {
        index: 3,
        type: 'solution',
        durationSeconds: 5,
        narration: `Until my friend sent me ${productName}. I genuinely thought it was clickbait, but it replaced my entire clunky stack in under 2 minutes.`,
        visualPrompt: `Creator smiling, bringing product/app interface into view on smartphone screen, warm excited expression`,
        cameraMovement: 'smooth pan towards the smartphone screen',
        emotion: 'pleasant surprise and excitement',
        bRollRequired: true,
      },
      {
        index: 4,
        type: 'demo',
        durationSeconds: 6,
        narration: `Watch this—you just tap this one button, and everything automatically syncs without having to configure a million different settings.`,
        visualPrompt: `Split-screen or over-the-shoulder POV shot showing slick fluid interaction with ${productName}, glowing responsive UI`,
        cameraMovement: 'crisp top-down POV focus',
        emotion: 'satisfaction and ease',
        bRollRequired: true,
      },
      {
        index: 5,
        type: 'cta',
        durationSeconds: 4,
        narration: `They just opened up their community access. Link is pinned in my bio—grab it before it fills up!`,
        visualPrompt: `Creator pointing down towards screen bottom, friendly warm smile, giving a quick thumbs-up`,
        cameraMovement: 'handheld gentle pull-back',
        emotion: 'warm, genuine recommendation',
        bRollRequired: false,
      },
    ];
  }

  /**
   * ViMax-inspired Critic Module:
   * Evaluates the hook's first 3 seconds for stop-rate probability on TikTok/Reels.
   */
  public evaluateHookViMax(hookScene: ScriptScene, hookStyle: string): HookScore {
    const text = hookScene.narration.toLowerCase();
    let virality = 82;
    let retention = 79;
    let feedback = 'Strong pattern interrupt with immediate urgency.';
    let recommendedPacing: 'fast_punchy' | 'intense_whisper' | 'candid_ramble' = 'fast_punchy';

    if (text.includes('stop scrolling') || text.includes('sick and tired')) {
      virality = 94;
      retention = 88;
      feedback = 'High-converting negative hook with direct audience qualification.';
      recommendedPacing = 'fast_punchy';
    } else if (text.includes('pov') || text.includes('gatekeeping')) {
      virality = 91;
      retention = 84;
      feedback = 'Storytelling curiosity loop triggers strong completion rate.';
      recommendedPacing = 'intense_whisper';
    } else if (text.includes('package') || text.includes('unboxing')) {
      virality = 87;
      retention = 82;
      feedback = 'Tactile visual curiosity keeps viewers through Scene 3.';
      recommendedPacing = 'candid_ramble';
    }

    return {
      viralityScore: virality,
      retentionPredictionPct: retention,
      feedback,
      recommendedPacing,
    };
  }

  public injectCharacterPrompts(script: UGCScript, character: CharacterProfile): UGCScript {
    const updatedScenes = script.scenes.map(scene => {
      const combinedVisual = `${character.consistencyPromptModifier}. SCENE ACTION: ${scene.visualPrompt}. CAMERA: ${scene.cameraMovement}. EMOTION: ${scene.emotion}. SEED: ${character.seed}.`;
      return {
        ...scene,
        visualPrompt: combinedVisual,
      };
    });

    return {
      ...script,
      scenes: updatedScenes,
    };
  }
}

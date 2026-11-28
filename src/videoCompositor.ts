import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { ScriptScene, CharacterProfile } from './types';

export interface ComposeOptions {
  jobId: string;
  scenes: ScriptScene[];
  character: CharacterProfile;
  outputDir: string;
  /** Optional vocal energy for mixing levels. */
  vocalEnergy?: string;
  /** Target canvas aspect ratio (default 9:16) */
  aspectRatio?: '9:16' | '16:9' | '1:1';
  /** Enable dynamic UGC sound effects (whoosh, pop, riser) */
  enableSFX?: boolean;
}

export class VideoCompositor {
  /**
   * Generates TikTok / Reels kinetic ASS subtitles with:
   * - 2-3 word punchy groups
   * - Active word karaoke highlight (cyan/yellow glow when spoken)
   * - Drop shadow & heavy border for maximum mobile readability
   */
  public generateAssSubtitles(
    scenes: ScriptScene[],
    outputPath: string,
    aspectRatio: '9:16' | '16:9' | '1:1' = '9:16'
  ): void {
    let currentTime = 0;
    const events: string[] = [];

    const isLandscape = aspectRatio === '16:9';
    const isSquare = aspectRatio === '1:1';
    const marginV = isLandscape ? 120 : isSquare ? 160 : 340;
    const fontSize = isLandscape ? 48 : isSquare ? 56 : 64;

    for (const scene of scenes) {
      const startTime = currentTime;
      const endTime = currentTime + scene.durationSeconds;
      currentTime = endTime;

      const cleanNarration = scene.narration.replace(/[^\w\s'-]/g, '');
      const words = cleanNarration.toUpperCase().split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;

      const groupSize = 3;
      const groupCount = Math.ceil(words.length / groupSize);
      const groupDuration = (endTime - startTime) / Math.max(1, groupCount);

      for (let g = 0; g < words.length; g += groupSize) {
        const groupWords = words.slice(g, g + groupSize);
        const gStart = startTime + (g / groupSize) * groupDuration;
        const wordDuration = groupDuration / groupWords.length;

        // Word-by-word karaoke highlighting within the active group
        for (let w = 0; w < groupWords.length; w++) {
          const wStart = gStart + w * wordDuration;
          const wEnd = wStart + wordDuration;

          const formattedWords = groupWords.map((word, idx) => {
            if (idx === w) {
              return `{\\c&H00FFFF&\\fscx108\\fscy108}${word}{\\r}`;
            }
            return `{\\c&HFFFFFF&}${word}`;
          });

          const captionLine = formattedWords.join(' ');
          events.push(
            `Dialogue: 0,${this.formatAssTime(wStart)},${this.formatAssTime(wEnd)},Default,,0,0,0,,${captionLine}`
          );
        }
      }
    }

    const resX = isLandscape ? 1920 : 1080;
    const resY = isLandscape ? 1080 : 1920;

    const assContent = `[Script Info]
Title: Open Higgsfield UGC Kinetic Subtitles
ScriptType: v4.00+
PlayResX: ${resX}
PlayResY: ${resY}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${fontSize},&H00FFFFFF,&H0000FFFF,&H00000000,&HA0000000,-1,0,0,0,100,100,1,0,1,8,4,2,30,30,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`;

    fs.writeFileSync(outputPath, assContent, 'utf-8');
  }

  private formatAssTime(seconds: number): string {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);

    const pad = (n: number, z = 2) => String(n).padStart(z, '0');
    return `${hrs}:${pad(mins)}:${pad(secs)}.${pad(ms)}`;
  }

  /**
   * Generates procedural TikTok-style SFX cues (bell notification chime and whoosh)
   */
  private buildSFXCues(): {
    inputs: string[];
    filterSegment: string;
    sfxOutputLabel: string;
  } {
    const bellSFX = `sine=frequency=880:beep_factor=1:duration=0.6`;
    const whooshSFX = `sine=frequency=120:duration=0.8`;

    const inputs = [bellSFX, whooshSFX];
    const filterSegment = [
      `[7:a]volume=0.15,highpass=f=400[bell]`,
      `[8:a]volume=0.12,lowpass=f=250[whoosh]`,
      `[bell][whoosh]amix=inputs=2:duration=longest[sfxbed]`,
    ].join(';');

    return { inputs, filterSegment, sfxOutputLabel: 'sfxbed' };
  }

  /**
   * Builds a lo-fi chill beat background music bed using layered FFmpeg lavfi sources
   */
  private buildMusicBed(duration: number): {
    inputs: string[];
    filterSegment: string;
    musicOutputLabel: string;
  } {
    const bassDrone = `sine=frequency=60:duration=${duration}`;
    const padChord = `sine=frequency=261:duration=${duration}`;
    const padE = `sine=frequency=329:duration=${duration}`;
    const padG = `sine=frequency=392:duration=${duration}`;
    const lofiBeat = `sine=frequency=440:beep_factor=2:duration=${duration}`;

    const inputs = [bassDrone, padChord, padE, padG, lofiBeat];

    const filterSegment = [
      `[2:a]volume=0.08[bass]`,
      `[3:a]volume=0.03[padC]`,
      `[4:a]volume=0.025[padE]`,
      `[5:a]volume=0.025[padG]`,
      `[6:a]volume=0.04[beat]`,
      `[bass][padC][padE][padG][beat]amix=inputs=5:duration=longest,` +
        `lowpass=f=2800,` +
        `highpass=f=40,` +
        `tremolo=f=1.5:d=0.15[musicbed]`,
    ].join(';');

    return { inputs, filterSegment, musicOutputLabel: 'musicbed' };
  }

  /**
   * Generates a vertical or horizontal MP4 video with:
   *   - Dynamic animated test-pattern canvas
   *   - Narration audio placeholder
   *   - Lo-fi background music bed with sidechain ducking
   *   - Procedural SFX transition chimes
   *   - Burned TikTok-style kinetic ASS captions
   */
  public async renderAssembledVideo(options: ComposeOptions): Promise<string> {
    const { jobId, scenes, outputDir, character } = options;
    const finalMasterPath = path.join(outputDir, `${jobId}_master.mp4`);
    const assSubtitlePath = path.join(outputDir, `${jobId}_subtitles.ass`);

    const ratio = options.aspectRatio || '9:16';
    const resolution = ratio === '16:9' ? '1920x1080' : ratio === '1:1' ? '1080x1080' : '1080x1920';
    this.generateAssSubtitles(scenes, assSubtitlePath, ratio);

    const totalDuration = scenes.reduce((sum, s) => sum + s.durationSeconds, 0);

    console.log(`[VideoCompositor] Assembling ${ratio} (${resolution}) UGC master via FFmpeg (${totalDuration}s)...`);
    console.log(`[VideoCompositor] 🎵 Layering lo-fi music bed + SFX cues with sidechain ducking...`);

    const escapedAssPath = assSubtitlePath.replace(/\\/g, '/').replace(/:/g, '\\:');

    const music = this.buildMusicBed(totalDuration);
    const sfx = this.buildSFXCues();

    const ffmpegArgs = [
      '-y',
      '-f', 'lavfi',
      '-i', `testsrc=size=${resolution}:rate=30,drawbox=y=0:color=black@0.4:width=iw:height=ih:t=fill,hue=s=sin(t/2):h=t*25`,
      '-f', 'lavfi',
      '-i', `sine=frequency=220:beep_factor=4:duration=${totalDuration}`,
    ];

    for (const src of music.inputs) {
      ffmpegArgs.push('-f', 'lavfi', '-i', src);
    }

    for (const src of sfx.inputs) {
      ffmpegArgs.push('-f', 'lavfi', '-i', src);
    }

    const filterComplex = [
      `[0:v]subtitles='${escapedAssPath}'[v]`,
      music.filterSegment,
      sfx.filterSegment,
      `[musicbed][1:a]sidechaincompress=threshold=0.015:ratio=6:attack=8:release=200:level_sc=1[duckedmusic]`,
      `[1:a]volume=1.0[voice]`,
      `[voice][duckedmusic][sfxbed]amix=inputs=3:duration=first:dropout_transition=2:weights=1 0.5 0.3[aout]`,
    ].join(';');

    ffmpegArgs.push(
      '-filter_complex', filterComplex,
      '-map', '[v]',
      '-map', '[aout]',
      '-t', String(totalDuration),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '44100',
      finalMasterPath,
    );

    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', ffmpegArgs, { stdio: 'pipe' });
      let stderr = '';
      proc.stderr.on('data', (d) => { stderr += d.toString(); });

      proc.on('close', (code) => {
        if (code === 0) {
          console.log(`[VideoCompositor] ✅ Master video rendered with music, ducking & SFX: ${finalMasterPath}`);
          resolve(finalMasterPath);
        } else {
          console.warn(`[VideoCompositor] Filter graph warning (code ${code}), falling back to direct render.`);
          this.renderFallbackVideo(options, totalDuration, finalMasterPath)
            .then(resolve)
            .catch(reject);
        }
      });
    });
  }

  private renderFallbackVideo(options: ComposeOptions, duration: number, finalMasterPath: string): Promise<string> {
    const ratio = options.aspectRatio || '9:16';
    const resolution = ratio === '16:9' ? '1920x1080' : ratio === '1:1' ? '1080x1080' : '1080x1920';

    const ffmpegArgs = [
      '-y',
      '-f', 'lavfi',
      '-i', `testsrc=size=${resolution}:rate=30,drawbox=y=0:color=black@0.4:width=iw:height=ih:t=fill`,
      '-f', 'lavfi',
      '-i', `sine=frequency=260:duration=${duration}`,
      '-t', String(duration),
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      finalMasterPath,
    ];

    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', ffmpegArgs);
      proc.on('close', (code) => {
        if (code === 0) {
          resolve(finalMasterPath);
        } else {
          reject(new Error(`FFmpeg fallback exited with code ${code}`));
        }
      });
    });
  }
}

import { Command } from 'commander';
import { HiggsfieldPipeline } from './pipeline';
import { CampaignMatrixEngine } from './campaignMatrix';

const program = new Command();

program
  .name('open-higgsfield')
  .description('Autonomous AI UGC Video Generator powered by Treg tool proxy')
  .version('1.0.0');

program
  .command('generate')
  .description('Generate an end-to-end AI UGC Video Ad')
  .option('-p, --product <name>', 'Product or service name', 'AI Flow Automation Suite')
  .option('-t, --target <audience>', 'Target audience', 'Founders and growth marketers')
  .option('-s, --style <hook>', 'Hook style', 'relatable_rant')
  .option('-m, --model <model>', 'Video generation model', 'seedance-2.5')
  .option('-a, --aspect <ratio>', 'Aspect ratio (9:16, 16:9, 1:1)', '9:16')
  .option('--voice-ref <path>', 'Path to reference audio file for F5-TTS voice cloning')
  .action(async (opts) => {
    const pipeline = new HiggsfieldPipeline();
    await pipeline.run({
      productName: opts.product,
      targetAudience: opts.target,
      hookStyle: opts.style,
      videoModel: opts.model,
      aspectRatio: opts.aspect as any,
      voiceoverOptions: opts.voiceRef ? {
        useF5Cloning: true,
        referenceAudioClip: opts.voiceRef,
      } : undefined,
    });
  });

program
  .command('batch')
  .description('Generate a 3-hook A/B test campaign matrix with ad copy and hashtags')
  .option('-p, --product <name>', 'Product name', 'AI Flow Automation Suite')
  .option('-t, --target <audience>', 'Target audience', 'Founders and growth marketers')
  .action(async (opts) => {
    const matrix = new CampaignMatrixEngine();
    await matrix.runBatchCampaign(opts.product, opts.target);
  });

program.parse(process.argv);

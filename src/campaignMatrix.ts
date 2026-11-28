import { PipelineExecutionResult } from './types';
import { HiggsfieldPipeline, PipelineOptions } from './pipeline';

export interface CampaignVariation {
  variantId: string;
  hookStyle: string;
  hookName: string;
  adCopy: string;
  hashtags: string[];
  vocalEnergy: 'hyper_enthusiastic' | 'candid_conversational' | 'secretive_whisper' | 'urgent_breaking';
  result?: PipelineExecutionResult;
}

export interface CampaignMatrixResult {
  campaignId: string;
  productName: string;
  totalVariants: number;
  variations: CampaignVariation[];
  summaryCsv: string;
}

export class CampaignMatrixEngine {
  private pipeline: HiggsfieldPipeline;

  constructor(pipeline?: HiggsfieldPipeline) {
    this.pipeline = pipeline || new HiggsfieldPipeline();
  }

  public generateVariationsBlueprint(productName: string, targetAudience: string): CampaignVariation[] {
    return [
      {
        variantId: 'var_A_secret_hack',
        hookStyle: 'secret_hack',
        hookName: 'The Hidden Loophole / Secret Tech',
        adCopy: `I honestly can't believe nobody is talking about ${productName} yet... Literally saved me 15+ hours this week 🤯`,
        hashtags: ['#TikTokMadeMeBuyIt', '#lifehack', '#productivityhack', '#musthaveapps', '#founderlife'],
        vocalEnergy: 'secretive_whisper',
      },
      {
        variantId: 'var_B_relatable_rant',
        hookStyle: 'relatable_rant',
        hookName: 'The Honest Bedroom Rant',
        adCopy: `Stop scrolling if you are tired of wasting hours on clunky tools. ${productName} is the only thing that actually worked for me 👇`,
        hashtags: ['#relatable', '#smallbiz', '#techtok', '#growthhacks', '#aesthetictech'],
        vocalEnergy: 'candid_conversational',
      },
      {
        variantId: 'var_C_urgent_reaction',
        hookStyle: 'reaction',
        hookName: 'High-Energy Shock & Reveal',
        adCopy: `WAIT... I thought this was hype until I tested ${productName} myself. Link is pinned before access closes! ⚡`,
        hashtags: ['#viral', '#trendingtools', '#aitools', '#worksmart', '#gamechanger'],
        vocalEnergy: 'hyper_enthusiastic',
      },
    ];
  }

  public async runBatchCampaign(
    productName: string,
    targetAudience: string,
    baseOptions?: Partial<PipelineOptions>
  ): Promise<CampaignMatrixResult> {
    const campaignId = `campaign_${Date.now()}`;
    const variations = this.generateVariationsBlueprint(productName, targetAudience);

    console.log(`\n======================================================`);
    console.log(`🎯 [CampaignMatrix] Starting Batch Ad Generation: ${campaignId}`);
    console.log(`📦 Product: ${productName} (${variations.length} Hook Variations)`);
    console.log(`======================================================\n`);

    for (let i = 0; i < variations.length; i++) {
      const v = variations[i];
      console.log(`\n▶️ Generating Variant ${i + 1}/${variations.length} [${v.hookName}]...`);

      const result = await this.pipeline.run({
        productName,
        targetAudience,
        hookStyle: v.hookStyle,
        videoModel: baseOptions?.videoModel || 'seedance-2.5',
        vocalEnergy: v.vocalEnergy,
        characterOverrides: baseOptions?.characterOverrides,
      });

      v.result = result;
    }

    // Generate CSV for media buyers / TikTok Ads Manager upload
    let csv = 'Variant,Hook Style,Video File,Ad Copy,Hashtags,Estimated Cost\n';
    variations.forEach((v) => {
      const video = v.result?.outputVideoUrl || '';
      const cost = v.result?.metadata?.estimatedCostUsd || 0.90;
      csv += `"${v.hookName}","${v.hookStyle}","${video}","${v.adCopy.replace(/"/g, '""')}","${v.hashtags.join(' ')}","$${cost.toFixed(2)}"\n`;
    });

    console.log(`\n======================================================`);
    console.log(`🎉 [CampaignMatrix] Batch Campaign Complete! (${variations.length} Variations Ready)`);
    console.log(`======================================================\n`);

    return {
      campaignId,
      productName,
      totalVariants: variations.length,
      variations,
      summaryCsv: csv,
    };
  }
}

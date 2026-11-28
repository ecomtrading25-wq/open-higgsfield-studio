import * as dotenv from 'dotenv';
dotenv.config();

export interface TregCallPayload {
  tool: string;
  action?: string;
  params: Record<string, any>;
}

export interface TregResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  costMicrocents?: number;
}

export class TregClient {
  private apiKey: string;
  private baseUrl: string;

  constructor(apiKey?: string, baseUrl?: string) {
    this.apiKey = apiKey || process.env.TREG_API_KEY || '';
    this.baseUrl = (baseUrl || process.env.TREG_BASE_URL || 'https://treg.to/api/v1').replace(/\/$/, '');
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey !== 'your_treg_api_token_here');
  }

  public async callTool<T = any>(payload: TregCallPayload): Promise<TregResponse<T>> {
    if (!this.isConfigured()) {
      console.log(`[TregClient] Running in local simulation mode (TREG_API_KEY not configured). Tool: ${payload.tool}`);
      return this.simulateToolCall<T>(payload);
    }

    try {
      const response = await fetch(`${this.baseUrl}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Treg-Token': this.apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Treg API Error (${response.status}): ${errorText}`);
      }

      const result = await response.json() as TregResponse<T>;
      return result;
    } catch (err: any) {
      console.warn(`[TregClient] Request failed: ${err.message}. Falling back to simulation mode.`);
      return this.simulateToolCall<T>(payload);
    }
  }

  private simulateToolCall<T>(payload: TregCallPayload): TregResponse<T> {
    const { tool, params } = payload;
    let mockData: any = {};

    if (tool.includes('video') || tool.includes('seedance') || tool.includes('wan')) {
      mockData = {
        videoUrl: `https://assets.open-higgsfield.local/videos/sim_${Date.now()}_9x16.mp4`,
        duration: params.duration || 5,
        model: params.model || 'seedance-2.5',
        status: 'ready',
      };
    } else if (tool.includes('voice') || tool.includes('tts') || tool.includes('fish-audio')) {
      mockData = {
        audioUrl: `https://assets.open-higgsfield.local/audio/voice_${Date.now()}.mp3`,
        durationSeconds: 4.2,
        engine: 'fish-audio-v1',
      };
    } else if (tool.includes('image') || tool.includes('flux')) {
      mockData = {
        imageUrl: `https://assets.open-higgsfield.local/images/character_${params.seed || 42}.png`,
        seed: params.seed || 42,
      };
    } else {
      mockData = { status: 'mock_executed', payload };
    }

    return {
      success: true,
      data: mockData as T,
      costMicrocents: 1250, // ~$0.0125 simulated cost
    };
  }
}


import { Injectable } from '@angular/core';
import { GoogleGenAI, Type } from '@google/genai';

export interface CoachingCard {
  strengths: string[];
  opportunities: string[];
}

export interface AnalysisResult {
  transcript: string;
  sentimentData: number[];
  coachingCard: CoachingCard;
}

@Injectable()
export class GeminiService {
  private readonly ai: GoogleGenAI;

  constructor() {
    // IMPORTANT: This relies on the `API_KEY` environment variable being set.
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      throw new Error("API_KEY environment variable not set.");
    }
    this.ai = new GoogleGenAI({ apiKey });
  }

  private async fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        // Remove the data URI prefix: "data:audio/mpeg;base64,"
        resolve(result.split(',')[1]);
      };
      reader.onerror = (error) => reject(error);
    });
  }

  async analyzeCall(audioFile: File): Promise<AnalysisResult> {
    const base64Audio = await this.fileToBase64(audioFile);
    const audioPart = {
      inlineData: {
        mimeType: audioFile.type,
        data: base64Audio,
      },
    };

    // Step 1: Transcribe and diarize the audio
    const transcriptPrompt = "Please transcribe the following audio of a sales call. Diarize the conversation, identifying and labeling the speakers as 'Speaker A' and 'Speaker B'. Ensure the transcript is accurate and clearly formatted.";
    const transcriptResponse = await this.ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [audioPart, { text: transcriptPrompt }] },
    });
    const transcript = transcriptResponse.text;

    if (!transcript) {
        throw new Error('Failed to generate transcript.');
    }

    // Step 2: Analyze transcript for sentiment and coaching points in parallel
    const [sentimentData, coachingCard] = await Promise.all([
      this.getSentimentData(transcript),
      this.getCoachingCard(transcript),
    ]);
    
    return { transcript, sentimentData, coachingCard };
  }

  private async getSentimentData(transcript: string): Promise<number[]> {
    const prompt = "Analyze the sentiment of this sales call transcript over time. Divide the transcript into 10 equal parts. For each part, provide an engagement score from -1 (very negative) to 1 (very positive). Output the result as a JSON array of 10 numbers, and nothing else.";
    
    const response = await this.ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: transcript + "\n\n" + prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER }
        }
      }
    });
    
    try {
        const jsonText = response.text.trim();
        return JSON.parse(jsonText);
    } catch(e) {
        console.error("Failed to parse sentiment data:", response.text);
        throw new Error("Could not get valid sentiment data from AI.");
    }
  }

  private async getCoachingCard(transcript: string): Promise<CoachingCard> {
    const prompt = "You are an expert sales coach analyzing a sales call transcript. The salesperson is 'Speaker A'. Please provide a concise coaching card. Identify exactly 3 strengths (what the salesperson did well) and 3 opportunities (areas for improvement or missed chances). Your response must be a JSON object.";
    
    const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: transcript + "\n\n" + prompt,
        config: {
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    strengths: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                    },
                    opportunities: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                    }
                },
                required: ['strengths', 'opportunities']
            }
        }
    });

    try {
        const jsonText = response.text.trim();
        return JSON.parse(jsonText);
    } catch(e) {
        console.error("Failed to parse coaching card data:", response.text);
        throw new Error("Could not get valid coaching data from AI.");
    }
  }
}

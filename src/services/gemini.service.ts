import { Injectable, signal } from '@angular/core';
import { GoogleGenAI, Type } from '@google/genai';
import { environment } from '../environments/environment';
import { EvaluationResponse, GroundingSource, TriviaQuestion } from '../models/trivia.model';

// A simple utility to handle potential JSON parsing errors
function safeJsonParse<T>(jsonString: string, defaultValue: T): T {
  try {
    // Gemini sometimes returns JSON wrapped in markdown-style code blocks
    const cleanedJsonString = jsonString.replace(/^```json\s*|```$/g, '').trim();
    return JSON.parse(cleanedJsonString) as T;
  } catch (e) {
    console.error("JSON parsing error:", e);
    console.error("Original string:", jsonString);
    return defaultValue;
  }
}

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private genAI: GoogleGenAI;
  public sources = signal<GroundingSource[]>([]);

  constructor() {
    if (!process.env.API_KEY) {
      throw new Error('API_KEY environment variable not set');
    }
    this.genAI = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async generateTriviaQuestion(personality: string, previousQuestions: string[]): Promise<TriviaQuestion | null> {
    this.sources.set([]);
    const model = 'gemini-2.5-flash';
    const prompt = `You are a trivia host with a ${personality} personality. Generate a single, challenging trivia question about a recent event or popular topic. Do not repeat any of these previous questions: ${JSON.stringify(previousQuestions)}. Return ONLY a JSON object with "question" and "answer" keys.`;
    
    try {
      // FIX: Removed responseMimeType and responseSchema from config when using the googleSearch tool, as it is not supported.
      const response = await this.genAI.models.generateContent({
        model,
        contents: prompt,
        config: {
          tools: [{googleSearch: {}}],
        },
      });

      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      if (groundingMetadata?.groundingChunks) {
        this.sources.set(groundingMetadata.groundingChunks as GroundingSource[]);
      }

      const questionData = safeJsonParse(response.text, { question: '', answer: '' });
      if (questionData.question && questionData.answer) {
        return questionData;
      }
      return null;
    } catch (error) {
      console.error('Error generating trivia question:', error);
      return null;
    }
  }

  async evaluateAnswer(personality: string, question: TriviaQuestion, userAnswer: string): Promise<EvaluationResponse | null> {
    const model = 'gemini-2.5-flash';
    const prompt = `You are a trivia host with a ${personality} personality. The question was: "${question.question}". The correct answer is "${question.answer}". The user's answer was: "${userAnswer}". Is the user's answer correct? Be lenient with minor mispronunciations or phrasing. Respond ONLY with a JSON object with two keys: "isCorrect" (boolean) and "commentary" (a short, in-character comment on their answer).`;

    try {
      const response = await this.genAI.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCorrect: { type: Type.BOOLEAN },
              commentary: { type: Type.STRING }
            }
          }
        }
      });
      
      const evaluationData = safeJsonParse(response.text, { isCorrect: false, commentary: 'I seem to be at a loss for words.' });
      return evaluationData;

    } catch (error) {
      console.error('Error evaluating answer:', error);
      return null;
    }
  }

  async getGreeting(personality: string): Promise<string> {
    const model = 'gemini-2.5-flash';
    const prompt = `You are a trivia host with a ${personality} personality. Give a short, welcoming greeting to start the trivia game. Just the greeting text, no extra conversational text.`;
    try {
      const response = await this.genAI.models.generateContent({ model, contents: prompt });
      return response.text.trim();
    } catch (error) {
      console.error('Error getting greeting:', error);
      return "Let's get this show on the road.";
    }
  }

  async getFinalMessage(personality: string, score: number, total: number): Promise<string> {
    const model = 'gemini-2.5-flash';
    const prompt = `You are a trivia host with a ${personality} personality. The game is over. The player's final score is ${score} out of ${total}. Give a short, in-character closing message based on their score.`;
    try {
      const response = await this.genAI.models.generateContent({ model, contents: prompt });
      return response.text.trim();
    } catch (error) {
      console.error('Error getting final message:', error);
      return `Thanks for playing! You got ${score} right.`;
    }
  }
}

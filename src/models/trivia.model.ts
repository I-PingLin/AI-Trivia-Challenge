export interface TriviaQuestion {
  question: string;
  answer: string;
}

export interface EvaluationResponse {
  isCorrect: boolean;
  commentary: string;
}

export type GameState = 'setup' | 'loading' | 'question' | 'listening' | 'evaluating' | 'feedback' | 'game_over';

export interface GroundingSource {
  web: {
    uri: string;
    title: string;
  };
}

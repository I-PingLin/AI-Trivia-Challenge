import { ChangeDetectionStrategy, Component, inject, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';

import { GeminiService } from './services/gemini.service';
import { SpeechService } from './services/speech.service';
import { GameState, EvaluationResponse, TriviaQuestion, GroundingSource } from './models/trivia.model';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule],
})
export class AppComponent {
  geminiService = inject(GeminiService);
  speechService = inject(SpeechService);

  MAX_ROUNDS = 5;

  gameState: WritableSignal<GameState> = signal('setup');
  hostPersonality: WritableSignal<string> = signal('Witty Comedian');
  score = signal(0);
  round = signal(0);
  currentQuestion: WritableSignal<TriviaQuestion | null> = signal(null);
  hostMessage = signal('Select a host personality to begin!');
  userTranscript = signal('');
  previousQuestions: string[] = [];

  personalities = [
    'Witty Comedian',
    'Enthusiastic Professor',
    'Snarky Teenager',
    'Mysterious Oracle',
    'Over-the-top Game Show Host',
  ];

  sources = this.geminiService.sources;
  isListening = this.speechService.isListening;

  async startGame() {
    this.gameState.set('loading');
    this.score.set(0);
    this.round.set(0);
    this.previousQuestions = [];
    this.currentQuestion.set(null);
    this.userTranscript.set('');
    
    const greeting = await this.geminiService.getGreeting(this.hostPersonality());
    this.hostMessage.set(greeting);
    this.speechService.speak(greeting, () => {
      this.askQuestion();
    });
  }

  async askQuestion() {
    this.userTranscript.set('');
    this.gameState.set('loading');
    this.hostMessage.set('Thinking of a good one...');
    
    const question = await this.geminiService.generateTriviaQuestion(this.hostPersonality(), this.previousQuestions);

    if (question) {
      this.currentQuestion.set(question);
      this.previousQuestions.push(question.question);
      this.hostMessage.set(question.question);
      this.gameState.set('question');
      this.speechService.speak(question.question);
      this.round.update(r => r + 1);
    } else {
      this.hostMessage.set("I'm having trouble coming up with a question. Let's try again.");
      this.gameState.set('game_over');
      this.speechService.speak(this.hostMessage());
    }
  }

  async listenForAnswer() {
    this.gameState.set('listening');
    this.hostMessage.set('Listening for your answer...');
    try {
      const transcript = await this.speechService.listen();
      this.userTranscript.set(transcript);
      if (transcript) {
        this.evaluateAnswer(transcript);
      } else {
        this.gameState.set('question');
        this.hostMessage.set("I didn't quite catch that. Could you repeat it?");
        this.speechService.speak(this.hostMessage());
      }
    } catch (error) {
      console.error(error);
      this.gameState.set('question');
      this.hostMessage.set("Hmm, my ears aren't working right now. Let's try that again.");
      this.speechService.speak(this.hostMessage());
    }
  }

  async evaluateAnswer(answer: string) {
    const q = this.currentQuestion();
    if (!q) return;

    this.gameState.set('evaluating');
    this.hostMessage.set('Let me see...');

    const evaluation = await this.geminiService.evaluateAnswer(this.hostPersonality(), q, answer);

    if (evaluation) {
      this.showFeedback(evaluation);
    } else {
      this.hostMessage.set("I'm stumped. Let's just move on.");
      this.speechService.speak(this.hostMessage(), () => this.nextStep());
    }
  }

  showFeedback(evaluation: EvaluationResponse) {
    this.gameState.set('feedback');
    if (evaluation.isCorrect) {
      this.score.update(s => s + 1);
    }
    this.hostMessage.set(evaluation.commentary);
    this.speechService.speak(evaluation.commentary, () => {
      this.nextStep();
    });
  }

  nextStep() {
    if (this.round() >= this.MAX_ROUNDS) {
      this.endGame();
    } else {
      this.askQuestion();
    }
  }

  async endGame() {
    this.gameState.set('game_over');
    const finalMessage = await this.geminiService.getFinalMessage(this.hostPersonality(), this.score(), this.MAX_ROUNDS);
    this.hostMessage.set(finalMessage);
    this.speechService.speak(finalMessage);
  }

  resetGame() {
    this.gameState.set('setup');
    this.hostMessage.set('Select a host personality to begin!');
    this.currentQuestion.set(null);
    this.userTranscript.set('');
    this.sources.set([]);
  }
}

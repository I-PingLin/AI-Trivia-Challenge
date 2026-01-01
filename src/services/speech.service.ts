import { Injectable, signal, WritableSignal } from '@angular/core';

// This is to inform TypeScript about the webkit-specific SpeechRecognition API
declare var webkitSpeechRecognition: any;

@Injectable({
  providedIn: 'root',
})
export class SpeechService {
  private recognition: any;
  isListening: WritableSignal<boolean> = signal(false);

  constructor() {
    // Check for browser support
    // FIX: Cast window to `any` to access the non-standard SpeechRecognition property.
    const SpeechRecognition = (window as any).SpeechRecognition || webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = false;
      this.recognition.lang = 'en-US';
      this.recognition.interimResults = false;
      this.recognition.maxAlternatives = 1;
    } else {
      console.warn('Speech Recognition not supported in this browser.');
    }
  }

  listen(): Promise<string> {
    if (!this.recognition) {
      return Promise.reject('Speech recognition not supported.');
    }
    
    return new Promise((resolve, reject) => {
      this.recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        this.isListening.set(false);
        resolve(transcript);
      };

      this.recognition.onerror = (event: any) => {
        this.isListening.set(false);
        reject(`Speech recognition error: ${event.error}`);
      };

      this.recognition.onend = () => {
        this.isListening.set(false);
      };

      this.recognition.start();
      this.isListening.set(true);
    });
  }

  stopListening() {
    if (this.recognition) {
        this.recognition.stop();
        this.isListening.set(false);
    }
  }

  speak(text: string, onEndCallback: () => void = () => {}): void {
    if (!window.speechSynthesis) {
        console.warn('Speech Synthesis not supported in this browser.');
        // Fallback to calling the callback immediately if not supported
        onEndCallback();
        return;
    }
    
    // Cancel any ongoing speech to prevent overlap
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    utterance.onend = () => {
        onEndCallback();
    };
    
    utterance.onerror = (event) => {
        console.error('Speech synthesis error:', event);
        // Ensure callback is called even on error to not block game flow
        onEndCallback();
    };
    
    window.speechSynthesis.speak(utterance);
  }
}

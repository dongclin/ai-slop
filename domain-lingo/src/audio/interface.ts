export interface SpeechService {
  isSupported(): boolean;
  speak(text: string, rate?: number): void;
  stop(): void;
}

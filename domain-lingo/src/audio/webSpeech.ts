import type { SpeechService } from './interface';

export class WebSpeechService implements SpeechService {
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.speechSynthesis !== 'undefined' &&
      typeof window.SpeechSynthesisUtterance !== 'undefined'
    );
  }

  speak(text: string, rate = 1.0): void {
    if (!this.isSupported()) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(trimmed);
      const isJapanese = /[\u3040-\u309F\u30A0-\u30FF]/.test(trimmed);
      utterance.lang = isJapanese ? 'ja-JP' : 'en-US';
      utterance.rate = Math.min(Math.max(rate, 0.5), 1.5);
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const preferred = isJapanese
        ? voices.find((v) => v.lang === 'ja-JP' && /kyoko|o-ren|google|natural/i.test(v.name)) ??
          voices.find((v) => v.lang.startsWith('ja-JP')) ??
          voices.find((v) => v.lang.startsWith('ja'))
        : voices.find((v) => v.lang === 'en-US' && /natural|samantha|google/i.test(v.name)) ??
          voices.find((v) => v.lang.startsWith('en-US')) ??
          voices.find((v) => v.lang.startsWith('en'));
      if (preferred) {
        utterance.voice = preferred;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      // Softly ignore browser TTS failures on restricted mobile contexts.
    }
  }

  stop(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors.
    }
  }
}

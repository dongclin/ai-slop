import { afterEach, describe, expect, it } from 'vitest';
import { WebSpeechService } from './webSpeech';

describe('WebSpeechService', () => {
  const originalSpeech = window.speechSynthesis;

  afterEach(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: originalSpeech,
      configurable: true,
    });
  });

  it('degrades gracefully without throwing when speechSynthesis is unavailable', () => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: undefined,
      configurable: true,
    });

    const service = new WebSpeechService();
    expect(service.isSupported()).toBe(false);
    expect(() => service.speak('pour concrete on', 1.0)).not.toThrow();
    expect(() => service.stop()).not.toThrow();
  });
});

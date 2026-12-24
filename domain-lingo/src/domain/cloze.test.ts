import { describe, expect, it } from 'vitest';
import {
  buildClozeHint,
  formatClozeDisplay,
  splitHighlightedSentence,
} from './cloze';
import { SANDBOX_SEED_CARDS } from '../storage/sandboxRepo';

describe('buildClozeHint', () => {
  it('reveals first letters and blanks for multi-word phrases', () => {
    expect(buildClozeHint('pour concrete on')).toBe('p___ c_______ o_');
  });

  it('preserves hyphens in hyphenated phrases like cop-out', () => {
    expect(buildClozeHint('cop-out')).toBe('c__-o__');
  });

  it('preserves non-letter symbols such as TLA+ and slash separators', () => {
    expect(buildClozeHint('TLA+')).toBe('T__+');
    expect(buildClozeHint('throw / cop-out')).toBe('t____ / c__-o__');
  });

  it('returns empty string for blank input', () => {
    expect(buildClozeHint('   ')).toBe('');
  });
});

describe('splitHighlightedSentence', () => {
  it('splits sentence into normal and highlighted segments case-insensitively', () => {
    const parts = splitHighlightedSentence(
      "We don't want to pour concrete on something.",
      'pour concrete on'
    );
    expect(parts).toEqual([
      { text: "We don't want to ", highlighted: false },
      { text: 'pour concrete on', highlighted: true },
      { text: ' something.', highlighted: false },
    ]);
  });

  it('handles slash-separated multi-blank answer phrases', () => {
    const parts = splitHighlightedSentence(
      "I try not to just throw more tokens at the problem because that's the cop-out answer.",
      'throw / cop-out'
    );
    expect(parts.filter((p) => p.highlighted).map((p) => p.text)).toEqual([
      'throw',
      'cop-out',
    ]);
  });

  it('safely escapes regex metacharacters like TLA+ without throwing', () => {
    const parts = splitHighlightedSentence(
      'We verify invariants with TLA+ before shipping.',
      'TLA+'
    );
    expect(parts.some((p) => p.highlighted && p.text === 'TLA+')).toBe(true);
  });
});

describe('formatClozeDisplay', () => {
  it('returns clozeEn verbatim when it already contains blanks', () => {
    expect(
      formatClozeDisplay(
        'The more ____ ____ would be refactoring.',
        'The more principled fix would be refactoring.',
        'principled fix'
      )
    ).toBe('The more ____ ____ would be refactoring.');
  });

  it('auto-blanks answerPhrase from fullSentenceEn if clozeEn is missing blanks', () => {
    expect(
      formatClozeDisplay(
        '',
        'Nuance tends to lead to slop.',
        'slop'
      )
    ).toBe('Nuance tends to lead to ____.');
  });
});

describe('SANDBOX_SEED_CARDS integrity', () => {
  it('contains active English starter cards with unique IDs and compact+detail fields', () => {
    expect(SANDBOX_SEED_CARDS.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(SANDBOX_SEED_CARDS.map((c) => c.id));
    expect(ids.size).toBe(SANDBOX_SEED_CARDS.length);
    for (const card of SANDBOX_SEED_CARDS) {
      expect(card.status).toBe('active');
      expect(card.language).toBe('en');
      expect(card.scenarioZh.trim().length).toBeGreaterThan(0);
      expect(card.clozeEn.includes('____')).toBe(true);
      expect(card.answerPhrase.trim().length).toBeGreaterThan(0);
      expect(card.fullSentenceEn.trim().length).toBeGreaterThan(0);
      expect(card.plainEn.trim().length).toBeGreaterThan(0);
      expect(card.nuanceZh.trim().length).toBeGreaterThan(0);
    }
  });
});

import { describe, expect, it } from 'vitest';
import type { Card } from '../domain/types';
import { TEST_CARDS as SEED_CARDS } from '../test/fixtures';
import { generateQuizQuestion } from './generator';

function makeCard(id: string, phrase: string, overrides: Partial<Card> = {}): Card {
  return {
    ...SEED_CARDS[0],
    id,
    answerPhrase: phrase,
    ...overrides,
  };
}

describe('generateQuizQuestion', () => {
  it('generates 4 unique options including the target answerPhrase and prioritizes same topic & cardType distractors', () => {
    const target = makeCard('t1', 'pour concrete on', {
      topic: 'AI Engineering',
      cardType: 'metaphor',
    });
    const pool = [
      target,
      makeCard('d1', 'escape hatch', { topic: 'AI Engineering', cardType: 'metaphor' }),
      makeCard('d2', 'weirdness tax', { topic: 'AI Engineering', cardType: 'metaphor' }),
      makeCard('d3', 'pipe dream', { topic: 'AI Engineering', cardType: 'metaphor' }),
      makeCard('other', 'double down', { topic: 'Product', cardType: 'frame' }),
    ];

    const q = generateQuizQuestion(target, pool, () => 0.5);
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options.map((o) => o.phrase)).size).toBe(4);
    expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
    expect(q.options.find((o) => o.isCorrect)?.phrase).toBe('pour concrete on');
    // Should pick all 3 same-topic metaphors before falling back to 'other'
    expect(q.options.some((o) => o.phrase === 'double down')).toBe(false);
  });

  it('deduplicates identical answerPhrases and handles small pools gracefully', () => {
    const target = makeCard('t1', 'drift');
    const pool = [
      target,
      makeCard('dup', 'DRIFT'),
      makeCard('d1', 'footguns'),
    ];

    const q = generateQuizQuestion(target, pool, () => 0.2);
    expect(q.options).toHaveLength(2);
    expect(q.options.map((o) => o.phrase.toLowerCase()).sort()).toEqual([
      'drift',
      'footguns',
    ]);
  });

  it('excludes archived cards from distractors', () => {
    const target = makeCard('t1', 'insidious');
    const pool = [
      target,
      makeCard('arch', 'archived phrase', { status: 'archived' }),
      makeCard('d1', 'warranted'),
    ];

    const q = generateQuizQuestion(target, pool, () => 0.3);
    expect(q.options.some((o) => o.phrase === 'archived phrase')).toBe(false);
  });
});

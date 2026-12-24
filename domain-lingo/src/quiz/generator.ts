import { extractPrimaryPhrase } from '../domain/cloze';
import type { Card, QuizOption, QuizQuestion } from '../domain/types';

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateQuizQuestion(
  target: Card,
  pool: Card[],
  rng: () => number = Math.random
): QuizQuestion {
  const targetPhrase = extractPrimaryPhrase(target.answerPhrase);
  const seenPhrases = new Set<string>([targetPhrase.toLowerCase()]);

  const candidates = pool.filter(
    (c) =>
      c.status === 'active' &&
      c.id !== target.id &&
      extractPrimaryPhrase(c.answerPhrase).length > 0
  );

  // Tiered distractor ranking: same topic & cardType -> same topic -> other active cards
  const tier1 = shuffle(
    candidates.filter(
      (c) => c.topic === target.topic && c.cardType === target.cardType
    ),
    rng
  );
  const tier2 = shuffle(
    candidates.filter(
      (c) => c.topic === target.topic && c.cardType !== target.cardType
    ),
    rng
  );
  const tier3 = shuffle(
    candidates.filter((c) => c.topic !== target.topic),
    rng
  );

  const distractors: QuizOption[] = [];
  for (const candidate of [...tier1, ...tier2, ...tier3]) {
    if (distractors.length >= 3) break;
    const phrase = extractPrimaryPhrase(candidate.answerPhrase);
    const normalized = phrase.toLowerCase();
    if (seenPhrases.has(normalized)) continue;
    seenPhrases.add(normalized);
    distractors.push({
      id: candidate.id,
      phrase,
      isCorrect: false,
    });
  }

  const options = shuffle<QuizOption>(
    [
      {
        id: target.id,
        phrase: targetPhrase,
        isCorrect: true,
      },
      ...distractors,
    ],
    rng
  );

  return { card: target, options };
}

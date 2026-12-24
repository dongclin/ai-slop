import { describe, expect, it } from 'vitest';
import { JsonPasteIngestor } from './jsonPaste';

describe('JsonPasteIngestor', () => {
  const ingestor = new JsonPasteIngestor();

  it('parses markdown-fenced JSON arrays and deduplicates IDs with warning', async () => {
    const raw = [
      '```json',
      JSON.stringify([
        {
          id: 'prod-01',
          topic: 'Product',
          sourceTitle: 'Lenny Podcast',
          scenarioZh: '討論先聚焦核心用戶',
          clozeEn: 'We need to ____ ____ on power users first.',
          answerPhrase: 'double down',
          fullSentenceEn: 'We need to double down on power users first.',
        },
        {
          id: 'prod-01',
          topic: 'Product',
          sourceTitle: 'Lenny Podcast',
          scenarioZh: '更新後的版本',
          clozeEn: 'We should ____ ____ on retention.',
          answerPhrase: 'double down',
          fullSentenceEn: 'We should double down on retention.',
        },
      ]),
      '```',
    ].join('\n');

    const result = await ingestor.ingest(raw);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0].scenarioZh).toBe('更新後的版本');
    expect(result.cards[0].origin).toBe('json_import');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('rejects malformed JSON and missing required fields with clear Traditional Chinese errors', async () => {
    await expect(ingestor.ingest('{ not json')).rejects.toThrow(/JSON/);
    await expect(
      ingestor.ingest(JSON.stringify([{ id: 'bad-1', topic: 'AI' }]))
    ).rejects.toThrow(/缺少必要欄位/);
  });

  it('strips unsafe non-http(s) sourceUrl schemes during JSON import', async () => {
    const raw = JSON.stringify({
      cards: [
        {
          id: 'sec-01',
          topic: 'Security',
          sourceTitle: 'Audit',
          sourceUrl: 'data:text/html,<script>alert(1)</script>',
          scenarioZh: '防止惡意連結注入',
          clozeEn: 'Always ____ external URLs.',
          answerPhrase: 'sanitize',
          fullSentenceEn: 'Always sanitize external URLs.',
        },
      ],
    });

    const result = await ingestor.ingest(raw);
    expect(result.cards[0].sourceUrl).toBe('');
  });
});

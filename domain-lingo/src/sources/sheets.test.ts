import { describe, expect, it } from 'vitest';
import { parseSheetRowsToCards } from './sheets';

describe('parseSheetRowsToCards', () => {
  it('parses reordered headers, trims whitespace, skips blank and invalid rows, and preserves archived status', () => {
    const rows: string[][] = [
      [
        'answer_phrase',
        'id',
        'scenario_zh',
        'full_sentence_en',
        'topic',
        'status',
        'source_title',
        'cloze_en',
      ],
      ['', '', '', '', '', '', '', ''],
      [
        '  pour concrete on  ',
        ' card-01 ',
        ' 提醒團隊不要過早定死 ',
        "We don't want to pour concrete on this.",
        'AI Engineering',
        'active',
        'Syntax #1064',
        "We don't want to ____ ____ on this.",
      ],
      [
        'old phrase',
        'card-02',
        '已封存',
        'Old sentence.',
        'AI Engineering',
        'archived',
        'Syntax #1064',
        '____ sentence.',
      ],
      [
        'missing required',
        '',
        '缺 ID',
        'Missing id row.',
        'AI Engineering',
        'active',
        'Syntax #1064',
        '____',
      ],
    ];

    const cards = parseSheetRowsToCards(rows);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      id: 'card-01',
      topic: 'AI Engineering',
      answerPhrase: 'pour concrete on',
      scenarioZh: '提醒團隊不要過早定死',
      plainEn: '',
      nuanceZh: '',
      timestamp: '',
      origin: 'sheets',
      status: 'active',
    });
    expect(cards[1].status).toBe('archived');
  });

  it('rejects javascript: or unsafe source_url values when parsing sheet rows', () => {
    const rows: string[][] = [
      [
        'id',
        'topic',
        'source_title',
        'source_url',
        'scenario_zh',
        'cloze_en',
        'answer_phrase',
        'full_sentence_en',
        'status',
      ],
      [
        'xss-01',
        'Security',
        'Test',
        'javascript:alert(1)',
        '測試安全連結',
        'Safe ____ only.',
        'links',
        'Safe links only.',
        'active',
      ],
    ];

    const cards = parseSheetRowsToCards(rows);
    expect(cards).toHaveLength(1);
    expect(cards[0].sourceUrl).toBe('');
  });

  it('skips rows with invalid Firestore card IDs and deduplicates repeated IDs (last wins)', () => {
    const rows: string[][] = [
      [
        'id',
        'topic',
        'source_title',
        'scenario_zh',
        'cloze_en',
        'answer_phrase',
        'full_sentence_en',
      ],
      [
        'bad id/with space',
        'AI',
        'Sheet',
        '非法 ID 應跳過',
        'Bad ____.',
        'id',
        'Bad id.',
      ],
      [
        'dup-01',
        'AI',
        'Sheet',
        '舊版內容',
        'Old ____.',
        'old',
        'Old old.',
      ],
      [
        'dup-01',
        'AI',
        'Sheet',
        '新版內容',
        'New ____.',
        'new',
        'New new.',
      ],
    ];

    const cards = parseSheetRowsToCards(rows);
    expect(cards).toHaveLength(1);
    expect(cards[0].id).toBe('dup-01');
    expect(cards[0].scenarioZh).toBe('新版內容');
  });
});

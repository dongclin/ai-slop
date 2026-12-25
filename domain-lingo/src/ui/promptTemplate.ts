export const PRESET_TOPICS = [
  'AI Engineering',
  'Product Strategy',
  'Daily Conversation',
] as const;

export const DEFAULT_PROMPT_TOPIC = PRESET_TOPICS[0];

export type PromptCardCount = 'auto' | number;

export type AiLauncherId = 'gemini' | 'chatgpt' | 'aistudio';

export interface AiLauncherConfig {
  id: AiLauncherId;
  label: string;
  baseUrl: string;
  queryParam?: string;
}

export const AI_LAUNCHERS: readonly AiLauncherConfig[] = [
  { id: 'gemini', label: 'Gemini', baseUrl: 'https://gemini.google.com/app' },
  { id: 'chatgpt', label: 'ChatGPT', baseUrl: 'https://chatgpt.com/', queryParam: 'q' },
  {
    id: 'aistudio',
    label: 'AI Studio',
    baseUrl: 'https://aistudio.google.com/prompts/new_chat',
    queryParam: 'prompt',
  },
] as const;

// Stay safely below typical 8 KB URL/proxy header limits while fitting default CJK prompts (~6.8 KB encoded).
const MAX_PREFILL_URL_LENGTH = 7800;

export function buildAiLauncherUrl(
  launcher: AiLauncherConfig,
  promptText: string
): { url: string; prefilled: boolean } {
  if (!launcher.queryParam) {
    return { url: launcher.baseUrl, prefilled: false };
  }
  const candidate = `${launcher.baseUrl}?${launcher.queryParam}=${encodeURIComponent(promptText)}`;
  if (candidate.length > MAX_PREFILL_URL_LENGTH) {
    return { url: launcher.baseUrl, prefilled: false };
  }
  return { url: candidate, prefilled: true };
}

export function buildExternalAiPrompt(
  youtubeUrl = '',
  cardCount: PromptCardCount = 'auto',
  topic = ''
): string {
  const cleanUrl = youtubeUrl.trim() || 'https://youtu.be/YOUR_VIDEO_ID';
  const resolvedTopic = topic.trim() || DEFAULT_PROMPT_TOPIC;
  const countLine =
    cardCount === 'auto'
      ? '請從我接下來提供的個人學習逐字稿、筆記或影片中，由你依內容密度與精華程度自動決定最適合的張數（建議 8–25 張，寧缺勿濫），萃取出高頻、地道、適合開口輸出的學習字卡（僅供個人語言學習使用，請勿全文重製受著作權保護之歌詞或長篇文本）。'
      : `請從我接下來提供的個人學習逐字稿、筆記或影片中，萃取出 ${cardCount} 張高頻、地道、適合開口輸出的學習字卡（僅供個人語言學習使用，請勿全文重製受著作權保護之歌詞或長篇文本）。`;
  const idRuleLine =
    cardCount === 'auto'
      ? '3. id 僅限英數字、-、_，不可重複（例如 "en-clip-01"、"en-clip-02" ... 依序編號）。'
      : `3. id 僅限英數字、-、_，不可重複（例如 "en-clip-01" ~ "en-clip-${String(cardCount).padStart(2, '0')}"）。`;

  return [
    '你是專業的領域英文（English）口說輸出教練，服務繁體中文（台灣用語）使用者。',
    countLine,
    '',
    '【輸出格式（極重要）】',
    '• 請務必把完整的 JSON 陣列包在「單一個 Markdown ```json 程式碼區塊（可點擊複製的小卡片）」中輸出，方便我在手機上一鍵點擊複製。',
    '• 程式碼區塊之外不要加上任何前言、說明或結語。',
    '',
    '【嚴格規則】',
    `1. 所有卡片的 topic 欄位必須「完全統一」填 "${resolvedTopic}"，嚴禁在同一批 JSON 中拆出多個不同的 topic 標籤！`,
    `2. language 固定填 "en"；sourceUrl 填 "${cleanUrl}"（可依每句秒數加上 ?t=秒數）；所有卡片的 sourceTitle 也請統一填同一個簡潔影片標題。`,
    idRuleLine,
    '4. fullSentenceEn 填精簡、自然的單句口說例句（清掉 uh/um 贅字並維持單句長度，不重製長段原文或整首歌詞）。',
    '5. answerPhrase 必須是單一連續片語（不可用 "/" 拼兩個片語），且逐字出現在 fullSentenceEn 中。',
    '6. clozeEn 將 fullSentenceEn 裡的 answerPhrase 替換成單一 "____"（不要依字數畫多段底線）。',
    '7. timestamp 與 endTimestamp 填該句的起訖時間（MM:SS），供 App 自動前後 ±3 秒 Shadowing 播停。',
    '8. scenarioZh 用簡短台灣繁中描述「講話語境／溝通目的」（不是逐字翻譯）。',
    '9. plainEn 填較白話的一般英文說法，方便對照升級前後的語感差異。',
    '',
    '【JSON 格式範例】',
    '```json',
    JSON.stringify(
      [
        {
          id: 'en-clip-01',
          topic: resolvedTopic,
          language: 'en',
          sourceTitle: '填入影片標題',
          sourceUrl: cleanUrl,
          timestamp: '04:12',
          endTimestamp: '04:17',
          scenarioZh: '討論 AI 寫程式雖快，但關鍵決策仍需工程師把關',
          answerPhrase: 'human in the loop',
          fullSentenceEn:
            'You still need a human in the loop to review edge cases before shipping.',
          clozeEn:
            'You still need a ____ to review edge cases before shipping.',
          plainEn: 'a person checking the AI work',
          nuanceZh: 'AI 與工程團隊高頻術語，強調在自動化流程中保留人工審查節點。',
          cardType: 'term',
        },
      ],
      null,
      2
    ),
    '```',
    '',
    '（請在下方貼上影片連結或逐字稿 👇）',
  ].join('\n');
}

import { Lightbulb, Volume2 } from 'lucide-react';
import {
  buildClozeHint,
  formatClozeDisplay,
  splitHighlightedSentence,
} from '../domain/cloze';
import type { Card, DisplayMode } from '../domain/types';
import { YouTubeClipControl } from './YouTubeClipPlayer';

function HighlightedSentence({
  sentence,
  phrase,
}: {
  sentence: string;
  phrase: string;
}) {
  const segments = splitHighlightedSentence(sentence, phrase);
  return (
    <p className="text-[17px] leading-relaxed font-medium text-zinc-900 dark:text-zinc-100">
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <mark
            key={idx}
            className="rounded bg-emerald-100/90 px-1 py-0.5 font-semibold text-emerald-950 dark:bg-emerald-500/25 dark:text-emerald-200"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </p>
  );
}

function AudioAndClipBar({
  card,
  speechRate,
  speechSupported,
  speakLabel,
  onSpeak,
  onToggleSpeechRate,
}: {
  card: Card;
  speechRate: number;
  speechSupported: boolean;
  speakLabel: string;
  onSpeak: (text: string) => void;
  onToggleSpeechRate: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {speechSupported && (
        <>
          <button
            type="button"
            onClick={() => onSpeak(card.fullSentenceEn)}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-95 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Volume2 className="h-3.5 w-3.5" />
            {speakLabel}
          </button>
          <button
            type="button"
            onClick={onToggleSpeechRate}
            className="rounded-full border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {speechRate === 0.85 ? '0.85x' : '1.0x'}
          </button>
        </>
      )}

      {card.sourceUrl && (
        <YouTubeClipControl
          sourceUrl={card.sourceUrl}
          timestamp={card.timestamp}
          endTimestamp={card.endTimestamp}
        />
      )}
    </div>
  );
}

export function SwipeCardLearnFront({
  card,
  speechRate,
  speechSupported,
  onSpeak,
  onToggleSpeechRate,
}: {
  card: Card;
  speechRate: number;
  speechSupported: boolean;
  onSpeak: (text: string) => void;
  onToggleSpeechRate: () => void;
}) {
  return (
    <div className="relative z-20 my-5 flex flex-1 flex-col justify-center gap-4">
      <div>
        <h2 className="text-lg leading-snug font-bold text-zinc-900 dark:text-zinc-100">
          {card.scenarioZh}
        </h2>
      </div>

      <div className="rounded-2xl border border-sky-200/70 bg-sky-50/40 p-4 dark:border-sky-900/70 dark:bg-sky-950/30">
        <div className="mb-2 inline-block rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-sm font-bold text-[#1E3A5F] dark:bg-sky-950/80 dark:text-sky-200">
          {card.answerPhrase}
        </div>
        <HighlightedSentence
          sentence={card.fullSentenceEn}
          phrase={card.answerPhrase}
        />
      </div>

      <AudioAndClipBar
        card={card}
        speechRate={speechRate}
        speechSupported={speechSupported}
        speakLabel="聽原句"
        onSpeak={onSpeak}
        onToggleSpeechRate={onToggleSpeechRate}
      />
    </div>
  );
}

export function SwipeCardRecallFront({
  card,
  freeRecall = false,
  clozeRevealed = true,
  hintLevel,
  onRevealCloze,
  onSetHintLevel,
}: {
  card: Card;
  freeRecall?: boolean;
  clozeRevealed?: boolean;
  hintLevel: 0 | 1 | 2;
  onRevealCloze?: () => void;
  onSetHintLevel: (level: 0 | 1 | 2) => void;
}) {
  const clozeText = formatClozeDisplay(
    card.clozeEn,
    card.fullSentenceEn,
    card.answerPhrase
  );
  const hintText = buildClozeHint(card.answerPhrase);
  const showCloze = !freeRecall || clozeRevealed;

  return (
    <div className="relative z-20 my-5 flex flex-1 flex-col justify-center gap-4">
      <div>
        {freeRecall && !clozeRevealed && (
          <p className="mb-1.5 text-[11px] font-bold tracking-wider text-emerald-700/85 dark:text-emerald-400/85">
            純情境提取
          </p>
        )}
        <h2 className="text-xl leading-snug font-bold text-zinc-900 dark:text-zinc-100">
          {card.scenarioZh}
        </h2>
      </div>

      {showCloze && (
        <div className="rounded-2xl border border-stone-200/80 bg-[#FAF9F5]/90 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <p className="text-[17px] leading-relaxed font-medium text-zinc-800 dark:text-zinc-100">
            {clozeText}
          </p>
        </div>
      )}

      {/* Progressive Hint Ladder (free recall -> cloze -> plainEn -> initials) */}
      <div className="space-y-2">
        {hintLevel >= 1 && card.plainEn && (
          <div className="rounded-xl bg-stone-100/90 px-3.5 py-2 text-xs font-medium text-stone-700 dark:bg-zinc-800 dark:text-zinc-200">
            <span className="font-semibold text-stone-500 dark:text-zinc-400">白話線索：</span>
            ≈ {card.plainEn}
          </div>
        )}

        {hintLevel >= 2 && (
          <div className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2 text-sm font-mono font-semibold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800/70">
            <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>{hintText}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!showCloze && onRevealCloze && (
            <button
              type="button"
              onClick={onRevealCloze}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              顯示挖空句
            </button>
          )}

          {hintLevel === 0 && card.plainEn && (
            <button
              type="button"
              onClick={() => onSetHintLevel(1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              白話意思提示
            </button>
          )}

          {hintLevel < 2 && (
            <button
              type="button"
              onClick={() => onSetHintLevel(2)}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              首字母提示
            </button>
          )}

          {card.sourceUrl && (
            <YouTubeClipControl
              sourceUrl={card.sourceUrl}
              timestamp={card.timestamp}
              endTimestamp={card.endTimestamp}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function SwipeCardBack({
  card,
  displayMode,
  speechRate,
  speechSupported,
  onSpeak,
  onToggleSpeechRate,
}: {
  card: Card;
  displayMode: DisplayMode;
  speechRate: number;
  speechSupported: boolean;
  onSpeak: (text: string) => void;
  onToggleSpeechRate: () => void;
}) {
  return (
    <div className="relative z-20 my-4 flex flex-1 flex-col justify-center gap-4">
      <div>
        <p className="mb-1 text-xs font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
          ✨ 領域內行講法
        </p>
        <div className="mb-3 inline-block rounded-xl bg-[#EEF3FA] px-3 py-1.5 text-lg font-bold text-[#1E3A5F] dark:bg-sky-950/80 dark:text-sky-200">
          {card.answerPhrase}
        </div>
        <HighlightedSentence
          sentence={card.fullSentenceEn}
          phrase={card.answerPhrase}
        />
      </div>

      <AudioAndClipBar
        card={card}
        speechRate={speechRate}
        speechSupported={speechSupported}
        speakLabel="朗讀"
        onSpeak={onSpeak}
        onToggleSpeechRate={onToggleSpeechRate}
      />

      {displayMode === 'detail' && (
        <div className="space-y-2.5 border-t border-stone-200/80 pt-3 dark:border-zinc-800">
          {card.plainEn && (
            <div className="rounded-xl bg-stone-50/90 px-3.5 py-2.5 dark:bg-zinc-800/70">
              <p className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                🆚 一般直譯講法
              </p>
              <p className="mt-0.5 text-sm text-stone-700 line-through decoration-stone-400/70 dark:text-zinc-300 dark:decoration-zinc-500">
                {card.plainEn}
              </p>
            </div>
          )}

          {card.nuanceZh && (
            <div className="rounded-xl bg-amber-50/75 px-3.5 py-2.5 dark:bg-amber-950/35">
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                💡 語氣與使用時機
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                {card.nuanceZh}
              </p>
            </div>
          )}

          <p className="truncate pt-0.5 text-xs text-stone-500 dark:text-zinc-400">
            📌 {card.sourceTitle}
          </p>
        </div>
      )}
    </div>
  );
}

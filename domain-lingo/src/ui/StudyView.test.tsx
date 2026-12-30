import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildClozeHint } from '../domain/cloze';
import { TEST_CARDS as SEED_CARDS } from '../test/fixtures';
import { StudyView } from './StudyView';

describe('StudyView output-first interaction & Compact/Detail toggle', () => {
  it('shows scenario & cloze on front, reveals progressive hint, flips to compact/detail back, and handles swipe + undo', () => {
    const onSwipe = vi.fn();
    const onUndo = vi.fn();
    const onToggleMode = vi.fn();
    const onSpeak = vi.fn();
    const card = SEED_CARDS[0];

    const { rerender } = render(
      <StudyView
        queue={[card]}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        speechRate={1.0}
        speechSupported={true}
        canUndo={false}
        onBack={vi.fn()}
        onToggleDisplayMode={onToggleMode}
        onToggleSpeechRate={vi.fn()}
        onSwipe={onSwipe}
        onUndo={onUndo}
        onSpeak={onSpeak}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByText(card.scenarioZh)).toBeInTheDocument();
    expect(screen.getByText(card.clozeEn)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /首字母/ }));
    expect(screen.getByText(buildClozeHint(card.answerPhrase))).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('flashcard-surface'));
    expect(screen.getAllByText(card.answerPhrase).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(card.plainEn)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '詳細' }));
    expect(onToggleMode).toHaveBeenCalledWith('detail');

    rerender(
      <StudyView
        queue={[card]}
        completedCount={0}
        totalCount={1}
        displayMode="detail"
        speechRate={1.0}
        speechSupported={true}
        canUndo={true}
        onBack={vi.fn()}
        onToggleDisplayMode={onToggleMode}
        onToggleSpeechRate={vi.fn()}
        onSwipe={onSwipe}
        onUndo={onUndo}
        onSpeak={onSpeak}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByText(card.plainEn)).toBeInTheDocument();
    expect(screen.getByText(card.nuanceZh)).toBeInTheDocument();

    // Minimalist Swipe Mode: no duplicated bottom swipe buttons
    expect(screen.queryByRole('button', { name: /想不起來/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /講得出來/ })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onSwipe).toHaveBeenCalledWith('got_it', 'recall', { usedHint: true });

    fireEvent.click(screen.getByRole('button', { name: /復原/ }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('keeps the card visible and unflipped after left drag-swiping the last remaining card', () => {
    vi.useFakeTimers();
    try {
      const card = SEED_CARDS[0];
      let nonce = 0;
      const onSwipe = vi.fn(() => {
        nonce += 1;
      });

      const { rerender } = render(
        <StudyView
          queue={[card]}
          turnNonce={nonce}
          completedCount={0}
          totalCount={1}
          displayMode="compact"
          speechRate={1.0}
          speechSupported={false}
          canUndo={false}
          onBack={vi.fn()}
          onToggleDisplayMode={vi.fn()}
          onToggleSpeechRate={vi.fn()}
          onSwipe={onSwipe}
          onUndo={vi.fn()}
          onSpeak={vi.fn()}
          onRestart={vi.fn()}
        />
      );

      const surface = screen.getByTestId('flashcard-surface');
      const makePointerEvent = (type: string, clientX: number, clientY: number) => {
        const evt = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
        });
        Object.defineProperty(evt, 'pointerId', { value: 1 });
        return evt;
      };

      fireEvent(surface, makePointerEvent('pointerdown', 200, 100));
      fireEvent(surface, makePointerEvent('pointermove', 60, 100));
      fireEvent(surface, makePointerEvent('pointerup', 60, 100));

      vi.advanceTimersByTime(200);
      expect(onSwipe).toHaveBeenCalledWith('again', 'recall');

      rerender(
        <StudyView
          queue={[card]}
          turnNonce={nonce}
          completedCount={0}
          totalCount={1}
          displayMode="compact"
          speechRate={1.0}
          speechSupported={false}
          canUndo={true}
          onBack={vi.fn()}
          onToggleDisplayMode={vi.fn()}
          onToggleSpeechRate={vi.fn()}
          onSwipe={onSwipe}
          onUndo={vi.fn()}
          onSpeak={vi.fn()}
          onRestart={vi.fn()}
        />
      );

      const nextSurface = screen.getByTestId('flashcard-surface');
      expect(nextSurface).toHaveStyle({ opacity: '1' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('displays error banner and external sign-in fallback link inside StudyView', () => {
    render(
      <StudyView
        queue={[SEED_CARDS[0]]}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        errorMessage="請在新瀏覽器分頁開啟此網址以完成 Google 登入。"
        needsExternalSignInUrl="https://example.run.app/"
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('請在新瀏覽器分頁開啟此網址');
    expect(
      screen.getByRole('link', { name: /Open in Browser to Sign In/ })
    ).toHaveAttribute('href', 'https://example.run.app/');
  });

  it('shows video timestamp short link in compact mode, removes duplicate flip button, supports star bookmark, and updates swipe glow feedback', () => {
    const card = {
      ...SEED_CARDS[0],
      sourceUrl: 'https://youtu.be/oUxt3qG3QvE?t=715',
      timestamp: '11:55',
    };
    const onToggleBookmark = vi.fn();

    render(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="swipe"
        speechRate={1.0}
        speechSupported={true}
        canUndo={true}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={onToggleBookmark}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    // No duplicate circular flip button in bottom dock
    expect(screen.queryByRole('button', { name: '翻面' })).not.toBeInTheDocument();

    // Star button saves word
    fireEvent.click(screen.getByRole('button', { name: /收藏單字/ }));
    expect(onToggleBookmark).toHaveBeenCalledWith(card.id);

    // Flip to compact back: inline Shadowing clip trigger should be visible even in compact mode
    fireEvent.click(screen.getByTestId('flashcard-surface'));
    const clipBtn = screen.getByRole('button', { name: /播片段 11:55/ });
    fireEvent.click(clipBtn);
    const player = screen.getByTestId('inline-youtube-player');
    expect(player.querySelector('iframe')).toHaveAttribute(
      'src',
      expect.stringContaining('https://www.youtube-nocookie.com/embed/oUxt3qG3QvE?start=712&end=724')
    );
    expect(screen.getByRole('button', { name: /重播這段/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '在 YouTube 開啟' })).toHaveAttribute(
      'href',
      card.sourceUrl
    );
    fireEvent.click(screen.getByRole('button', { name: '收合影片播放器' }));

    // Drag right shows green pass background indicator
    const surface = screen.getByTestId('flashcard-surface');
    const makePtr = (type: string, x: number) => {
      const evt = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 100 });
      Object.defineProperty(evt, 'pointerId', { value: 1 });
      return evt;
    };
    fireEvent(surface, makePtr('pointerdown', 100));
    fireEvent(surface, makePtr('pointermove', 170));
    expect(screen.getByTestId('swipe-glow-overlay')).toHaveAttribute('data-swipe-feedback', 'right');
    fireEvent(surface, makePtr('pointermove', 30));
    expect(screen.getByTestId('swipe-glow-overlay')).toHaveAttribute('data-swipe-feedback', 'left');
    fireEvent(surface, makePtr('pointerup', 100));
  });

  it('supports 4-choice Quiz Mode with immediate pass/error feedback and next card progression', () => {
    const onSwipe = vi.fn();
    const card = SEED_CARDS[0];

    render(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="quiz"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={onSwipe}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    const options = screen.getAllByTestId('quiz-option');
    expect(options).toHaveLength(4);

    // Click correct option
    fireEvent.click(screen.getByRole('button', { name: new RegExp(card.answerPhrase) }));
    expect(screen.getByText(/答對/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /下一題/ }));
    expect(onSwipe).toHaveBeenCalledWith('got_it', 'quiz');
  });

  it('progressively intensifies green wash on right drag (理解) and red wash on left drag (不理解)', () => {
    render(
      <StudyView
        queue={[SEED_CARDS[0]]}
        allCards={SEED_CARDS}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="swipe"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    const surface = screen.getByTestId('flashcard-surface');
    const overlay = screen.getByTestId('swipe-glow-overlay');
    const wash = screen.getByTestId('card-swipe-wash');

    const makePtr = (type: string, x: number) => {
      const evt = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: 120,
      });
      Object.defineProperty(evt, 'pointerId', { value: 1 });
      return evt;
    };

    expect(overlay).toHaveAttribute('data-swipe-feedback', 'none');
    expect(overlay).toHaveAttribute('data-swipe-intensity', '0.00');

    // Drag right: 0 -> +44px (0.50) -> +88px (1.00)
    fireEvent(surface, makePtr('pointerdown', 200));
    fireEvent(surface, makePtr('pointermove', 244));
    expect(overlay).toHaveAttribute('data-swipe-feedback', 'right');
    expect(overlay).toHaveAttribute('data-swipe-intensity', '0.50');
    const midRightOpacity = Number(wash.style.opacity);
    expect(midRightOpacity).toBeGreaterThan(0.1);
    expect(midRightOpacity).toBeLessThan(0.95);

    fireEvent(surface, makePtr('pointermove', 288));
    expect(overlay).toHaveAttribute('data-swipe-feedback', 'right');
    expect(overlay).toHaveAttribute('data-swipe-intensity', '1.00');
    const fullRightOpacity = Number(wash.style.opacity);
    expect(fullRightOpacity).toBeGreaterThan(midRightOpacity);
    expect(screen.getByText('熟悉 ✓')).toHaveStyle({ opacity: '1' });

    // Drag left: -44px (0.50) -> -88px (1.00)
    fireEvent(surface, makePtr('pointermove', 156));
    expect(overlay).toHaveAttribute('data-swipe-feedback', 'left');
    expect(overlay).toHaveAttribute('data-swipe-intensity', '0.50');
    const midLeftOpacity = Number(wash.style.opacity);
    expect(midLeftOpacity).toBeGreaterThan(0.1);

    fireEvent(surface, makePtr('pointermove', 112));
    expect(overlay).toHaveAttribute('data-swipe-feedback', 'left');
    expect(overlay).toHaveAttribute('data-swipe-intensity', '1.00');
    expect(Number(wash.style.opacity)).toBeGreaterThan(midLeftOpacity);
    expect(screen.getByText('不熟 ✕')).toHaveStyle({ opacity: '1' });

    fireEvent(surface, makePtr('pointerup', 200));
  });

  it('shows full highlighted sentence on front for unseen cards (Learn stage) and 2-step hint ladder for learned cards (Recall stage)', () => {
    const card = SEED_CARDS[0];
    const learnedReviews = new Map([
      [
        card.id,
        {
          cardId: card.id,
          ownerId: 'u1',
          box: 1,
          streak: 1,
          lapses: 0,
          nextReviewAt: Date.now() - 1000,
          lastReviewedAt: Date.now() - 86_400_000,
        },
      ],
    ]);

    // 1. Unseen card -> Learn stage: shows full sentence & phrase upfront (no cold cloze wall)
    const { rerender } = render(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={new Map()}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="swipe"
        speechRate={1.0}
        speechSupported={true}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.queryByText(/首次學習/)).not.toBeInTheDocument();
    expect(screen.queryByText(/先看懂原句/)).not.toBeInTheDocument();
    const learnXpBar = screen.getByRole('progressbar', { name: '新卡' });
    expect(learnXpBar).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getAllByText(card.answerPhrase).length).toBeGreaterThanOrEqual(2);

    // 2. Learned card (box >= 1) -> Recall stage with 2-step hint ladder (plainEn -> first letters)
    rerender(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={learnedReviews}
        turnNonce={1}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="swipe"
        speechRate={1.0}
        speechSupported={true}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByText(card.clozeEn)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /白話/ }));
    expect(screen.getByText(new RegExp(card.plainEn))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /首字母/ }));
    expect(screen.getByText(buildClozeHint(card.answerPhrase))).toBeInTheDocument();
  });

  it('shows direct video timestamp link on the front of both Recall swipe cards and unanswered Quiz cards', () => {
    const card = {
      ...SEED_CARDS[0],
      sourceUrl: 'https://youtu.be/oUxt3qG3QvE?t=715',
      timestamp: '11:55',
    };
    const learnedReviews = new Map([
      [
        card.id,
        {
          cardId: card.id,
          ownerId: 'u1',
          box: 1,
          streak: 1,
          lapses: 0,
          nextReviewAt: Date.now() - 1000,
          lastReviewedAt: Date.now() - 86_400_000,
        },
      ],
    ]);

    const { rerender } = render(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={learnedReviews}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="swipe"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    // Unflipped Recall card front should expose inline Shadowing clip trigger
    const swipeFrontBtn = screen.getByRole('button', { name: /播片段 11:55/ });
    fireEvent.click(swipeFrontBtn);
    expect(
      screen.getByTestId('inline-youtube-player').querySelector('iframe')
    ).toHaveAttribute(
      'src',
      expect.stringContaining('https://www.youtube-nocookie.com/embed/oUxt3qG3QvE?start=712&end=724')
    );

    // Unanswered Quiz card front should also expose inline Shadowing clip trigger
    rerender(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={learnedReviews}
        turnNonce={1}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="quiz"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    const quizFrontBtn = screen.getByRole('button', { name: /播片段 11:55/ });
    fireEvent.click(quizFrontBtn);
    expect(
      screen.getByTestId('inline-youtube-player').querySelector('iframe')
    ).toHaveAttribute(
      'src',
      expect.stringContaining('https://www.youtube-nocookie.com/embed/oUxt3qG3QvE?start=712&end=724')
    );
  });

  it('auto-dispatches Learn -> Quiz -> Recall seamlessly in unified auto mode with mastery/trend pills', () => {
    const card = SEED_CARDS[0];

    const midReviews = new Map([
      [
        card.id,
        {
          cardId: card.id,
          ownerId: 'u1',
          box: 1,
          streak: 2,
          lapses: 0,
          masteryWeight: 45,
          recentOutcomes: ['got_it' as const, 'got_it' as const],
          nextReviewAt: Date.now() - 1000,
          lastReviewedAt: Date.now() - 86_400_000,
        },
      ],
    ]);

    const clozeReviews = new Map([
      [
        card.id,
        {
          cardId: card.id,
          ownerId: 'u1',
          box: 2,
          streak: 3,
          lapses: 0,
          masteryWeight: 68,
          recentOutcomes: ['got_it' as const, 'got_it' as const],
          nextReviewAt: Date.now() - 1000,
          lastReviewedAt: Date.now() - 86_400_000,
        },
      ],
    ]);

    const highReviews = new Map([
      [
        card.id,
        {
          cardId: card.id,
          ownerId: 'u1',
          box: 3,
          streak: 4,
          lapses: 0,
          masteryWeight: 75,
          recentOutcomes: ['got_it' as const, 'got_it' as const],
          nextReviewAt: Date.now() - 1000,
          lastReviewedAt: Date.now() - 86_400_000,
        },
      ],
    ]);

    const onSwipe = vi.fn();

    // 1. Unseen card in auto mode -> Learn stage + 0% EXP bar
    const { rerender } = render(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={new Map()}
        turnNonce={0}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="auto"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={onSwipe}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.queryByText(/首次學習/)).not.toBeInTheDocument();
    expect(screen.queryByText('新卡')).not.toBeInTheDocument();
    expect(screen.getByText('EXP')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '新卡' })).toHaveAttribute(
      'aria-valuenow',
      '0'
    );
    expect(screen.getByTestId('card-topic-footer')).toHaveTextContent(card.topic);

    // 2. Mid-weight card (45% rising) in auto mode -> 4-choice Quiz + 45% EXP bar
    rerender(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={midReviews}
        turnNonce={1}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="auto"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={onSwipe}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getAllByTestId('quiz-option')).toHaveLength(4);
    expect(screen.queryByText(/四選一/)).not.toBeInTheDocument();
    expect(screen.getByText('EXP')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: '熟練 45% ↑' })
    ).toHaveAttribute('aria-valuenow', '45');
    expect(screen.getByTestId('card-topic-footer')).toHaveTextContent(card.topic);

    // 3. Mid-high card (68% rising) in auto mode -> Cloze Recall + 68% EXP bar
    rerender(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={clozeReviews}
        turnNonce={2}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="auto"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={onSwipe}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByText(card.clozeEn)).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: '熟練 68% ↑' })
    ).toHaveAttribute('aria-valuenow', '68');

    // 4. High-weight card (75% rising) in auto mode -> Stage 4 Zero-Cloze Free Recall + implicit hint signal
    rerender(
      <StudyView
        queue={[card]}
        allCards={SEED_CARDS}
        reviews={highReviews}
        turnNonce={3}
        completedCount={0}
        totalCount={1}
        displayMode="compact"
        studyMode="auto"
        speechRate={1.0}
        speechSupported={false}
        canUndo={false}
        bookmarkedIds={new Set()}
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleStudyMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onToggleBookmark={vi.fn()}
        onSwipe={onSwipe}
        onUndo={vi.fn()}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByText(card.scenarioZh)).toBeInTheDocument();
    expect(screen.queryByText(card.clozeEn)).not.toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: '熟練 75% ↑' })
    ).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByTestId('card-topic-footer')).toHaveTextContent(card.topic);

    // Clicking "挖空" reveals cloze and marks implicit hint used on swipe
    fireEvent.click(screen.getByRole('button', { name: /挖空/ }));
    expect(screen.getByText(card.clozeEn)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onSwipe).toHaveBeenCalledWith('got_it', 'free_recall', { usedHint: true });
  });

  // Guards against vertical card jump (CLS) and card collision by floating the Undo toast as a compact bottom pill overlay.
  it('renders the undo toast as a compact translucent bottom pill overlay with zero layout shift', () => {
    const onUndo = vi.fn();
    render(
      <StudyView
        queue={[SEED_CARDS[0]]}
        completedCount={1}
        totalCount={5}
        displayMode="detail"
        speechRate={1.0}
        speechSupported={false}
        canUndo={true}
        undoToast="已熟悉"
        onBack={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onToggleSpeechRate={vi.fn()}
        onSwipe={vi.fn()}
        onUndo={onUndo}
        onSpeak={vi.fn()}
        onRestart={vi.fn()}
      />
    );

    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('已熟悉');
    expect(toast.className).toContain('rounded-full');
    expect(toast.className).toContain('inline-flex');
    expect(toast.parentElement?.className).toContain('fixed');
    expect(toast.parentElement?.className).toContain('bottom-0');

    fireEvent.click(screen.getByRole('button', { name: '復原' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  // Guards against 4-choice options re-shuffling mid-question when undoToast auto-dismisses or parent re-renders with a fresh allCards array reference.
  it('keeps 4-choice quiz option order stable when undoToast clears or allCards gets a new array reference', () => {
    let phase = 1;
    const rngSpy = vi.spyOn(Math, 'random').mockImplementation(() => (phase === 1 ? 0.05 : 0.95));

    try {
      const { rerender } = render(
        <StudyView
          queue={[SEED_CARDS[0]]}
          allCards={[...SEED_CARDS]}
          turnNonce={1}
          completedCount={1}
          totalCount={4}
          displayMode="detail"
          studyMode="quiz"
          speechRate={1.0}
          speechSupported={false}
          canUndo={true}
          undoToast="已熟悉"
          onBack={vi.fn()}
          onToggleDisplayMode={vi.fn()}
          onToggleSpeechRate={vi.fn()}
          onSwipe={vi.fn()}
          onUndo={vi.fn()}
          onSpeak={vi.fn()}
          onRestart={vi.fn()}
        />
      );

      const getOptionOrder = () =>
        screen
          .getAllByRole('button')
          .filter((btn) => /^[A-D]/.test(btn.textContent?.trim() ?? ''))
          .map((btn) => btn.textContent?.trim());

      const initialOrder = getOptionOrder();
      expect(initialOrder).toHaveLength(4);

      // Flip RNG phase and simulate undoToast auto-dismissing + App passing a fresh array reference for allCards
      phase = 2;
      rerender(
        <StudyView
          queue={[SEED_CARDS[0]]}
          allCards={[...SEED_CARDS]}
          turnNonce={1}
          completedCount={1}
          totalCount={4}
          displayMode="detail"
          studyMode="quiz"
          speechRate={1.0}
          speechSupported={false}
          canUndo={true}
          undoToast={null}
          onBack={vi.fn()}
          onToggleDisplayMode={vi.fn()}
          onToggleSpeechRate={vi.fn()}
          onSwipe={vi.fn()}
          onUndo={vi.fn()}
          onSpeak={vi.fn()}
          onRestart={vi.fn()}
        />
      );

      expect(getOptionOrder()).toEqual(initialOrder);
    } finally {
      rngSpy.mockRestore();
    }
  });
});

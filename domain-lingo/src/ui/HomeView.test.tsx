import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HomeView } from './HomeView';

describe('HomeView', () => {
  // Verifies unified minimal Cloud Run home layout: clean header, single 新增教材 CTA below Hero, footer version + JSON backup, and no CardBank clutter.
  it('renders populated state with version in footer, single 新增教材 CTA below Hero, session limit pills, unified 智慧快刷 CTA, PWA update banner, and JSON export', () => {
    const onStartStudy = vi.fn();
    const onChangeSessionLimit = vi.fn();
    const onApplyUpdate = vi.fn();
    const onClearMessages = vi.fn();
    const onExportBackup = vi.fn();
    const onToggleTheme = vi.fn();

    render(
      <HomeView
        userEmail="alice@example.com"
        theme="light"
        onToggleTheme={onToggleTheme}
        displayMode="compact"
        topicSummaries={[
          { topic: 'AI Engineering', totalCount: 40, dueCount: 25, masteredCount: 5 },
        ]}
        sourceTitles={['Syntax #1064', 'Daily AI Agents']}
        sourceMetadata={
          new Map([
            [
              'Syntax #1064',
              {
                count: 25,
                language: 'en',
                origin: 'json_import',
                createdAt: '2026-12-26',
                topic: 'AI Engineering',
                masteryPercent: 72,
              },
            ],
            [
              'Daily AI Agents',
              {
                count: 15,
                language: 'en',
                origin: 'automation',
                createdAt: '2026-12-28',
                topic: 'AI Engineering',
                masteryPercent: 0,
              },
            ],
          ])
        }
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={25}
        totalActiveCount={40}
        bookmarkedCount={3}
        sessionLimit={20}
        statusMessage="已匯入成功"
        errorMessage={null}
        needsExternalSignInUrl={null}
        updateAvailable={true}
        onApplyUpdate={onApplyUpdate}
        onClearMessages={onClearMessages}
        onSelectTopic={vi.fn()}
        onSelectSource={vi.fn()}
        onChangeSessionLimit={onChangeSessionLimit}
        onToggleDisplayMode={vi.fn()}
        onStartStudy={onStartStudy}
        onOpenVocabBook={vi.fn()}
        onExportBackup={onExportBackup}
        onImportPack={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />
    );

    // Version badge lives at the bottom in footer, NOT in header
    const header = screen.getByRole('banner');
    const footer = screen.getByRole('contentinfo');
    expect(within(header).queryByText(/v\d+\.\d+\.\d+/)).not.toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: /新增教材/ })).not.toBeInTheDocument();
    expect(within(footer).getByText(/Domain Lingo v\d+\.\d+\.\d+ · alice/)).toBeInTheDocument();

    // Source list renders quiet topic · origin · date micro-subtitle and bottom-edge mastery hairline
    expect(screen.getByText('AI Engineering · 手動匯入 · 2026-12-26')).toBeInTheDocument();
    expect(screen.getByText('AI Engineering · 自動推薦 · 2026-12-28')).toBeInTheDocument();
    const syntaxBar = screen.getByRole('progressbar', { name: 'Syntax #1064 總熟悉度 72%' });
    expect(syntaxBar).toHaveAttribute('aria-valuenow', '72');
    expect(syntaxBar.firstElementChild).toHaveStyle({ width: '72%' });
    const dailyBar = screen.getByRole('progressbar', { name: 'Daily AI Agents 總熟悉度 0%' });
    expect(dailyBar).toHaveAttribute('aria-valuenow', '0');
    expect(dailyBar.firstElementChild).toHaveStyle({ width: '0%' });

    // Single prominent 新增教材 CTA lives below Hero Card; no bulky 詞庫管理 card
    expect(screen.getAllByRole('button', { name: /新增教材/ })).toHaveLength(1);
    expect(screen.queryByText('詞庫管理')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '教材語言切換' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '切換為深色模式' }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /匯出 JSON/ }));
    expect(onExportBackup).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    expect(onApplyUpdate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '關閉訊息' }));
    expect(onClearMessages).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '30 張' }));
    expect(onChangeSessionLimit).toHaveBeenCalledWith(30);

    fireEvent.click(screen.getByRole('button', { name: /智慧快刷/ }));
    expect(onStartStudy).toHaveBeenCalledWith(true, 'auto');

    fireEvent.click(screen.getByRole('button', { name: /純四選一/ }));
    expect(onStartStudy).toHaveBeenCalledWith(true, 'quiz');
  });

  it('shows clean empty-state onboarding with 新增學習教材 CTA', () => {
    render(
      <HomeView
        userEmail="newuser@example.com"
        displayMode="compact"
        topicSummaries={[]}
        sourceTitles={[]}
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={0}
        totalActiveCount={0}
        bookmarkedCount={0}
        sessionLimit={20}
        statusMessage={null}
        errorMessage={null}
        needsExternalSignInUrl={null}
        onSelectTopic={vi.fn()}
        onSelectSource={vi.fn()}
        onChangeSessionLimit={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onStartStudy={vi.fn()}
        onOpenVocabBook={vi.fn()}
        onImportPack={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />
    );

    expect(screen.getByText('你的字卡庫目前是空的')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /新增教材/ })).toBeInTheDocument();
  });

  // Verifies Local Player mode keeps prominent Add CTA below Hero Card, footer version+Local indicator, and subtle JSON export.
  it('shows prominent Add CTA, footer version with Local label, and JSON export in Local Player mode', () => {
    const onExportBackup = vi.fn();
    render(
      <HomeView
        userEmail={null}
        localPlayerMode={true}
        displayMode="compact"
        topicSummaries={[
          { topic: 'AI Engineering', totalCount: 4, dueCount: 4, masteredCount: 0 },
        ]}
        sourceTitles={['Sample Deck']}
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={4}
        totalActiveCount={4}
        bookmarkedCount={0}
        sessionLimit={20}
        statusMessage={null}
        errorMessage={null}
        needsExternalSignInUrl={null}
        onSelectTopic={vi.fn()}
        onSelectSource={vi.fn()}
        onChangeSessionLimit={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onStartStudy={vi.fn()}
        onOpenVocabBook={vi.fn()}
        onExportBackup={onExportBackup}
        onImportPack={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />
    );

    expect(screen.queryByRole('group', { name: '教材語言切換' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /使用 Google 帳號登入/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /新增教材/ })).toHaveLength(1);
    expect(screen.queryByText('詞庫管理')).not.toBeInTheDocument();

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText(/Domain Lingo v\d+\.\d+\.\d+ · Local/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /匯出 JSON/ }));
    expect(onExportBackup).toHaveBeenCalledTimes(1);
  });

  // Guards against topic chips wrapping into multiple noisy rows when many topics accumulate.
  it('renders domain topic chips in a single-row horizontal scroll rail', () => {
    const onSelectTopic = vi.fn();
    render(
      <HomeView
        userEmail="alice@example.com"
        displayMode="compact"
        topicSummaries={[
          { topic: 'AI Engineering', totalCount: 15, dueCount: 12, masteredCount: 3 },
          { topic: 'System Design', totalCount: 10, dueCount: 8, masteredCount: 2 },
          { topic: 'Product Strategy', totalCount: 9, dueCount: 5, masteredCount: 4 },
          { topic: 'Leadership', totalCount: 7, dueCount: 2, masteredCount: 5 },
          { topic: 'Negotiation', totalCount: 6, dueCount: 0, masteredCount: 6 },
        ]}
        sourceTitles={['Deck 1']}
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={27}
        totalActiveCount={47}
        bookmarkedCount={0}
        sessionLimit={20}
        statusMessage={null}
        errorMessage={null}
        needsExternalSignInUrl={null}
        onSelectTopic={onSelectTopic}
        onSelectSource={vi.fn()}
        onChangeSessionLimit={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onStartStudy={vi.fn()}
        onOpenVocabBook={vi.fn()}
        onImportPack={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />
    );

    const rail = screen.getByRole('group', { name: '領域主題篩選' });
    expect(rail.className).toContain('flex-nowrap');
    expect(rail.className).toContain('overflow-x-auto');

    const chips = within(rail).getAllByRole('button');
    expect(chips).toHaveLength(6); // 全部領域 + 5 topics
    for (const chip of chips) {
      expect(chip.className).toContain('shrink-0');
      expect(chip.className).toContain('whitespace-nowrap');
    }

    fireEvent.click(within(rail).getByRole('button', { name: /System Design/ }));
    expect(onSelectTopic).toHaveBeenCalledWith('System Design');
  });

  // Guards opt-in onboarding invite bar: visible only after hydration for authorized first-time users, dismissible without blocking, and replayable from footer.
  it('shows opt-in onboarding invite bar only for hydrated authorized first-time users and supports footer replay', async () => {
    const onDismissOnboarding = vi.fn();
    const baseProps = {
      userEmail: 'newbie@example.com',
      displayMode: 'compact' as const,
      topicSummaries: [],
      sourceTitles: [],
      activeTopic: 'ALL',
      activeSource: 'ALL',
      dueCount: 0,
      totalActiveCount: 0,
      bookmarkedCount: 0,
      sessionLimit: 20,
      statusMessage: null,
      errorMessage: null,
      needsExternalSignInUrl: null,
      onSelectTopic: vi.fn(),
      onSelectSource: vi.fn(),
      onChangeSessionLimit: vi.fn(),
      onToggleDisplayMode: vi.fn(),
      onStartStudy: vi.fn(),
      onOpenVocabBook: vi.fn(),
      onImportPack: vi.fn(),
      onSignIn: vi.fn(),
      onSignOut: vi.fn(),
      onDismissOnboarding,
    };

    // 1. Hydrating, bootstrap error (onboardingReady=false), or accessDenied must NEVER flash invite bar
    const { rerender } = render(
      <HomeView {...baseProps} isHydrating={true} onboardingSeen={false} />
    );
    expect(screen.queryByRole('button', { name: '開始導覽' })).not.toBeInTheDocument();

    rerender(<HomeView {...baseProps} onboardingReady={false} onboardingSeen={false} />);
    expect(screen.queryByRole('button', { name: '開始導覽' })).not.toBeInTheDocument();

    rerender(<HomeView {...baseProps} accessDenied={true} onboardingSeen={false} />);
    expect(screen.queryByRole('button', { name: '開始導覽' })).not.toBeInTheDocument();

    // 2. First-time hydrated authorized user sees invite bar and can dismiss or launch tour
    rerender(<HomeView {...baseProps} onboardingSeen={false} />);
    fireEvent.click(screen.getByRole('button', { name: '略過導覽' }));
    expect(onDismissOnboarding).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '開始導覽' }));
    expect(await screen.findByText('30 秒看懂玩法')).toBeInTheDocument();

    // Switching to accessDenied closes the tour automatically without dismissing for another user
    rerender(<HomeView {...baseProps} accessDenied={true} onboardingSeen={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onDismissOnboarding).toHaveBeenCalledTimes(1);

    // Re-opening and explicitly closing marks seen
    rerender(<HomeView {...baseProps} onboardingSeen={false} />);
    fireEvent.click(screen.getByRole('button', { name: '開始導覽' }));
    expect(await screen.findByText('30 秒看懂玩法')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '關閉導覽' }));
    expect(onDismissOnboarding).toHaveBeenCalledTimes(2);

    // 3. Once seen, invite bar stays hidden, but footer retains quiet replay link
    rerender(<HomeView {...baseProps} onboardingSeen={true} />);
    expect(screen.queryByRole('button', { name: '開始導覽' })).not.toBeInTheDocument();
    const footer = screen.getByRole('contentinfo');
    fireEvent.click(within(footer).getByRole('button', { name: '使用導覽' }));
    expect(await screen.findByText('30 秒看懂玩法')).toBeInTheDocument();
  });

  // Guards single-owner 403 & signed-out UX: clear personal-space copy without stale allowlist/AI jargon, plus noreferrer Local Player escape hatch to prevent Referer leakage.
  it('shows personal-space 403 screen with safe noreferrer Local Player link and clean signed-out copy', () => {
    const onSignOut = vi.fn();
    const baseProps = {
      userEmail: 'stranger@example.com' as string | null,
      accessDenied: true,
      displayMode: 'compact' as const,
      topicSummaries: [],
      sourceTitles: [],
      activeTopic: 'ALL',
      activeSource: 'ALL',
      dueCount: 0,
      totalActiveCount: 0,
      bookmarkedCount: 0,
      sessionLimit: 20,
      statusMessage: null,
      errorMessage: null,
      needsExternalSignInUrl: null,
      onSelectTopic: vi.fn(),
      onSelectSource: vi.fn(),
      onChangeSessionLimit: vi.fn(),
      onToggleDisplayMode: vi.fn(),
      onStartStudy: vi.fn(),
      onOpenVocabBook: vi.fn(),
      onImportPack: vi.fn(),
      onSignIn: vi.fn(),
      onSignOut,
    };

    const { rerender } = render(<HomeView {...baseProps} />);
    expect(screen.getByText('個人專屬空間')).toBeInTheDocument();
    expect(screen.getByText('此帳號無存取權限')).toBeInTheDocument();
    expect(screen.queryByText(/白名單/)).not.toBeInTheDocument();

    const localPlayerLink = screen.getByRole('link', { name: /免登入體驗 Local Player/ });
    expect(localPlayerLink).toHaveAttribute('href', 'https://dongclin.github.io/ai-slop/domain-lingo/');
    expect(localPlayerLink).toHaveAttribute('target', '_blank');
    expect(localPlayerLink).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(screen.getByRole('button', { name: /切換 Google 帳號/ }));
    expect(onSignOut).toHaveBeenCalledTimes(1);

    // Signed-out screen avoids multi-tenant self-signup phrasing
    rerender(<HomeView {...baseProps} userEmail={null} accessDenied={false} />);
    expect(screen.getByText('個人專屬空間')).toBeInTheDocument();
    expect(screen.queryByText(/與他人資料完全隔離/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /使用 Google 帳號登入/ })).toBeInTheDocument();
  });
});

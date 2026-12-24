import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HomeView } from './HomeView';

describe('HomeView', () => {
  it('renders v1.5 populated state, session limit pills, unified 智慧快刷 CTA, PWA update banner, and per-user spreadsheet editor', async () => {
    const onStartStudy = vi.fn();
    const onChangeSessionLimit = vi.fn();
    const onApplyUpdate = vi.fn();
    const onClearMessages = vi.fn();
    const onSaveSpreadsheetId = vi.fn().mockResolvedValue(true);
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
        sourceTitles={['Syntax #1064']}
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={25}
        totalActiveCount={40}
        bookmarkedCount={3}
        sessionLimit={20}
        spreadsheetId="custom-sheet-id"
        spreadsheetUrl="https://docs.google.com/spreadsheets/d/custom-sheet-id/edit"
        lastSyncedAt={null}
        syncing={false}
        statusMessage="已同步成功"
        errorMessage={null}
        needsExternalSignInUrl={null}
        updateAvailable={true}
        onApplyUpdate={onApplyUpdate}
        onClearMessages={onClearMessages}
        onSelectTopic={vi.fn()}
        onSelectSource={vi.fn()}
        onChangeSessionLimit={onChangeSessionLimit}
        onSaveSpreadsheetId={onSaveSpreadsheetId}
        onToggleDisplayMode={vi.fn()}
        onStartStudy={onStartStudy}
        onOpenVocabBook={vi.fn()}
        onSyncSheets={vi.fn()}
        onImportPack={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />
    );

    expect(screen.getByText(/^v\d+\.\d+\.\d+$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '切換為深色模式' }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: /開啟試算表/ })).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/custom-sheet-id/edit'
    );

    fireEvent.click(screen.getByRole('button', { name: /設定試算表/ }));
    const input = screen.getByLabelText(/貼上你自己的 Google 試算表網址或 ID/);
    fireEvent.change(input, {
      target: { value: 'https://docs.google.com/spreadsheets/d/new-sheet-999999/edit' },
    });
    fireEvent.click(screen.getByRole('button', { name: '儲存' }));
    await waitFor(() => {
      expect(onSaveSpreadsheetId).toHaveBeenCalledWith(
        'https://docs.google.com/spreadsheets/d/new-sheet-999999/edit'
      );
    });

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

  it('shows clean empty-state onboarding with YouTube CTA and monthly hard-stop banner when blocked', () => {
    render(
      <HomeView
        userEmail="newuser@example.com"
        quota={{
          weeklyUsed: 5,
          weeklyLimit: 35,
          monthlyVideos: 50,
          monthlyMaxVideos: 50,
          monthlyUsd: 1.5,
          monthlyMaxUsd: 2.0,
          monthlyBlocked: true,
        }}
        displayMode="compact"
        topicSummaries={[]}
        sourceTitles={[]}
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={0}
        totalActiveCount={0}
        bookmarkedCount={0}
        sessionLimit={20}
        spreadsheetId=""
        spreadsheetUrl={null}
        lastSyncedAt={null}
        syncing={false}
        statusMessage={null}
        errorMessage={null}
        needsExternalSignInUrl={null}
        onSelectTopic={vi.fn()}
        onSelectSource={vi.fn()}
        onChangeSessionLimit={vi.fn()}
        onToggleDisplayMode={vi.fn()}
        onStartStudy={vi.fn()}
        onOpenVocabBook={vi.fn()}
        onSyncSheets={vi.fn()}
        onImportPack={vi.fn()}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
      />
    );

    expect(screen.getByText('你的字卡庫目前是空的')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /貼上 YouTube 連結開始/ })).toBeInTheDocument();
    expect(screen.getByText(/本月 AI 影片生成額度已達上限/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /開啟試算表/ })).not.toBeInTheDocument();
  });

  // Verifies Local Player mode keeps EN/JA switcher, above-the-fold Add CTA, and subtle footer JSON export (no bulky CardBank card).
  it('shows EN/JA language switcher, header Add button, and footer JSON export without CardBank clutter in Local Player mode', () => {
    const onSelectLanguage = vi.fn();
    const onExportBackup = vi.fn();
    render(
      <HomeView
        userEmail={null}
        localPlayerMode={true}
        displayMode="compact"
        activeLanguage="en"
        topicSummaries={[]}
        sourceTitles={[]}
        activeTopic="ALL"
        activeSource="ALL"
        dueCount={0}
        totalActiveCount={0}
        hasAnyCards={true}
        bookmarkedCount={0}
        sessionLimit={20}
        lastSyncedAt={null}
        syncing={false}
        statusMessage={null}
        errorMessage={null}
        needsExternalSignInUrl={null}
        onSelectLanguage={onSelectLanguage}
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

    const jaBtn = screen.getByRole('button', { name: /日文教材/ });
    fireEvent.click(jaBtn);
    expect(onSelectLanguage).toHaveBeenCalledWith('ja');
    expect(screen.queryByRole('button', { name: /使用 Google 帳號登入/ })).not.toBeInTheDocument();

    // Above-the-fold header Add button & no bulky 詞庫管理 card
    expect(screen.getByRole('button', { name: '新增教材' })).toBeInTheDocument();
    expect(screen.queryByText('詞庫管理')).not.toBeInTheDocument();

    // Subtle footer JSON export triggers onExportBackup
    fireEvent.click(screen.getByRole('button', { name: /匯出目前詞庫（JSON）/ }));
    expect(onExportBackup).toHaveBeenCalledTimes(1);
  });
});

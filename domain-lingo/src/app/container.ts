import type { SpeechService } from '../audio/interface';
import { WebSpeechService } from '../audio/webSpeech';
import type { MaterialIngestor } from '../ingestors/interface';
import { JsonPasteIngestor } from '../ingestors/jsonPaste';
import type { ReviewScheduler } from '../scheduler/interface';
import { SessionLeitnerScheduler } from '../scheduler/leitner';
import type { CardSource } from '../sources/interface';
import { GoogleSheetsCardSource } from '../sources/sheets';
import { ApiCardRepository, ApiProgressRepository } from '../storage/api';
import type { CardRepository, ProgressRepository } from '../storage/interface';
import {
  isSandboxMode,
  SandboxCardRepository,
  SandboxProgressRepository,
} from '../storage/sandboxRepo';

export interface AppContainer {
  readonly scheduler: ReviewScheduler;
  readonly cardRepo: CardRepository;
  readonly progressRepo: ProgressRepository;
  readonly speech: SpeechService;
  readonly ingestors: MaterialIngestor[];
  createSheetsSource(spreadsheetId: string): CardSource;
}

let singleton: AppContainer | null = null;

export function getAppContainer(): AppContainer {
  if (!singleton) {
    const sandbox = isSandboxMode();
    singleton = {
      scheduler: new SessionLeitnerScheduler(),
      cardRepo: sandbox ? new SandboxCardRepository() : new ApiCardRepository(),
      progressRepo: sandbox
        ? new SandboxProgressRepository()
        : new ApiProgressRepository(),
      speech: new WebSpeechService(),
      ingestors: [new JsonPasteIngestor()],
      createSheetsSource: (spreadsheetId: string) =>
        new GoogleSheetsCardSource(spreadsheetId),
    };
  }
  return singleton;
}

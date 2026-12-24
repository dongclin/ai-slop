import type { Card } from '../domain/types';

export interface IngestResult {
  cards: Card[];
  warnings: string[];
}

export interface MaterialIngestor {
  readonly id: string;
  readonly label: string;
  canHandle(rawInput: string): boolean;
  ingest(rawInput: string): Promise<IngestResult>;
}

import type { Card } from '../domain/types';

export interface CardSource {
  readonly id: string;
  fetchCards(): Promise<Card[]>;
}

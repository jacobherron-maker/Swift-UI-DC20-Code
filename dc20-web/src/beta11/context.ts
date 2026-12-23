import { createContext, useContext } from 'react';
import type { Character } from '../types/models';
import type { Catalog } from './catalog';
import type { useBetaSave } from './storage';

export const BetaContext = createContext<
  | (Catalog &
      ReturnType<typeof useBetaSave> & {
        legacy: Character[];
        restore: (file: File) => Promise<void>;
        download: () => void;
      })
  | null
>(null);
export const useBeta = () => useContext(BetaContext);

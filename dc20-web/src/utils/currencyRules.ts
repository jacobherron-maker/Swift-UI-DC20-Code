import type { Character } from '../types/models';

/** Coin denominations a character can carry, lowest value first. */
export type CoinType = 'bronze' | 'silver' | 'gold' | 'platinum';

/** Display and conversion order for every coin UI: Bronze, Silver, Gold, Platinum. */
export const CURRENCY_ORDER: readonly CoinType[] = ['bronze', 'silver', 'gold', 'platinum'];

/** Ten of a lower coin are worth one of the next higher coin. */
export const COIN_CONVERSION_RATIO = 10;

export const COIN_LABELS: Record<CoinType, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
};

export type CoinPurse = Record<CoinType, number>;

function wholeCoins(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.trunc(numeric)) : 0;
}

/** Reads a character's coin fields, treating missing or invalid values as 0. */
export function characterPurse(character: Partial<Pick<Character, CoinType>> | null | undefined): CoinPurse {
  return {
    bronze: wholeCoins(character?.bronze),
    silver: wholeCoins(character?.silver),
    gold: wholeCoins(character?.gold),
    platinum: wholeCoins(character?.platinum),
  };
}

/** How many bronze coins one coin of this type is worth. */
export function bronzeValue(coin: CoinType): number {
  return COIN_CONVERSION_RATIO ** CURRENCY_ORDER.indexOf(coin);
}

/** Total worth of a purse expressed in bronze. */
export function totalBronze(purse: CoinPurse): number {
  return CURRENCY_ORDER.reduce((total, coin) => total + wholeCoins(purse[coin]) * bronzeValue(coin), 0);
}

export type ConversionRejection = 'same-coin' | 'invalid-amount' | 'insufficient-balance' | 'too-small';

export type ConversionPreview =
  | { ok: true; from: CoinType; to: CoinType; requested: number; spent: number; received: number; leftover: number }
  | { ok: false; from: CoinType; to: CoinType; requested: number; reason: ConversionRejection; message: string };

/**
 * Describes what converting `amount` coins of `from` into `to` would do, without changing the purse.
 * Converting up only spends whole groups (10 per step), so any remainder stays in the purse.
 * Converting down yields 10 of the lower coin per step.
 */
export function previewConversion(purse: CoinPurse, amount: number, from: CoinType, to: CoinType): ConversionPreview {
  const requested = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const reject = (reason: ConversionRejection, message: string): ConversionPreview => ({ ok: false, from, to, requested, reason, message });

  if (from === to) return reject('same-coin', 'Choose two different coin types.');
  if (requested <= 0) return reject('invalid-amount', 'Enter an amount greater than zero.');
  const balance = wholeCoins(purse[from]);
  if (requested > balance) {
    return reject('insufficient-balance', `You only have ${balance.toLocaleString()} ${COIN_LABELS[from].toLowerCase()}.`);
  }

  const fromValue = bronzeValue(from);
  const toValue = bronzeValue(to);
  if (toValue > fromValue) {
    const groupSize = toValue / fromValue;
    const received = Math.floor(requested / groupSize);
    if (received < 1) {
      return reject('too-small', `It takes ${groupSize.toLocaleString()} ${COIN_LABELS[from].toLowerCase()} to make 1 ${COIN_LABELS[to].toLowerCase()}.`);
    }
    const spent = received * groupSize;
    return { ok: true, from, to, requested, spent, received, leftover: requested - spent };
  }

  return { ok: true, from, to, requested, spent: requested, received: requested * (fromValue / toValue), leftover: 0 };
}

export type ConversionResult =
  | { ok: true; purse: CoinPurse; preview: Extract<ConversionPreview, { ok: true }> }
  | { ok: false; purse: CoinPurse; preview: Extract<ConversionPreview, { ok: false }> };

/** Applies a conversion. Invalid conversions return the purse unchanged with the rejection reason. */
export function convertCoins(purse: CoinPurse, amount: number, from: CoinType, to: CoinType): ConversionResult {
  const current = characterPurse(purse);
  const preview = previewConversion(current, amount, from, to);
  if (!preview.ok) return { ok: false, purse: current, preview };
  return {
    ok: true,
    preview,
    purse: { ...current, [from]: current[from] - preview.spent, [to]: current[to] + preview.received },
  };
}

/** Adds (positive delta) or removes (negative delta) coins of one type, never going below zero. */
export function adjustCoins(purse: CoinPurse, coin: CoinType, delta: number): CoinPurse {
  const current = characterPurse(purse);
  const change = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return { ...current, [coin]: Math.max(0, current[coin] + change) };
}

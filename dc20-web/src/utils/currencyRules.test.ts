import { describe, expect, it } from 'vitest';
import { migratePersistedState } from '../store/campaignStore';
import {
  COIN_CONVERSION_RATIO,
  CURRENCY_ORDER,
  adjustCoins,
  bronzeValue,
  characterPurse,
  convertCoins,
  previewConversion,
  totalBronze,
  type CoinPurse,
} from './currencyRules';

const purse = (values: Partial<CoinPurse>): CoinPurse => ({ bronze: 0, silver: 0, gold: 0, platinum: 0, ...values });

describe('currency rules', () => {
  it('orders coins Bronze, Silver, Gold, Platinum at ten to one', () => {
    expect(CURRENCY_ORDER).toEqual(['bronze', 'silver', 'gold', 'platinum']);
    expect(COIN_CONVERSION_RATIO).toBe(10);
    expect(CURRENCY_ORDER.map(bronzeValue)).toEqual([1, 10, 100, 1000]);
  });

  it('defaults missing or invalid coin fields to zero whole coins', () => {
    expect(characterPurse({})).toEqual(purse({}));
    expect(characterPurse(undefined)).toEqual(purse({}));
    expect(characterPurse({ gold: 12.9, silver: -4, bronze: Number.NaN, platinum: 2 })).toEqual(purse({ gold: 12, platinum: 2 }));
  });

  it('totals a purse in bronze', () => {
    expect(totalBronze(purse({ bronze: 7, silver: 3, gold: 2, platinum: 1 }))).toBe(1237);
    expect(totalBronze(purse({}))).toBe(0);
  });

  it('converts up in whole groups of ten and leaves the remainder', () => {
    const result = convertCoins(purse({ bronze: 27 }), 27, 'bronze', 'silver');
    expect(result.ok).toBe(true);
    expect(result.purse).toEqual(purse({ bronze: 7, silver: 2 }));
    expect(previewConversion(purse({ bronze: 27 }), 27, 'bronze', 'silver')).toMatchObject({ ok: true, spent: 20, received: 2, leftover: 7 });
  });

  it('converts up across several steps', () => {
    const result = convertCoins(purse({ bronze: 250, gold: 1 }), 250, 'bronze', 'gold');
    expect(result.purse).toEqual(purse({ bronze: 50, gold: 3 }));
    expect(totalBronze(result.purse)).toBe(totalBronze(purse({ bronze: 250, gold: 1 })));
  });

  it('converts down at ten per step, including across several steps', () => {
    expect(convertCoins(purse({ platinum: 3 }), 3, 'platinum', 'gold').purse).toEqual(purse({ gold: 30 }));
    expect(convertCoins(purse({ platinum: 2, bronze: 5 }), 1, 'platinum', 'bronze').purse).toEqual(purse({ platinum: 1, bronze: 1005 }));
  });

  it('rejects same-coin, zero, over-balance and too-small conversions without changing the purse', () => {
    const start = purse({ bronze: 9, gold: 4 });
    const cases = [
      [previewConversion(start, 5, 'gold', 'gold'), 'same-coin'],
      [previewConversion(start, 0, 'gold', 'silver'), 'invalid-amount'],
      [previewConversion(start, 5, 'gold', 'silver'), 'insufficient-balance'],
      [previewConversion(start, 9, 'bronze', 'silver'), 'too-small'],
      [previewConversion(start, 4, 'gold', 'platinum'), 'too-small'],
    ] as const;
    for (const [preview, reason] of cases) expect(preview).toMatchObject({ ok: false, reason });
    const rejected = convertCoins(start, 9, 'bronze', 'silver');
    expect(rejected.ok).toBe(false);
    expect(rejected.purse).toEqual(start);
  });

  it('adjusts one coin type and never goes below zero', () => {
    const start = purse({ silver: 5, gold: 2 });
    expect(adjustCoins(start, 'silver', 3)).toEqual(purse({ silver: 8, gold: 2 }));
    expect(adjustCoins(start, 'silver', -2)).toEqual(purse({ silver: 3, gold: 2 }));
    expect(adjustCoins(start, 'gold', -10)).toEqual(purse({ silver: 5, gold: 0 }));
  });

  it('normalizes saved coin fields when migrating persisted characters', () => {
    const migrated = migratePersistedState({
      characters: [
        { id: 'old-hero', name: 'Old Hero', level: 1, gold: 15 },
        { id: 'new-hero', name: 'New Hero', level: 1, gold: 3, bronze: 42.7, silver: -6, platinum: '2' },
      ],
    });
    const [oldHero, newHero] = migrated.characters;
    expect(characterPurse(oldHero)).toEqual(purse({ gold: 15 }));
    expect([oldHero.bronze, oldHero.silver, oldHero.platinum]).toEqual([0, 0, 0]);
    expect([newHero.bronze, newHero.silver, newHero.gold, newHero.platinum]).toEqual([42, 0, 3, 2]);
  });
});

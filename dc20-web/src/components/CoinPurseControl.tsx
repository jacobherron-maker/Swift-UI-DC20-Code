import { useState } from 'react';
import {
  COIN_LABELS,
  CURRENCY_ORDER,
  adjustCoins,
  convertCoins,
  previewConversion,
  totalBronze,
  type CoinPurse,
  type CoinType,
} from '../utils/currencyRules';

const COIN_TILE_STYLES: Record<CoinType, { tile: string; value: string; label: string }> = {
  bronze: { tile: 'border-orange-400/25 bg-orange-700/15', value: 'text-orange-200', label: 'text-orange-400/80' },
  silver: { tile: 'border-slate-300/25 bg-slate-400/10', value: 'text-slate-100', label: 'text-slate-300/80' },
  gold: { tile: 'border-amber-300/25 bg-amber-500/10', value: 'text-amber-200', label: 'text-amber-400/80' },
  platinum: { tile: 'border-cyan-300/25 bg-cyan-400/10', value: 'text-cyan-100', label: 'text-cyan-300/80' },
};

const inputClass = 'mt-1 w-full rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2 text-slate-100 outline-none focus:border-amber-400';

function lower(coin: CoinType): string {
  return COIN_LABELS[coin].toLowerCase();
}

function CoinTiles({ purse }: { purse: CoinPurse }) {
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    {CURRENCY_ORDER.map((coin) => {
      const style = COIN_TILE_STYLES[coin];
      return <div key={coin} className={`rounded-xl border px-3 py-3 text-center ${style.tile}`}>
        <div className={`text-2xl font-black ${style.value}`}>{purse[coin].toLocaleString()}</div>
        <div className={`text-[10px] font-black uppercase tracking-widest ${style.label}`}>{COIN_LABELS[coin]}</div>
      </div>;
    })}
  </div>;
}

function TotalWorth({ purse }: { purse: CoinPurse }) {
  return <p className="mt-2 text-xs font-bold text-slate-400">
    Total worth: <span className="text-amber-200">{totalBronze(purse).toLocaleString()} bronze</span>
  </p>;
}

/** Read-only coin display for shared or locked character sheets. */
export function CoinPurseReadout({ purse, title = 'Coin Purse' }: { purse: CoinPurse; title?: string }) {
  return <section className="mb-5 rounded-xl border border-amber-400/20 bg-amber-500/10 p-4">
    <div className="mb-3 text-[10px] font-black uppercase tracking-wider text-amber-300">{title}</div>
    <CoinTiles purse={purse} />
    <TotalWorth purse={purse} />
  </section>;
}

export function CoinPurseControl({ purse, onChange, title = 'Coin Purse', description, disabled = false }: {
  purse: CoinPurse;
  onChange: (next: CoinPurse) => void;
  title?: string;
  description?: string;
  disabled?: boolean;
}) {
  const [adjustCoin, setAdjustCoin] = useState<CoinType>('gold');
  const [adjustText, setAdjustText] = useState('1');
  const [convertText, setConvertText] = useState('10');
  const [fromCoin, setFromCoin] = useState<CoinType>('bronze');
  const [toCoin, setToCoin] = useState<CoinType>('silver');

  const adjustAmount = Math.max(0, Math.trunc(Number(adjustText) || 0));
  const adjustBalance = purse[adjustCoin];
  const canAdd = adjustAmount > 0;
  const canSubtract = adjustAmount > 0 && adjustAmount <= adjustBalance;

  const convertAmount = Math.trunc(Number(convertText) || 0);
  const preview = previewConversion(purse, convertAmount, fromCoin, toCoin);

  const runConversion = () => {
    const result = convertCoins(purse, convertAmount, fromCoin, toCoin);
    if (result.ok) onChange(result.purse);
  };

  return <section className="mb-6 rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-950/35 to-slate-950/65 p-4 sm:p-5">
    <div>
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">Currency</p>
      <h2 className="mt-1 text-xl font-black text-white">{title}</h2>
      {description && <p className="mt-1 text-xs leading-5 text-slate-400">{description}</p>}
    </div>

    <div className="mt-4">
      <CoinTiles purse={purse} />
      <TotalWorth purse={purse} />
    </div>

    <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(7rem,auto)_minmax(8rem,1fr)_auto_auto]">
      <label className="text-xs font-bold text-slate-400">Coin
        <select value={adjustCoin} onChange={(event) => setAdjustCoin(event.target.value as CoinType)} className={inputClass} aria-label="Coin type to adjust" disabled={disabled}>
          {CURRENCY_ORDER.map((coin) => <option key={coin} value={coin}>{COIN_LABELS[coin]}</option>)}
        </select>
      </label>
      <label className="text-xs font-bold text-slate-400">Amount
        <input type="number" min={1} step={1} inputMode="numeric" value={adjustText} onChange={(event) => setAdjustText(event.target.value)} className={inputClass} aria-label={`${COIN_LABELS[adjustCoin]} adjustment amount`} disabled={disabled} />
      </label>
      <button type="button" disabled={disabled || !canSubtract} onClick={() => onChange(adjustCoins(purse, adjustCoin, -adjustAmount))} className="min-h-11 self-end rounded-lg bg-slate-800 px-4 py-2 text-sm font-black text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-35">− Subtract</button>
      <button type="button" disabled={disabled || !canAdd} onClick={() => onChange(adjustCoins(purse, adjustCoin, adjustAmount))} className="min-h-11 self-end rounded-lg bg-amber-700 px-4 py-2 text-sm font-black text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-35">+ Add</button>
    </div>
    {adjustAmount > adjustBalance && adjustAmount > 0 && <p className="mt-2 text-xs font-bold text-amber-300">You can’t subtract {adjustAmount.toLocaleString()} {lower(adjustCoin)} from a balance of {adjustBalance.toLocaleString()}.</p>}

    <div className="mt-5 rounded-xl border border-slate-700/70 bg-slate-950/40 p-3 sm:p-4">
      <h3 className="text-sm font-black uppercase tracking-wider text-amber-200">Coin Converter</h3>
      <p className="mt-1 text-xs text-slate-500">10 bronze = 1 silver · 10 silver = 1 gold · 10 gold = 1 platinum</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(6rem,1fr)_minmax(7rem,1fr)_minmax(7rem,1fr)_auto]">
        <label className="text-xs font-bold text-slate-400">Amount
          <input type="number" min={1} step={1} inputMode="numeric" value={convertText} onChange={(event) => setConvertText(event.target.value)} className={inputClass} aria-label="Conversion amount" disabled={disabled} />
        </label>
        <label className="text-xs font-bold text-slate-400">From
          <select value={fromCoin} onChange={(event) => setFromCoin(event.target.value as CoinType)} className={inputClass} aria-label="Convert from coin" disabled={disabled}>
            {CURRENCY_ORDER.map((coin) => <option key={coin} value={coin}>{COIN_LABELS[coin]}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-400">To
          <select value={toCoin} onChange={(event) => setToCoin(event.target.value as CoinType)} className={inputClass} aria-label="Convert to coin" disabled={disabled}>
            {CURRENCY_ORDER.map((coin) => <option key={coin} value={coin}>{COIN_LABELS[coin]}</option>)}
          </select>
        </label>
        <button type="button" disabled={disabled || !preview.ok} onClick={runConversion} className="min-h-11 self-end rounded-lg bg-amber-700 px-4 py-2 text-sm font-black text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-35">Convert</button>
      </div>
      <p aria-live="polite" className={`mt-2 text-xs font-bold ${preview.ok ? 'text-emerald-300' : 'text-amber-300'}`}>
        {preview.ok
          ? `${preview.spent.toLocaleString()} ${lower(preview.from)} → ${preview.received.toLocaleString()} ${lower(preview.to)}${preview.leftover > 0 ? ` (${preview.leftover.toLocaleString()} ${lower(preview.from)} stays in the purse)` : ''}`
          : preview.message}
      </p>
    </div>
  </section>;
}

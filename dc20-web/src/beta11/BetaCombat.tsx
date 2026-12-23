import { useState } from 'react';
import { useBeta } from './context';
import CombatView from '../components/views/CombatView';
import Combat from './Combat';
import { useCampaignStore } from '../store/campaignStore';

export default function BetaCombat() {
  const beta = useBeta()!;
  const { selectedCombatId, campaignData } = useCampaignStore();
  const combat = campaignData.combats.find((c) => c.id === selectedCombatId);
  const [quick, show] = useState(Boolean(beta.save.encounter));
  return (
    <div className="flex h-full min-h-0 flex-col">
      <nav
        aria-label="Combat mode"
        className="flex flex-wrap gap-2 border-b border-white/10 px-4 py-2 text-xs font-bold"
      >
        <button
          className={'rounded-lg px-3 py-2 ' + (!quick ? 'theme-primary-button' : 'text-slate-400')}
          aria-pressed={!quick}
          onClick={() => show(false)}
        >
          Saved combats
        </button>
        <button
          className={'rounded-lg px-3 py-2 ' + (quick ? 'theme-primary-button' : 'text-slate-400')}
          aria-pressed={quick}
          onClick={() => show(true)}
        >
          Shared turns & damage {beta.save.encounter ? '· Round ' + beta.save.encounter.round : ''}
        </button>
      </nav>
      <div className={quick ? 'hidden' : 'min-h-0 flex-1 overflow-auto lg:overflow-hidden'}>
        <CombatView />
      </div>
      <div className={quick ? 'beta min-h-0 flex-1 overflow-auto' : 'hidden'}>
        <main>
          <Combat save={beta.save} b={beta.b} update={beta.update} roster={combat} />
        </main>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { CharacterAvatar } from '../components/character/CharacterAvatar';
import { EquipmentTab, MiscTab } from '../components/character/CharacterSheetTabs';
import { useCampaignStore } from '../store/campaignStore';
import type { Character } from '../types/models';
import { useBeta } from './context';
import { fromCharacter, toCharacter } from './bridge';
import { SheetPowerControls } from '../components/views/PowersView';
import { sheetFeatures } from './entries';
import { stats } from './rules';
import Sheet from './Sheet';
import { Article } from './Library';
import { rollD20WithAdjustment } from '../utils/gameUtils';

export default function HeroSheet({
  character,
  onClose,
  onEdit,
  onDelete,
  readOnly = false,
}: {
  character: Character;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  readOnly?: boolean;
}) {
  const beta = useBeta()!;
  const { updateCharacter, campaignData, setCurrentSection } = useCampaignStore();
  const [tab, choose] = useState('Overview');
  const [roll, report] = useState('');
  const h = readOnly ? fromCharacter(character, beta) : character.betaHero!;
  const s = stats(h, beta.b);
  const change = (patch: Partial<Character>) => {
    if (!readOnly) updateCharacter({ ...character, ...patch });
  };
  const catalog = [
    ...beta.equipment,
    ...campaignData.customEquipment,
    ...(character.inventoryItems ?? []).flatMap((i) => (i.itemSnapshot ? [i.itemSnapshot] : [])),
  ];
  const features = sheetFeatures(h, beta.b, beta.items);
  return (
    <div className="character-sheet mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="theme-accent-text text-sm font-bold" onClick={onClose}>
          ← {readOnly ? 'Back to campaign' : 'All characters'}
        </button>
        <div className="flex flex-wrap gap-2">
          {!readOnly && (
            <button
              className="rounded-xl border border-white/10 px-4 py-2 text-sm"
              onClick={() => window.print()}
            >
              Print sheet
            </button>
          )}
          {onEdit && (
            <button className="btn-primary" onClick={onEdit}>
              Edit character
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-slate-900/70 p-5">
        <CharacterAvatar name={h.name} image={h.avatarDataURL} className="w-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="theme-accent-text text-xs font-black uppercase tracking-widest">
            Level {h.level} · {h.ancestry}
          </p>
          <h1 className="break-words text-3xl font-black text-white">{h.name}</h1>
          <p className="text-sm text-slate-300">
            {[h.profession, h.subclass, ...h.paths].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="grid w-full grid-cols-4 gap-2 sm:w-auto">
          {[
            ['HP', s.current('HP') + '/' + s.max.HP],
            ['PD', s.pd],
            ['AD', s.ad],
            ['Save DC', 10 + s.cm + s.prime - s.exhaustion],
          ].map(([k, v]) => (
            <div className="rounded-xl bg-slate-950/70 px-2 py-3 text-center sm:min-w-20" key={k}>
              <p className="theme-accent-text text-[10px] font-black uppercase">{k}</p>
              <b className="text-lg text-white">{v}</b>
            </div>
          ))}
        </div>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Character sheet">
        {['Overview', 'Powers', 'Features', 'Equipment', 'Pets & Summons', 'Notes'].map((x) => (
          <button
            className={
              'rounded-lg px-4 py-3 text-sm font-bold ' +
              (x === tab ? 'theme-primary-button text-white' : 'bg-slate-900/70 text-slate-300')
            }
            key={x}
            aria-pressed={x === tab}
            onClick={() => choose(x)}
          >
            {x}
          </button>
        ))}
      </nav>
      {tab === 'Overview' && (
        <div className="beta">
          <Sheet
            b={beta.b}
            h={h}
            items={beta.items}
            readOnly={readOnly}
            change={(next) => {
              if (!readOnly) updateCharacter(toCharacter(next, beta));
            }}
          />
        </div>
      )}
      {tab === 'Equipment' && (
        <>
          {roll && <p role="status">{roll}</p>}
          <EquipmentTab
            character={character}
            readOnly={readOnly}
            equipmentCatalog={catalog}
            medicineModifier={h.scores.Intelligence + 2 * (h.skills.Survival ?? 0) - s.exhaustion}
            onChange={change}
            onRoll={(label, modifier) =>
              report(
                label +
                  ' · ' +
                  (rollD20WithAdjustment(-s.disAdvantage('Intelligence', 'Survival')).chosen + modifier),
              )
            }
          />
        </>
      )}
      {tab === 'Pets & Summons' && (
        <MiscTab character={character} knownSpells={character.spells} readOnly={readOnly} onChange={change} />
      )}
      {tab === 'Powers' && (
        <div className="beta">
          <section className="panel">
            <div className="titlebar">
              <h2>Known powers</h2>
              {!readOnly && (
                <button onClick={() => setCurrentSection('Spells & Maneuvers')}>Open spells & maneuvers</button>
              )}
            </div>
            {!h.spells.length && !h.maneuvers.length && <p>No powers selected.</p>}
            {beta.items
              .filter((e) =>
                e.category === 'Spells'
                  ? h.spells.includes(e.title)
                  : e.category === 'Maneuvers' && h.maneuvers.includes(e.title),
              )
              .map((e) => (
                <details key={e.title}>
                  <summary>
                    {e.title} · {e.group}
                  </summary>
                  <Article item={e} />
                  {!readOnly && (
                    <SheetPowerControls
                      character={character}
                      name={e.title}
                      kind={e.category === 'Spells' ? 'Spell' : 'Maneuver'}
                      onChange={updateCharacter}
                    />
                  )}
                </details>
              ))}
            {h.vault?.map((v) => (
              <details key={v.id}>
                <summary>{v.name} · GM Vault</summary>
                <p>{v.spell?.description ?? v.maneuver?.description ?? v.description}</p>
              </details>
            ))}
          </section>
        </div>
      )}
      {tab === 'Features' && (
        <div className="beta">
          <section className="panel">
            <h2>{h.profession} features</h2>
            <p>{[...h.traits, ...h.talents, ...h.boons].filter(Boolean).join(' · ')}</p>
            {features.map((e, i) => (
              <details key={i}>
                <summary>
                  {e.title} · {e.level && !e.subclass ? 'Level ' + e.level + ' · ' : ''}p. {e.page}
                </summary>
                <Article item={e} />
              </details>
            ))}
          </section>
        </div>
      )}
      {tab === 'Notes' && (
        <div className="beta">
          <section className="panel">
            <h2>Background</h2>
            <p>{h.background}</p>
            <label>
              Character notes
              <textarea
                rows={12}
                readOnly={readOnly}
                value={h.notes}
                onChange={(e) => updateCharacter(toCharacter({ ...h, notes: e.target.value }, beta))}
              />
            </label>
            {onDelete && <button onClick={onDelete}>Delete 0.11 character</button>}
          </section>
        </div>
      )}
    </div>
  );
}

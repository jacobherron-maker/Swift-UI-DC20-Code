import { useBeta } from '../../beta11/context';
import { Builder } from '../../beta11/Builder';
import { blank,convert,type Hero } from '../../beta11/rules';
import { toCharacter } from '../../beta11/bridge';
import HeroSheet from '../../beta11/HeroSheet';
import React, { useEffect, useMemo, useState } from 'react';
import { usePartyCampaigns } from '../../cloud/PartyCampaignContext';
import { useCampaignStore } from '../../store/campaignStore';
import CharacterBuilderView from './CharacterBuilderView';
import CharacterSheet from './CharacterSheet';
import { CharacterAvatar } from '../character/CharacterAvatar';
import type { ContentFocusRequest } from '../../navigation/appNavigation';

/* Navigation requests intentionally synchronize this view's local mode and selection. */
/* oxlint-disable react/set-state-in-effect, react-hooks/exhaustive-deps */

const CharactersView: React.FC<{ onNavigate?: () => void; focusRequest?: ContentFocusRequest | null; onFocusHandled?: () => void }> = ({ onNavigate, focusRequest, onFocusHandled }) => {
  const beta=useBeta();
  const [draft,setDraft]=useState<Hero>();
  const [newHero,resetHero]=useState(blank);
  const { characters, addCharacter, deleteCharacter, selectCharacter, selectedCharacterId, updateCharacter } = useCampaignStore();
  const campaigns = useCampaignStore(({ campaignData }) => campaignData.campaigns);
  const { publishCharacter } = usePartyCampaigns();
  const [mode, setMode] = useState<'list' | 'builder' | 'sheet'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const remove = (id:string,name:string)=>{
    if(beta?.save.encounter?.order.some(slot=>slot.team==='PC' && slot.members.includes(id)))return alert('End this character’s shared-turn encounter before removing them.');
    if(confirm('Delete '+name+'?')) {deleteCharacter(id);setMode('list')}
  };
  const navigate = (nextMode: 'list' | 'builder' | 'sheet') => {
    if(nextMode!=='builder'){setDraft(undefined);if(beta)resetHero(blank())}
    setMode(nextMode);
    requestAnimationFrame(() => onNavigate?.());
  };

  const selectedCharacter = useMemo(
    () => characters.find((c) => c.id === selectedCharacterId) || null,
    [characters, selectedCharacterId]
  );

  const filteredCharacters = useMemo(
    () =>
      characters.filter((c) =>
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.class.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.ancestry.toLowerCase().includes(searchTerm.toLowerCase())
      ),
    [characters, searchTerm]
  );
  const selectedPartyLinks = useMemo(() => selectedCharacter ? campaigns.flatMap((campaign) => campaign.party?.characterId === selectedCharacter.id ? [{ campaign, link: campaign.party }] : []) : [], [campaigns, selectedCharacter]);

  useEffect(() => {
    if (focusRequest?.kind !== 'character') return;
    if (focusRequest.id && characters.some(({ id }) => id === focusRequest.id)) {
      selectCharacter(focusRequest.id);
      navigate('sheet');
    } else {
      selectCharacter(null);
      setDraft(undefined);
      navigate('builder');
    }
    onFocusHandled?.();
  }, [characters, focusRequest, onFocusHandled, selectCharacter]);

  useEffect(() => {
    if (!selectedCharacter || selectedPartyLinks.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const { link } of selectedPartyLinks) void publishCharacter(link.partyId, link.role, selectedCharacter);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [publishCharacter, selectedCharacter, selectedPartyLinks]);

  if(beta && mode==='builder'){
    const initial=draft ?? selectedCharacter?.betaHero ?? newHero;
    return <div className="beta character-builder"><main>
      <Builder key={draft?.id??selectedCharacter?.id??'new'} initial={initial} b={beta.b} items={beta.items} copy={Boolean(draft?.origin)}
        cancel={()=>navigate(selectedCharacter?'sheet':'list')}
        save={h=>{
          const character=toCharacter(h,beta);
          selectCharacter(h.id);
          if(characters.some(c=>c.id===h.id))updateCharacter(character);
          else addCharacter(character);
          navigate('sheet');
        }}/>
    </main></div>;
  }
  if(beta && mode==='sheet' && selectedCharacter?.betaHero){
    return <HeroSheet key={selectedCharacter.id} character={selectedCharacter} onClose={()=>navigate('list')} onEdit={()=>navigate('builder')} onDelete={()=>remove(selectedCharacter.id,selectedCharacter.name)}/>;
  }
  if (mode === 'builder') {
    return (
      <CharacterBuilderView
        character={selectedCharacter}
        onCompleted={() => navigate('sheet')}
        onCancel={() => navigate('list')}
      />
    );
  }

  if (mode === 'sheet' && selectedCharacter) {
    return (
      <CharacterSheet
        character={selectedCharacter}
        onClose={() => navigate('list')}
        onEdit={() => navigate('builder')}
        onCharacterChange={updateCharacter}
        partyCampaignNames={selectedPartyLinks.map(({ campaign }) => campaign.name)}
      />
    );
  }

  // List view
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
        <h1 className="bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-3xl font-bold text-transparent sm:text-4xl">
          Characters
        </h1>
        <button
          onClick={() => {
            selectCharacter(null);
            navigate('builder');
          }}
          className="min-h-11 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 px-4 py-3 font-semibold text-white transition hover:from-purple-700 hover:to-pink-700 sm:px-6"
        >
          + New Character
        </button>
      </div>

      {beta && <details className="mb-6 rounded-2xl border border-violet-400/25 bg-violet-500/10 p-4" open={!characters.length && !!beta.legacy.length}>
        <summary className="cursor-pointer font-black text-violet-200">Bring a character from 0.10.5 · {beta.legacy.length} available</summary>
        <p className="my-3 text-sm text-slate-300">Review and save a separate 0.11 copy. Your original stays in 0.10.5.</p>
        {!beta.legacy.length && <p className="text-sm text-slate-400">Create a character or restore your older backup in 0.10.5 first.</p>}
        {beta.legacy.map(old=><div key={old.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 py-3">
          <div><b>{old.name}</b><p className="text-sm text-slate-400">Level {old.level} · {old.ancestry} {old.class}</p></div>
          <button className="btn-primary" onClick={()=>{selectCharacter(null);setDraft(convert(old,beta.b));navigate('builder')}}>
            {beta.save.heroes.some(h=>h.origin?.id===old.id)?'Review another copy':'Review conversion'}
          </button></div>)}
      </details>}
      {/* Search */}
      <div className="mb-8">
        <input
          type="text"
          placeholder="Search characters by name, class, or ancestry..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-4 py-3 bg-slate-800 text-white rounded-lg border border-slate-700 focus:border-purple-500 focus:outline-none"
        />
      </div>

      {/* Characters Grid */}
      {filteredCharacters.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-slate-400 text-lg mb-6">
            {characters.length === 0
              ? "No characters yet. Create your first character to begin!"
              : "No characters match your search."}
          </p>
          {characters.length === 0 && (
            <button
              onClick={() => {
                selectCharacter(null);
                navigate('builder');
              }}
              className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-semibold hover:from-purple-700 hover:to-pink-700 transition"
            >
              Create First Character
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCharacters.map((character) => (
            <div
              key={character.id}
              className={`cursor-pointer rounded-lg border-2 bg-gradient-to-br from-slate-800 to-slate-900 p-4 transition sm:p-6 md:hover:scale-[1.02] ${
                selectedCharacterId === character.id
                  ? 'border-purple-500 ring-2 ring-purple-500'
                  : 'border-slate-700 hover:border-purple-500'
              }`}
              onClick={() => {
                selectCharacter(character.id);
                navigate('sheet');
              }}
            >
              <div className="mb-4 flex items-center gap-4">
                <CharacterAvatar image={character.avatarDataURL} name={character.name} className="w-20 shrink-0" />
                <div className="min-w-0">
                  <h3 className="break-words text-2xl font-bold text-purple-400">{character.name}</h3>
                  <p className="text-slate-400 text-sm">
                    Level {character.level} {character.class}
                  </p>
                </div>
              </div>

              <div className="space-y-2 mb-4 text-sm text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Ancestry:</span>
                  <span className="font-semibold">{character.ancestry}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">HP:</span>
                  <span className={character.healthPoints < character.maxHealthPoints / 2 ? 'text-red-400' : 'text-green-400'}>
                    {character.healthPoints}/{character.maxHealthPoints}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Defenses:</span>
                  <span className="text-blue-400 font-semibold">PD {character.physicalDefense} • AD {character.arcaneDefense}</span>
                </div>
              </div>

              {/* Attributes Summary */}
              <div className="bg-slate-700/50 rounded p-3 mb-4">
                <div className="text-xs text-slate-400 mb-2 font-semibold">Attributes</div>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  {(['Might', 'Agility', 'Charisma', 'Intelligence'] as const).map((attribute) => (
                    <div key={attribute} className="bg-slate-600 rounded p-2 text-center">
                      <div className="text-slate-400">{attribute.slice(0, 3).toUpperCase()}</div>
                      <div className="font-bold text-purple-300">{character.attributes[attribute].modifier >= 0 ? '+' : ''}{character.attributes[attribute].modifier}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    selectCharacter(character.id);
                    navigate('sheet');
                  }}
                  className="flex-1 px-3 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 transition text-sm font-semibold"
                >
                  View
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(character.id,character.name);
                  }}
                  className="px-3 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition text-sm font-semibold"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CharactersView;

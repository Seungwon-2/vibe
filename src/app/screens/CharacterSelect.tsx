import { useState, type CSSProperties } from 'react';
import { moveGridFocus } from '../keyboardNavigation';
import { CharacterAbilityIcon } from '../components/CharacterAbilityIcon';
import { CharacterPreview } from '../components/CharacterPreview';
import { CHARACTERS } from '../../game/characters/characterCatalog';
import { getCharacterPassive } from '../../game/characters/characterAbilities';
import type { CharacterId } from '../../game/characters/characterTypes';
import { getCharacterSelectFaceUrl, upcomingCharacterSilhouettes } from './characterSelectArt';
import './CharacterSelect.css';

const SELECTOR_CHARACTERS = CHARACTERS.filter((character) => character.available);
const upcomingSlots = upcomingCharacterSilhouettes.filter(({ id }) => !CHARACTERS.some((character) => character.id === id));
const EMPTY_SLOTS = Array.from({ length: Math.max(0, 15 - SELECTOR_CHARACTERS.length) }, (_, index) => upcomingSlots[index]?.url);
const COMPACT_NAMES: Partial<Record<CharacterId, string>> = {
  'player-default': '린',
  'hanayo-hiyori': '히요리',
  'tokino-mary': '메리',
  'goth-student': '토아',
  'cogane-rang': '랑',
};

export type CharacterSelectProps = {
  selectedCharacterId: CharacterId;
  onConfirm(characterId: CharacterId): void;
  onBack(): void;
  onShop?(): void;
};

export function CharacterSelect({ selectedCharacterId, onConfirm, onBack, onShop }: CharacterSelectProps): React.JSX.Element {
  const [candidateId, setCandidateId] = useState(selectedCharacterId);
  const selected = SELECTOR_CHARACTERS.find(({ id }) => id === candidateId) ?? SELECTOR_CHARACTERS[0];
  const passive = selected ? getCharacterPassive(selected.id) : null;

  return (
    <main className="selection-screen selector-shell--grid">
      <section className="selection-panel selector-grid-panel" aria-labelledby="character-select-title">
        <h1 id="character-select-title">누구와 달려볼까요?</h1>
        <div className="selector-grid-layout">
          <div className="selector-grid-list">
            <div className="selector-grid-roster" role="group" aria-label="플레이할 캐릭터"
              onKeyDown={(event) => moveGridFocus(event, 5)}>
              {SELECTOR_CHARACTERS.map((character) => {
                const picked = selected?.id === character.id;
                return (
                  <button className="selector-grid-card" data-grid-slot type="button" key={character.id}
                    style={{ '--character-accent': character.accentColor } as CSSProperties}
                    aria-label={character.displayName} aria-pressed={picked} onClick={() => setCandidateId(character.id)}>
                    <span className="selector-grid-card-art">
                      <img src={getCharacterSelectFaceUrl(character)} alt="" draggable={false} />
                      {picked && <span className="selector-grid-picked" aria-hidden="true">선택됨</span>}
                    </span>
                    <span className="selector-grid-name">
                      <span className="selector-grid-name-full">{character.displayName}</span>
                      <span className="selector-grid-name-compact">{COMPACT_NAMES[character.id] ?? character.displayName}</span>
                    </span>
                  </button>
                );
              })}
              {EMPTY_SLOTS.map((url, index) => (
                <span className="selector-grid-empty" data-grid-slot aria-hidden="true" key={`empty-${index}`}>
                  <span className="selector-grid-card-art">
                    {url && <img className="selector-grid-silhouette" src={url} alt="" draggable={false} />}
                  </span>
                  <span className="selector-grid-name">???</span>
                </span>
              ))}
            </div>
            <footer className="selector-grid-navigation">
              <button type="button" onClick={onBack}>← 타이틀로</button>
              {onShop && <button type="button" onClick={onShop}>코인 상점</button>}
            </footer>
          </div>

          <section className="selector-grid-detail" aria-labelledby="selector-detail-name">
            {selected && <div className="selector-grid-preview"
              style={{ '--character-accent': selected.accentColor } as CSSProperties}>
              <span className="selector-grid-preview-stars" aria-hidden="true" />
              <CharacterPreview key={selected.id} character={selected} selected animation="victory"
                loop={false} playbackRate={0.8} />
            </div>}
            <h2 id="selector-detail-name">{selected?.displayName ?? '선택 가능한 캐릭터가 없습니다'}</h2>
            {selected && passive && <div className="selector-grid-passive">
              {passive.icon && <CharacterAbilityIcon icon={passive.icon} accentColor={selected.accentColor} size={40} />}
              <div>
                <strong>{passive.name}</strong>
                <p>{passive.effectLabel}</p>
              </div>
            </div>}
            <button className="selector-grid-start" type="button" disabled={!selected}
              onClick={() => { if (selected) onConfirm(selected.id); }}>
              달리기 시작 <span aria-hidden="true">▶</span>
            </button>
          </section>
        </div>
        <span className="sr-only" aria-live="polite">{selected ? `${selected.displayName} 선택됨` : ''}</span>
      </section>
    </main>
  );
}

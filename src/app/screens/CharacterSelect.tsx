import { useState, type CSSProperties } from 'react';
import { moveGridFocus } from '../keyboardNavigation';
import { CharacterAbilityIcon } from '../components/CharacterAbilityIcon';
import { CharacterPreview } from '../components/CharacterPreview';
import { CHARACTERS } from '../../game/characters/characterCatalog';
import { getCharacterPassive } from '../../game/characters/characterAbilities';
import { getSquadPassive } from '../../game/squad/squadPassives';
import type { CharacterId } from '../../game/characters/characterTypes';
import type { PlayerProfile } from '../../services/PlayerProfile';
import { getCharacterSelectFaceUrl, upcomingCharacterSilhouettes } from './characterSelectArt';
import './CharacterSelect.css';

const SELECTOR_ORDER: readonly CharacterId[] = [
  'player-default', 'hanayo-hiyori', 'tokino-mary', 'goth-student', 'cogane-rang',
];
const SELECTOR_CHARACTERS = [...CHARACTERS].sort((left, right) => {
  const leftOrder = SELECTOR_ORDER.indexOf(left.id);
  const rightOrder = SELECTOR_ORDER.indexOf(right.id);
  return (leftOrder < 0 ? Number.MAX_SAFE_INTEGER : leftOrder)
    - (rightOrder < 0 ? Number.MAX_SAFE_INTEGER : rightOrder);
});
const upcomingSlots = upcomingCharacterSilhouettes.filter(({ id }) => !CHARACTERS.some((character) => character.id === id));
const EMPTY_SLOTS = Array.from({ length: Math.max(0, 15 - SELECTOR_CHARACTERS.length) }, (_, index) => upcomingSlots[index]?.url);
const COMPACT_NAMES: Partial<Record<CharacterId, string>> = {
  'player-default': '린',
  'hanayo-hiyori': '히요리',
  'tokino-mary': '메리',
  'goth-student': '토아',
  'cogane-rang': '랑',
};
const UNLOCK_STAGES: Partial<Record<CharacterId, string>> = {
  'goth-student': '수정 광산',
  'cogane-rang': '구름 위 하늘길',
};

export type CharacterSelectProps = {
  selectedCharacterId: CharacterId;
  profile?: PlayerProfile;
  onConfirm(characterId: CharacterId): void;
  onBack(): void;
  onShop?(): void;
  /** 'squad' shows Clone March passives and wording; the runner flow stays the default. */
  variant?: 'runner' | 'squad';
};

export function CharacterSelect({ selectedCharacterId, profile, onConfirm, onBack, onShop, variant = 'runner' }: CharacterSelectProps): React.JSX.Element {
  const [candidateId, setCandidateId] = useState(selectedCharacterId);
  const selectable = SELECTOR_CHARACTERS.filter((character) => character.available &&
    (!profile || profile.unlockedCharacterIds.includes(character.id)));
  const selected = selectable.find(({ id }) => id === candidateId) ?? selectable[0];
  const squad = variant === 'squad';
  const passive = selected ? (squad ? getSquadPassive(selected.id) : getCharacterPassive(selected.id)) : null;

  return (
    <main className="selection-screen selector-shell--grid">
      <section className="selection-panel selector-grid-panel" aria-labelledby="character-select-title">
        <h1 id="character-select-title">{squad ? '누구의 분신 부대로 출발할까요?' : '누구와 달려볼까요?'}</h1>
        <div className="selector-grid-layout">
          <div className="selector-grid-list">
            <div className="selector-grid-roster" role="group" aria-label="플레이할 캐릭터"
              onKeyDown={(event) => moveGridFocus(event, 5)}>
              {SELECTOR_CHARACTERS.map((character) => {
                const unlocked = selectable.includes(character);
                const picked = selected?.id === character.id;
                const unlockStage = UNLOCK_STAGES[character.id];
                const status = character.available ? '잠김' : '준비 중';
                const hint = character.available && unlockStage ? `${unlockStage} 완주 후 해금` : undefined;
                return (
                  <button className="selector-grid-card" data-grid-slot type="button" key={character.id}
                    style={{ '--character-accent': character.accentColor } as CSSProperties}
                    aria-label={unlocked ? character.displayName : `${character.displayName} ${status}`}
                    aria-describedby={!unlocked && hint ? `unlock-${character.id}` : undefined}
                    aria-pressed={picked} disabled={!unlocked} onClick={() => setCandidateId(character.id)}>
                    <span className="selector-grid-card-art">
                      <img src={getCharacterSelectFaceUrl(character)} alt="" draggable={false} />
                      {!unlocked && <span className="selector-grid-lock" aria-hidden="true">{status}</span>}
                      {!unlocked && hint && <small id={`unlock-${character.id}`} className="selector-grid-hint">{hint}</small>}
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
              {squad ? '출발하기' : '달리기 시작'} <span aria-hidden="true">▶</span>
            </button>
          </section>
        </div>
        <span className="sr-only" aria-live="polite">{selected ? `${selected.displayName} 선택됨` : ''}</span>
      </section>
    </main>
  );
}

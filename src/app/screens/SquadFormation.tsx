import { useState } from 'react';
import { CHARACTERS } from '../../game/characters/characterCatalog';
import type { CharacterId } from '../../game/characters/characterTypes';
import { SQUAD_HERO_SHORT_NAMES } from '../../game/squad/squadAssets';
import { getLevelUpCost } from '../../game/squad/squadEconomy';
import { getSquadPassive } from '../../game/squad/squadPassives';
import { getSquadSkill } from '../../game/squad/squadSkills';
import type { SquadHeroFormation, SquadLevelUpResult, SquadProgress } from '../../services/SquadProgressStore';
import './SquadFormation.css';

export type SquadFormationProps = {
  progress: SquadProgress;
  stageNumber: number;
  onLevelUp(characterId: CharacterId): SquadLevelUpResult;
  onStart(formation: SquadHeroFormation): void;
  onBack(): void;
};

const HEROES = CHARACTERS.filter(({ available }) => available);
const LEVEL_UP_FAILURES: Readonly<Record<NonNullable<SquadLevelUpResult['reason']>, string>> = {
  'insufficient-coins': '별빛 코인이 부족해요.',
  'insufficient-shards': '영웅 조각이 부족해요.',
  'max-level': '이미 최고 레벨이에요.',
};

const faceUrl = (id: CharacterId) => `/assets/character/selector-art/roster/${id}-face.webp`;

export function SquadFormation({ progress, stageNumber, onLevelUp, onStart, onBack }: SquadFormationProps): React.JSX.Element {
  const [slots, setSlots] = useState<CharacterId[]>(() => [...progress.lastFormation]);
  const [message, setMessage] = useState<string | null>(null);

  function toggle(id: CharacterId): void {
    if (slots.includes(id)) {
      setSlots(slots.filter((slot) => slot !== id));
      setMessage(null);
    } else if (slots.length < 3) {
      setSlots([...slots, id]);
      setMessage(null);
    } else {
      setMessage('이미 3명이 편성되었어요. 먼저 한 명을 빼 주세요.');
    }
  }

  function levelUp(id: CharacterId, displayName: string): void {
    const result = onLevelUp(id);
    setMessage(result.ok ? `${displayName} Lv${result.progress.heroes[id].level} 달성!` : LEVEL_UP_FAILURES[result.reason!]);
  }

  return (
    <main className="progression-screen">
      <section className="progression-panel squad-formation-panel" aria-labelledby="squad-formation-title">
        <p className="eyebrow">스테이지 {stageNumber}</p>
        <h1 id="squad-formation-title">출전할 영웅 3명을 골라 주세요</h1>
        <p className="squad-coins">별빛 코인 {progress.coins.toLocaleString()}</p>
        <ol className="squad-formation-slots" aria-label="편성">
          {[0, 1, 2].map((index) => {
            const id = slots[index];
            return (
              <li key={index} className={id ? 'is-filled' : undefined}>
                {id ? <><img src={faceUrl(id)} alt="" /><span>{SQUAD_HERO_SHORT_NAMES[id]}</span></> : <span>빈 자리</span>}
              </li>
            );
          })}
        </ol>
        <div className="squad-hero-list" role="group" aria-label="영웅">
          {HEROES.map(({ id, displayName, accentColor }) => {
            const hero = progress.heroes[id];
            const cost = getLevelUpCost(hero.level);
            const skill = getSquadSkill(id);
            const passive = getSquadPassive(id);
            const slot = slots.indexOf(id);
            const canLevel = cost !== null && progress.coins >= cost.coins && hero.shards >= cost.shards;
            return (
              <article key={id} className={'squad-hero-card' + (slot >= 0 ? ' is-selected' : '')}
                style={{ '--hero-accent': accentColor } as React.CSSProperties}>
                <button type="button" className="squad-hero-card__pick" aria-pressed={slot >= 0}
                  aria-label={`${displayName} ${slot >= 0 ? '편성 해제' : '편성'}`} onClick={() => toggle(id)}>
                  <img src={faceUrl(id)} alt="" />
                  <strong>{displayName}</strong>
                  <span className="squad-hero-card__level">Lv{hero.level}</span>
                  {slot >= 0 && <span className="squad-hero-card__slot" aria-hidden="true">{slot + 1}</span>}
                </button>
                <dl className="squad-hero-card__info">
                  <div><dt>스킬</dt><dd><b>{skill.name}</b> {skill.description}</dd></div>
                  <div><dt>패시브</dt><dd><b>{passive.name}</b> {passive.effectLabel}</dd></div>
                  <div><dt>조각</dt><dd>{cost ? `조각 ${hero.shards} / ${cost.shards}` : 'MAX'}</dd></div>
                </dl>
                <button type="button" className="squad-hero-card__level-up" disabled={!canLevel}
                  aria-label={`${displayName} 레벨업`} onClick={() => levelUp(id, displayName)}>
                  {cost ? `레벨업 · 코인 ${cost.coins.toLocaleString()}` : 'MAX'}
                </button>
              </article>
            );
          })}
        </div>
        <p className="squad-formation-message" aria-live="polite">{message}</p>
        <div className="stage-select-footer">
          <button className="progression-secondary" type="button" onClick={onBack}>← 스테이지 선택으로</button>
          <button className="progression-primary" type="button" disabled={slots.length !== 3}
            onClick={() => onStart([slots[0], slots[1], slots[2]])}>
            출발하기 ▶
          </button>
        </div>
      </section>
    </main>
  );
}

import { CharacterPreview } from '../components/CharacterPreview';
import { getCharacter } from '../../game/characters/characterCatalog';
import type { CharacterId } from '../../game/characters/characterTypes';
import { SQUAD_HERO_SHORT_NAMES } from '../../game/squad/squadAssets';
import { formatSquadTime } from '../../game/squad/squadFormat';
import { getSquadStage } from '../../game/squad/squadStages';
import type { SquadResult } from '../../game/squad/squadTypes';
import type { SquadSettlement } from '../../services/SquadProgressStore';
import './SquadResultScreen.css';

export type SquadResultScreenProps = {
  result: SquadResult;
  settlement: SquadSettlement;
  onNextStage: (() => void) | null;
  onRetry(): void;
  onChangeFormation(): void;
  onStageSelect(): void;
};

export function SquadResultScreen({
  result, settlement, onNextStage, onRetry, onChangeFormation, onStageSelect,
}: SquadResultScreenProps): React.JSX.Element {
  const character = getCharacter(result.heroes[0]);
  const victory = result.outcome === 'victory';
  const stageNumber = result.stageNumber;
  const { rewards, isNewBest, best, newlyUnlockedStage } = settlement;
  const badge = victory ? (rewards.firstClear ? 'FIRST CLEAR' : isNewBest ? 'NEW BEST' : 'STAGE CLEAR') : 'SQUAD DOWN';
  const shardRewards = Object.entries(rewards.shards) as [CharacterId, number][];
  return (
    <main className="result-shell">
      <section className="result-panel" aria-labelledby="squad-result-title">
        <div className="result-character" style={{ '--character-accent': character.accentColor } as React.CSSProperties}>
          <div className="result-character__stage">
            <span className="result-character__badge" aria-hidden="true">{badge}</span>
            <CharacterPreview character={character} selected={false} playbackRate={0.6}
              animation={victory ? 'victory' : 'gameOver'} />
          </div>
          <ul className="squad-result-heroes" aria-label="출전 영웅">
            {result.heroes.map((id) => (
              <li key={id}>
                <img src={`/assets/character/selector-art/roster/${id}-face.webp`} alt="" />
                <span>{SQUAD_HERO_SHORT_NAMES[id]}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="result-details">
          <p className="eyebrow">CLONE MARCH</p>
          <h1 id="squad-result-title">{victory ? `스테이지 ${stageNumber} 돌파!` : '부대가 전멸했어요'}</h1>
          <p className="result-distance">
            {victory ? <>{result.remainingUnits}<span>명 생존</span></> : <>스테이지 {stageNumber}<span> 실패</span></>}
          </p>
          {victory && isNewBest && <p className="record-feedback" role="status">이 스테이지의 새 최고 기록이에요!</p>}
          <ul className="squad-result-rewards" aria-label="보상">
            <li>별빛 코인 +{rewards.coins.toLocaleString()}</li>
            {shardRewards.map(([id, count]) => <li key={id}>{SQUAD_HERO_SHORT_NAMES[id]} 조각 +{count}</li>)}
            {newlyUnlockedStage !== null && <li className="is-unlock">스테이지 {newlyUnlockedStage} 해금!</li>}
          </ul>
          <dl className="result-stats">
            <div><dt>플레이 시간</dt><dd>{formatSquadTime(result.elapsedMs)}</dd></div>
            <div><dt>쓰러뜨린 그림자</dt><dd>{result.enemiesDefeated.toLocaleString()}</dd></div>
            <div><dt>쓰러뜨린 보스</dt><dd>{result.bossesDefeated} / {getSquadStage(stageNumber).course.bosses.length}</dd></div>
            <div>
              <dt>스테이지 최고 기록</dt>
              <dd>{best ? `${best.remainingUnits}명 · ${formatSquadTime(best.clearTimeMs)}` : '아직 없음'}</dd>
            </div>
          </dl>
          <div className="result-actions">
            {onNextStage && <button className="selector-confirm" type="button" onClick={onNextStage}>다음 스테이지 ▶</button>}
            <button className={onNextStage ? undefined : 'selector-confirm'} type="button" onClick={onRetry}>다시 도전</button>
            <button type="button" onClick={onChangeFormation}>편성 변경</button>
            <button type="button" onClick={onStageSelect}>스테이지 선택</button>
          </div>
        </div>
      </section>
    </main>
  );
}

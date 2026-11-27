import { CharacterPreview } from '../components/CharacterPreview';
import { getCharacter } from '../../game/characters/characterCatalog';
import { formatSquadTime } from '../../game/squad/squadFormat';
import type { SquadResult } from '../../game/squad/squadTypes';
import type { SquadRecordDecision } from '../../services/SquadRecordStore';

export type SquadResultScreenProps = {
  result: SquadResult;
  decision: SquadRecordDecision;
  onRetry(): void;
  onChooseCharacter(): void;
  onModeSelect(): void;
};

export function SquadResultScreen({ result, decision, onRetry, onChooseCharacter, onModeSelect }: SquadResultScreenProps): React.JSX.Element {
  const character = getCharacter(result.characterId);
  const victory = result.outcome === 'victory';
  const badge = victory ? (decision.isNewBest ? 'NEW BEST' : 'STAGE CLEAR') : 'SQUAD DOWN';
  return (
    <main className="result-shell">
      <section className="result-panel" aria-labelledby="squad-result-title">
        <div className="result-character" style={{ '--character-accent': character.accentColor } as React.CSSProperties}>
          <div className="result-character__stage">
            <span className="result-character__badge" aria-hidden="true">{badge}</span>
            <CharacterPreview character={character} selected={false} playbackRate={0.6}
              animation={victory ? 'victory' : 'gameOver'} />
          </div>
          <span className="result-character__name">{character.displayName}</span>
        </div>
        <div className="result-details">
          <p className="eyebrow">CLONE MARCH</p>
          <h1 id="squad-result-title">{victory ? '분신 대행진 돌파!' : '부대가 전멸했어요'}</h1>
          <p className="result-distance">
            {victory ? <>{result.remainingUnits}<span>명 생존</span></> : <>{result.sectionReached}<span>구간에서 멈춤</span></>}
          </p>
          {victory && decision.isNewBest && <p className="record-feedback" role="status">이 캐릭터의 새 최고 기록이에요!</p>}
          <dl className="result-stats">
            <div><dt>플레이 시간</dt><dd>{formatSquadTime(result.elapsedMs)}</dd></div>
            <div><dt>쓰러뜨린 그림자</dt><dd>{result.enemiesDefeated.toLocaleString()}</dd></div>
            <div><dt>쓰러뜨린 보스</dt><dd>{result.bossesDefeated} / 3</dd></div>
            <div>
              <dt>최고 기록</dt>
              <dd>{decision.best ? `${decision.best.remainingUnits}명 · ${formatSquadTime(decision.best.clearTimeMs)}` : '아직 없음'}</dd>
            </div>
          </dl>
          <div className="result-actions">
            <button className="selector-confirm" type="button" onClick={onRetry}>같은 캐릭터로 다시 출발</button>
            <button type="button" onClick={onChooseCharacter}>캐릭터 선택</button>
            <button type="button" onClick={onModeSelect}>모드 선택으로</button>
          </div>
        </div>
      </section>
    </main>
  );
}

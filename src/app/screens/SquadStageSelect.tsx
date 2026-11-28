import { SQUAD_STAGE_COUNT, getSquadStage } from '../../game/squad/squadStages';
import type { SquadProgress } from '../../services/SquadProgressStore';
import './SquadStageSelect.css';

export type SquadStageSelectProps = {
  progress: SquadProgress;
  selectedStage: number;
  onSelect(stageNumber: number): void;
  onNext(): void;
  onBack(): void;
  /** Names where the back button goes: the title screen or the mode select. */
  backLabel?: string;
};

export function SquadStageSelect({
  progress, selectedStage, onSelect, onNext, onBack, backLabel = '← 모드 선택으로',
}: SquadStageSelectProps): React.JSX.Element {
  const stages = Array.from({ length: SQUAD_STAGE_COUNT }, (_, index) => getSquadStage(index + 1));
  return (
    <main className="progression-screen">
      <section className="progression-panel squad-stage-panel" aria-labelledby="squad-stage-title">
        <p className="eyebrow">CLONE MARCH</p>
        <h1 id="squad-stage-title">어느 스테이지로 출발할까요?</h1>
        <p className="squad-coins">별빛 코인 {progress.coins.toLocaleString()}</p>
        <div className="squad-stage-grid" role="group" aria-label="스테이지">
          {stages.map(({ stageNumber, sections }) => {
            const locked = stageNumber > progress.unlockedStage;
            const cleared = progress.clearedStages.includes(stageNumber);
            const best = progress.stageBest[String(stageNumber)];
            const chosen = stageNumber === selectedStage;
            const status = cleared ? (best ? `✓ 최고 ${best.remainingUnits}명` : '✓ 클리어') : locked ? '잠김' : '도전 가능';
            return (
              <button key={stageNumber} type="button" disabled={locked} aria-pressed={chosen}
                className={'squad-stage-option' + (chosen ? ' is-selected' : '') + (cleared ? ' is-cleared' : '')
                  + (sections.length > 1 ? ' is-final' : '')}
                data-biome={sections[0].biomeId} onClick={() => onSelect(stageNumber)}>
                <strong>스테이지 {stageNumber}</strong>
                <span>{sections.length > 1 ? `최종 · ${sections.length}구간` : sections[0].label}</span>
                <span className="squad-stage-option__status">{status}</span>
              </button>
            );
          })}
        </div>
        <div className="stage-select-footer">
          <button className="progression-secondary" type="button" onClick={onBack}>{backLabel}</button>
          <button className="progression-primary" type="button" disabled={selectedStage > progress.unlockedStage} onClick={onNext}>
            편성하기 →
          </button>
        </div>
      </section>
    </main>
  );
}

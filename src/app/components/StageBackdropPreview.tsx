import { getBiomeById, RUNNER_BIOME_ART } from '../../game/visuals/runnerBiomes';
import type { RunnerBiomeId } from '../../game/runner/runnerTypes';

export type StageBackdropPreviewProps = Readonly<{
  biomeId: RunnerBiomeId;
  stageName: string;
}>;

export function StageBackdropPreview({ biomeId, stageName }: StageBackdropPreviewProps): React.JSX.Element {
  const { sky } = getBiomeById(biomeId).palette;

  return (
    <img className={`stage-scene stage-scene--${biomeId}`}
      src={RUNNER_BIOME_ART[biomeId].url} alt={`${stageName} 배경 미리보기`}
      width={640} height={220} style={{ backgroundColor: `#${sky.toString(16).padStart(6, '0')}` }} />
  );
}

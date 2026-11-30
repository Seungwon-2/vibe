import type Phaser from 'phaser';
import { getBiomeById, getBiomeForDistance, type RunnerBiomeDefinition } from '../visuals/runnerBiomes';
import { drawRunnerPit } from '../visuals/runnerCourseObjects';
import { isEndlessGateClearance, RUNNER_CONFIG } from './runnerConfig';
import type { RunnerSnapshot } from './runnerTypes';
import { RUNNER_GROUND_Y, RUNNER_PLAYER_X } from './RunnerPlayer';
import type { PitDefinition } from './pitTypes';
import type { RunnerEngineCheckpoint, RunnerWorldEntityCheckpoint } from './runnerSessionTypes';
import { getStoryStage } from './storyConfig';
import { getStoryPitDefinitions } from './storyPitSchedule';
import { boundsCenter, getCollisionBounds, type CollisionBounds } from './sweptCollision';
import { RUNNER_SPAWN_BUFFER_PIXELS, RUNNER_VIEWPORT } from './runnerViewport';

export type { PitDefinition } from './pitTypes';

type ActivePit = {
  definition: PitDefinition;
  opening: Phaser.GameObjects.Rectangle | null;
  art: Phaser.GameObjects.Graphics;
  resolved: boolean;
  retainArtUntilDestroy: boolean;
};

export type PitFallContactResult = 'fatal' | 'rescued' | 'ignored';

const ZONE_HEIGHT = 4;
const PIT_CONTACT_Y = RUNNER_GROUND_Y - 2;
// Keep the fall inside the dark opening, past the painted edge of each bank.
const PIT_FALL_ART_INSET_PIXELS = 28;
const PIT_SPAWN_LEAD_SECONDS = 1.5;
const MAX_PIT_HALF_WIDTH_METERS = Math.max(RUNNER_CONFIG.widePitWidthMeters, RUNNER_CONFIG.storyWidePitWidthMeters) / 2;
const PIT_SCHEDULE_WINDOW_METERS = 1_000;

export function getPitDefinitions(maxDistanceMeters: number): readonly PitDefinition[] {
  if (!Number.isFinite(maxDistanceMeters) || maxDistanceMeters < RUNNER_CONFIG.firstPitDistanceMeters) {
    return [];
  }
  const pits: PitDefinition[] = [];
  for (let distanceMeters = RUNNER_CONFIG.firstPitDistanceMeters;
    distanceMeters <= maxDistanceMeters;
    distanceMeters += RUNNER_CONFIG.pitSpacingMeters) {
    pits.push({
      id: `pit-${distanceMeters}`,
      distanceMeters,
      widthMeters: RUNNER_CONFIG.pitWidthMeters,
      tutorialWarning: distanceMeters === RUNNER_CONFIG.firstPitDistanceMeters,
    });
  }
  for (let index = 0; ; index += 1) {
    let distanceMeters = RUNNER_CONFIG.endlessWidePitFirstDistanceMeters +
      index * RUNNER_CONFIG.endlessWidePitSpacingMeters;
    if (distanceMeters > maxDistanceMeters) break;
    const conflictsWithNarrowPit = (candidate: number) => pits.some((pit) => Math.abs(
      pit.distanceMeters - candidate,
    ) <= pit.widthMeters / 2 + RUNNER_CONFIG.widePitWidthMeters / 2 +
      RUNNER_CONFIG.pitHazardClearanceMeters);
    while (distanceMeters <= maxDistanceMeters && (
      isEndlessGateClearance(distanceMeters, RUNNER_CONFIG.widePitWidthMeters / 2) ||
      conflictsWithNarrowPit(distanceMeters))) {
      distanceMeters += 25;
    }
    if (distanceMeters <= maxDistanceMeters) {
      pits.push({ id: `wide-pit-${distanceMeters}`, distanceMeters,
        widthMeters: RUNNER_CONFIG.widePitWidthMeters, tutorialWarning: index === 0 });
    }
  }
  return pits;
}

export function isPitClearance(
  distanceMeters: number,
  pit: PitDefinition,
  clearanceMeters: number = RUNNER_CONFIG.pitHazardClearanceMeters,
): boolean {
  return Math.abs(distanceMeters - pit.distanceMeters) <=
    pit.widthMeters / 2 + Math.max(0, clearanceMeters);
}

export class PitSpawner {
  private nextPitIndex = 0;
  private resumeDistanceMeters = -Infinity;
  private scheduledThroughMeters = -Infinity;
  private scheduledPits: readonly PitDefinition[] = [];
  private active: ActivePit[] = [];
  private activeStoryBiome: RunnerBiomeDefinition | null = null;
  private previousDistanceMeters: number | null = null;
  private previousPlayerBounds: CollisionBounds | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: Phaser.Physics.Arcade.Sprite,
    private readonly onPitFall: (pit: PitDefinition) => PitFallContactResult,
  ) {}

  isPlayerFootInPitOpening(footX: number): boolean {
    return this.active.some((pit) => {
      if (!pit.opening) return false;
      const halfWidth = pit.definition.widthMeters / RUNNER_CONFIG.metersPerWorldUnit / 2;
      return footX >= pit.opening.x - halfWidth && footX <= pit.opening.x + halfWidth;
    });
  }

  update(snapshot: RunnerSnapshot): void {
    if (snapshot.phase !== 'running') return;
    const meterPerPixel = RUNNER_CONFIG.metersPerWorldUnit;
    const spawnLeadMeters = (Math.max(RUNNER_VIEWPORT.width - RUNNER_PLAYER_X,
      snapshot.speedUnitsPerSecond * PIT_SPAWN_LEAD_SECONDS) + RUNNER_SPAWN_BUFFER_PIXELS) * meterPerPixel;
    // The approach is measured to the first edge, especially for wide gaps.
    const horizon = snapshot.distanceMeters + spawnLeadMeters + MAX_PIT_HALF_WIDTH_METERS;
    this.activeStoryBiome = snapshot.mode === 'story' && snapshot.storyStageId
      ? getBiomeById(getStoryStage(snapshot.storyStageId).biomeId) : null;
    if (horizon > this.scheduledThroughMeters) {
      const scheduledThrough = horizon + PIT_SCHEDULE_WINDOW_METERS;
      this.scheduledThroughMeters = scheduledThrough;
      this.scheduledPits = snapshot.mode === 'story' && snapshot.storyStageId
        ? getStoryPitDefinitions(snapshot.storyStageId, scheduledThrough, snapshot.storyCourseRevision ?? 1)
        // Include future narrow gaps that can shift a wide gap before freezing this prefix.
        : getPitDefinitions(scheduledThrough + RUNNER_CONFIG.pitHazardClearanceMeters +
          MAX_PIT_HALF_WIDTH_METERS + RUNNER_CONFIG.pitWidthMeters / 2)
          .filter(({ distanceMeters }) => distanceMeters <= scheduledThrough)
          .sort((left, right) => left.distanceMeters - right.distanceMeters);
    }
    const previousDistanceMeters = this.previousDistanceMeters ?? snapshot.distanceMeters;
    while (this.nextPitIndex < this.scheduledPits.length) {
      const pit = this.scheduledPits[this.nextPitIndex];
      if (pit.distanceMeters > horizon) break;
      this.nextPitIndex += 1;
      const halfWidth = pit.widthMeters / 2;
      if (pit.distanceMeters + halfWidth < previousDistanceMeters ||
          pit.distanceMeters - halfWidth <= this.resumeDistanceMeters ||
          this.active.some(({ definition }) => definition.id === pit.id)) continue;
      this.spawn(pit);
    }

    const playerBounds = getCollisionBounds(this.player, 20, 38);
    const previousPlayerBounds = this.previousPlayerBounds ?? playerBounds;
    const currentFootX = boundsCenter(playerBounds).x;
    const previousFootX = boundsCenter(previousPlayerBounds).x;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const reachedPitFloor = playerBounds.bottom >= PIT_CONTACT_Y && body.velocity.y >= 0;
    // The horizontal sweep counts only after the feet reach the opening height.
    const floorProgress = reachedPitFloor && previousPlayerBounds.bottom < PIT_CONTACT_Y
      ? (PIT_CONTACT_Y - previousPlayerBounds.bottom) / (playerBounds.bottom - previousPlayerBounds.bottom)
      : 0;
    for (const pit of [...this.active]) {
      if (pit.resolved && pit.retainArtUntilDestroy) continue;
      if (pit.resolved) {
        this.remove(pit);
        continue;
      }
      if (!pit.opening) continue;
      const x = this.screenX(pit.definition.distanceMeters, snapshot.distanceMeters);
      pit.opening.setPosition(x, RUNNER_GROUND_Y - 1);
      pit.art.setPosition(x, RUNNER_GROUND_Y);
      const previousOpeningX = this.screenX(pit.definition.distanceMeters, previousDistanceMeters);
      const relativeStart = previousOpeningX - previousFootX;
      const relativeEnd = x - currentFootX;
      const relativeAtFloor = relativeStart + (relativeEnd - relativeStart) * floorProgress;
      const halfWidth = pit.definition.widthMeters / meterPerPixel / 2;
      const crossedOpeningAtFloor = reachedPitFloor &&
        Math.min(relativeAtFloor, relativeEnd) <= halfWidth &&
        Math.max(relativeAtFloor, relativeEnd) >= -halfWidth;
      if (crossedOpeningAtFloor) {
        // A long frame can scroll the entire opening past the feet before the
        // renderer shows the fall. Retain the gap at the point of the fall.
        const fallArtX = Math.abs(relativeEnd) <= halfWidth ? x
          : currentFootX + Math.sign(relativeEnd) * Math.max(0, halfWidth - PIT_FALL_ART_INSET_PIXELS);
        this.resolveContact(pit, x, fallArtX);
      } else if (x + halfWidth < -24) {
        this.remove(pit);
      }
    }
    this.previousDistanceMeters = snapshot.distanceMeters;
    this.previousPlayerBounds = playerBounds;
  }

  destroy(): void {
    for (const pit of [...this.active]) this.remove(pit);
  }

  private screenX(atMeters: number, currentMeters: number): number {
    return RUNNER_PLAYER_X + (atMeters - currentMeters) / RUNNER_CONFIG.metersPerWorldUnit;
  }

  createCheckpoint(): Pick<RunnerEngineCheckpoint, 'pitCursor'> & {
    entities: readonly Extract<RunnerWorldEntityCheckpoint, { kind: 'pit' }>[];
  } {
    return {
      pitCursor: this.nextPitIndex,
      entities: this.active.map((pit) => ({ kind: 'pit', id: pit.definition.id,
        distanceMeters: pit.definition.distanceMeters, definition: pit.definition,
        resolved: pit.resolved, retainArtUntilDestroy: pit.retainArtUntilDestroy })),
    };
  }

  canRestoreCheckpoint(
    checkpoint: ReturnType<PitSpawner['createCheckpoint']>, snapshot: RunnerSnapshot,
  ): boolean {
    if (!Number.isSafeInteger(checkpoint.pitCursor) || checkpoint.pitCursor < 0 ||
      !Array.isArray(checkpoint.entities) ||
      checkpoint.entities.some((pit) => !pit || pit.kind !== 'pit' ||
        typeof pit.id !== 'string' || pit.id !== pit.definition?.id ||
        pit.distanceMeters !== pit.definition?.distanceMeters ||
        !Number.isFinite(pit.distanceMeters) || !Number.isFinite(pit.definition?.widthMeters) ||
        pit.definition.widthMeters <= 0 || typeof pit.definition.tutorialWarning !== 'boolean' ||
        typeof pit.resolved !== 'boolean' || typeof pit.retainArtUntilDestroy !== 'boolean' ||
        (pit.retainArtUntilDestroy && !pit.resolved)) ||
      new Set(checkpoint.entities.map((pit) => pit.id)).size !== checkpoint.entities.length) return false;
    return snapshot.phase === 'paused';
  }

  restoreCheckpoint(checkpoint: ReturnType<PitSpawner['createCheckpoint']>, snapshot: RunnerSnapshot): boolean {
    if (!this.canRestoreCheckpoint(checkpoint, snapshot)) return false;
    // Old saves counted a list grouped by pit width. Recover by position and saved IDs.
    this.nextPitIndex = 0;
    this.resumeDistanceMeters = snapshot.distanceMeters;
    this.scheduledThroughMeters = -Infinity;
    this.activeStoryBiome = snapshot.mode === 'story' && snapshot.storyStageId
      ? getBiomeById(getStoryStage(snapshot.storyStageId).biomeId) : null;
    for (const pit of checkpoint.entities) {
      const restored = this.spawn(pit.definition);
      restored.resolved = pit.resolved;
      restored.retainArtUntilDestroy = pit.retainArtUntilDestroy;
      const x = this.screenX(pit.definition.distanceMeters, snapshot.distanceMeters);
      restored.opening?.setPosition(x, RUNNER_GROUND_Y - 1);
      restored.art.setPosition(x, RUNNER_GROUND_Y);
      if (pit.resolved) this.removeOpening(restored);
    }
    this.previousDistanceMeters = snapshot.distanceMeters;
    this.previousPlayerBounds = getCollisionBounds(this.player, 20, 38);
    return true;
  }

  private spawn(definition: PitDefinition): ActivePit {
    const width = definition.widthMeters / RUNNER_CONFIG.metersPerWorldUnit;
    const opening = this.scene.add.rectangle(0, RUNNER_GROUND_Y - 1, width, ZONE_HEIGHT, 0xffffff, 0)
      .setOrigin(0.5);

    const biome = this.activeStoryBiome ?? getBiomeForDistance(definition.distanceMeters);
    const art = this.scene.add.graphics().setDepth(-1);
    const pitDepth = RUNNER_VIEWPORT.height - RUNNER_GROUND_Y;
    drawRunnerPit(art, width, biome, pitDepth);

    const active: ActivePit = {
      definition, opening, art, resolved: false, retainArtUntilDestroy: false,
    };
    this.active.push(active);
    return active;
  }

  private resolveContact(pit: ActivePit, artX: number, fallArtX: number): void {
    pit.resolved = true;
    this.removeOpening(pit);
    const result = this.onPitFall(pit.definition);
    if (result === 'fatal') {
      if (fallArtX !== artX) pit.art.setPosition(fallArtX, RUNNER_GROUND_Y);
      pit.retainArtUntilDestroy = true;
      return;
    }
    this.remove(pit);
  }

  private removeOpening(pit: ActivePit): void {
    pit.opening?.destroy();
    pit.opening = null;
  }

  private remove(pit: ActivePit): void {
    this.active = this.active.filter((item) => item !== pit);
    this.removeOpening(pit);
    pit.art.destroy();
  }
}

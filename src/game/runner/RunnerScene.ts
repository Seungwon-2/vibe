import Phaser from 'phaser';
import { getCharacter } from '../characters/characterCatalog';
import { getCharacterDetailAnimations } from '../characters/characterDetailMotion';
import type { CharacterId } from '../characters/characterTypes';
import { advanceRunner, beginRunnerSlide, collectPickup, createRunnerSnapshot, pauseRunner, resumeRunner, startRunner } from './RunnerSimulation';
import { RunnerPlayer, RUNNER_GROUND_Y, RUNNER_PLAYER_X } from './RunnerPlayer';
import type { RunnerInputBridge } from './RunnerInput';
import type { RunnerGateId, RunnerMode, RunnerResult, RunnerSnapshot, RunnerVisualMode, StoryStageId } from './runnerTypes';
import { RUNNER_CONFIG } from './runnerConfig';
import { ObstacleSpawner } from './ObstacleSpawner';
import { tryResolveHazardHit, tryResolvePitFall } from './CollisionSystem';
import { CollectibleSpawner, type PickupDefinition } from './CollectibleSpawner';
import { RunnerEventEmitter } from './runnerEvents';
import type { RunnerEvent } from './runnerEvents';
import { browserPersonalBestStore } from '../../services/PersonalBestStore';
import type { RunnerFinishOutcome } from './runnerTypes';
import { RunnerBackdrop } from '../visuals/RunnerBackdrop';
import { RUNNER_BIOME_ART } from '../visuals/runnerBiomes';
import { getStoryStage } from './storyConfig';
import { drawHiyoriGuard } from '../visuals/hiyoriGuardArt';
import { getHurtAnimationFrames } from './hurtAnimation';
import { PitSpawner } from './PitSpawner';
import type { PitFallContactResult } from './PitSpawner';
import { RunnerTrailEffect } from './RunnerTrailEffect';
import { getDoubleJumpAnimationFrames, getRunnerAnimationPlayback, usesSlideTransitions } from './runnerAnimationConfig';
import { getRunnerCameraFrame, RUNNER_VIEWPORT } from './runnerViewport';
import { RunnerDetailMotion } from './runnerDetailMotion';
import type { RunnerActiveSession, RunnerEngineCheckpoint, RunnerWorldEntityCheckpoint } from './runnerSessionTypes';

const RESAMPLED_DETAIL_CHARACTERS = new Set<CharacterId>(['goth-student', 'hanayo-hiyori']);

export class RunnerScene extends Phaser.Scene {
  private visualMode: RunnerVisualMode = 'calm';
  private inputBridge!: RunnerInputBridge;
  private player!: RunnerPlayer;
  private snapshot!: RunnerSnapshot;
  private mode!: RunnerMode;
  private countdownRemainingMs = RUNNER_CONFIG.countdownMs;
  private countdownValue: 0 | 1 | 2 | 3 = 3;
  private eventEmitter!: RunnerEventEmitter;
  private heldKeyboardActions = new Set<string>();
  private spawner!: ObstacleSpawner;
  private collectibles!: CollectibleSpawner;
  private backdrop!: RunnerBackdrop;
  private passiveEffectArt!: Phaser.GameObjects.Graphics;
  private readonly motionPreference = typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  private trailEffect!: RunnerTrailEffect;
  private detailMotion?: RunnerDetailMotion;
  private pits!: PitSpawner;
  private finishEmitted = false;
  private terminalFinishedAtIso: string | null = null;
  private finishPending = false;
  private storyFinishTimer: Phaser.Time.TimerEvent | null = null;
  private pitFallCinematicActive = false;
  private pendingPitFinish: { state: RunnerSnapshot; result: RunnerResult } | null = null;
  private pitFallTween: Phaser.Tweens.Tween | null = null;
  private pitFinishTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super({ key: 'RunnerScene' });
  }

  preload(): void {
    const storyStageId = this.registry.get('storyStageId') as StoryStageId | null | undefined;
    const stageArtwork = storyStageId
      ? [RUNNER_BIOME_ART[getStoryStage(storyStageId).biomeId]]
      : Object.values(RUNNER_BIOME_ART);
    for (const { key, url } of stageArtwork) this.load.image(key, url);
    const character = getCharacter(this.registry.get('characterId') as CharacterId);
    const qualityFrames = new Map(character.qualityAnimations.run.map((frame) => [frame.textureKey, frame.url]));
    for (const frames of Object.values(character.qualityAnimations)) {
      for (const frame of frames) qualityFrames.set(frame.textureKey, frame.url);
    }
    for (const [textureKey, url] of qualityFrames) this.load.image(textureKey, url);
    const useResampledArt = RESAMPLED_DETAIL_CHARACTERS.has(character.id);
    for (const frames of Object.values(getCharacterDetailAnimations(character.id))) {
      for (const { textureKey, url } of frames) {
        const gameplayUrl = useResampledArt ? url.replace('/detail/', '/detail-gameplay/').replace(/\.png$/, '.webp') : url;
        this.load.image(textureKey, gameplayUrl);
      }
    }
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.handleLoadError, this);
  }

  create(): void {
    const view = getRunnerCameraFrame(this.scale.width / RUNNER_VIEWPORT.width);
    this.cameras.main.setZoom(view.zoom);
    this.cameras.main.setScroll(view.scrollX, view.scrollY);
    const characterId = this.registry.get('characterId') as CharacterId;
    const character = getCharacter(characterId);
    this.inputBridge = this.registry.get('inputBridge') as RunnerInputBridge;
    this.eventEmitter = new RunnerEventEmitter({
      onSnapshot: this.registry.get('onSnapshot') as (snapshot: RunnerSnapshot) => void,
      onFinished: this.registry.get('onFinished') as (result: RunnerResult, outcome: RunnerFinishOutcome) => void,
      onEvent: this.registry.get('onEvent') as ((event: RunnerEvent) => void) | undefined,
    });
    const initialSession = this.registry.get('initialRunnerSession') as RunnerActiveSession | null;
    this.mode = initialSession?.mode ?? this.registry.get('runnerMode') as RunnerMode;
    this.snapshot = initialSession?.snapshot ?? createRunnerSnapshot(characterId, new Date(), {
      mode: this.mode,
      storyStageId: this.registry.get('storyStageId') as StoryStageId | null,
    });
    this.visualMode = this.registry.get('runnerVisualMode') === 'standard' ? 'standard' : 'calm';
    this.backdrop = new RunnerBackdrop(this, this.snapshot.distanceMeters,
      this.snapshot.mode === 'story' ? this.snapshot.storyStageId ?? null : null, this.visualMode);
    this.passiveEffectArt = this.add.graphics().setDepth(3);

    const { slide } = character.qualityAnimations;
    const doubleJump = getDoubleJumpAnimationFrames(character);
    const animationFrames = {
      run: character.qualityAnimations.run,
      jump: character.qualityAnimations.jump.slice(0, 4),
      'jump-fall': character.qualityAnimations.jump.slice(4),
      doubleJump: doubleJump.rise,
      'double-jump-fall': doubleJump.fall,
      // Keep the old low-pose animation for saved runs.
      slide: character.available ? slide.slice(2, 4) : slide.slice(1, 4),
      ...(usesSlideTransitions(characterId) && {
        'slide-enter': slide.slice(0, 4),
        'slide-exit': slide.slice(4),
      }),
      hurt: getHurtAnimationFrames(character.qualityAnimations.hurt),
      victory: character.qualityAnimations.victory,
      gameOver: character.qualityAnimations.gameOver,
    } as const;
    for (const [name, frames] of Object.entries(animationFrames)) {
      if (frames.length === 0) throw new Error(`Missing ${characterId}:${name} frames`);
      if (this.anims.exists(`${characterId}:${name}`)) continue;
      const playback = getRunnerAnimationPlayback(name, character);
      this.anims.create({
        key: `${characterId}:${name}`,
        frames: frames.map((frame) => ({ key: frame.textureKey })),
        frameRate: playback.frameRate,
        repeat: playback.repeat,
      });
    }

    // The backdrop paints the ground; this transparent rectangle only supports physics.
    const floor = this.add.rectangle(0, RUNNER_GROUND_Y, 960, 70, 0xffffff, 0).setOrigin(0, 0);
    this.physics.add.existing(floor, true);
    const sprite = this.physics.add.sprite(
      RUNNER_PLAYER_X, RUNNER_GROUND_Y, character.qualityAnimations.run[0].textureKey,
    );
    this.physics.add.collider(sprite, floor, undefined, this.shouldCollideWithFloor);
    this.player = new RunnerPlayer(sprite, characterId);
    this.trailEffect = new RunnerTrailEffect(this, this.registry.get('trailCosmeticId') as string | null);
    this.trailEffect.setVisualMode(this.visualMode);
    this.spawner = new ObstacleSpawner(this, this.player.gameObject, this.handleHazardOverlap,
      this.registry.get('runnerTutorialEnabled') === true, () => this.player.isSliding,
      characterId === 'goth-student' ? 68 : undefined);
    this.collectibles = new CollectibleSpawner(this, this.player.gameObject, this.handlePickup, characterId);
    this.pits = new PitSpawner(this, this.player.gameObject, this.handlePitFall);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    const restored = Boolean(initialSession && this.restoreCheckpoint(initialSession.engine, initialSession.snapshot));
    if (restored) {
      this.publish(this.snapshot, true);
      this.setPaused(true);
    } else {
      if (initialSession) {
        const onError = this.registry.get('onError') as (error: Error) => void;
        onError(new Error('저장된 달리기를 복원하지 못했습니다. 새 달리기로 시작합니다.'));
        this.snapshot = createRunnerSnapshot(characterId, new Date(), {
          mode: this.mode,
          storyStageId: this.registry.get('storyStageId') as StoryStageId | null,
        });
      }
      this.publish(this.snapshot, true);
      this.eventEmitter.countdown(3);
      if (this.registry.get('paused')) this.setPaused(true);
    }
    this.detailMotion = new RunnerDetailMotion(this, sprite, character, restored && this.player.isSliding,
      () => this.spawner.isUnderOverhead(sprite.x));
    this.updateDetailMotion(0, 0);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.updateDetailMotion);
  }

  private readonly updateDetailMotion = (_time: number, deltaMs: number): void => {
    const elapsed = this.snapshot.phase === 'countdown' ? RUNNER_CONFIG.countdownMs - this.countdownRemainingMs : null;
    this.detailMotion?.update(deltaMs, elapsed);
  };

  update(_time: number, deltaMs: number): void {
    if (!this.player || this.snapshot.phase === 'finished' || this.pitFallCinematicActive) return;
    if (this.snapshot.phase === 'countdown') {
      this.countdownRemainingMs -= deltaMs;
      const nextValue = Math.max(0, Math.ceil(this.countdownRemainingMs / 1_000)) as 0 | 1 | 2 | 3;
      while (this.countdownValue > nextValue) {
        this.countdownValue = (this.countdownValue - 1) as 0 | 1 | 2 | 3;
        this.eventEmitter.countdown(this.countdownValue);
      }
      if (this.countdownRemainingMs <= 0) {
        this.inputBridge.clear();
        this.publish(startRunner(this.snapshot), true);
      }
      return;
    }
    const input = this.inputBridge.consumeFrame();
    if (this.player.setSliding(input.slideHeld)) {
      this.snapshot = beginRunnerSlide(this.snapshot);
      this.eventEmitter.playerAction('slide');
    }
    if (input.jumpPressed && this.player.jump()) {
      this.eventEmitter.playerAction(this.player.jumpCount === 1 ? 'jump' : 'double-jump');
    }
    this.player.update(deltaMs);
    const passedGates: RunnerGateId[] = [];
    const { state, result } = advanceRunner(this.snapshot, deltaMs,
      (id) => passedGates.push(id));
    this.backdrop.update(state, deltaMs);
    this.publish(state, passedGates.length > 0 || result !== null);
    for (const gateId of passedGates) this.eventEmitter.gate(gateId);
    this.player.setHurt(state.staggerRemainingMs > 0);
    this.player.setProtected(state.protectionRemainingMs, state.giantRecoveryRemainingMs);
    this.player.setPassiveEffect(state.passiveEffectRemainingMs);
    this.player.setGiant(state.giantRemainingMs > 0);
    this.trailEffect.update(this.time.now, deltaMs, this.player.gameObject.x, this.player.gameObject.y - 12,
      state.phase === 'running', !this.player.isGrounded || state.speedPickupRemainingMs > 0 ||
      (state.stageSpeedBoostRemainingMs ?? 0) > 0 || state.giantRemainingMs > 0);
    this.drawPassiveEffect(state.passiveEffectRemainingMs, state.slideGuardRemainingMs);
    this.spawner.update(state);
    this.collectibles.update(state, deltaMs);
    this.pits.update(state);
    if (result) {
      this.inputBridge.clear();
      if (result.mode === 'story' && result.finishReason === 'stage-complete') {
        this.beginStoryFinish(result);
      } else if (result.finishReason === 'lives-exhausted') {
        this.beginStoryDefeat(result);
      } else {
        this.emitFinished(result);
      }
    }
  }

  setVisualMode(mode: RunnerVisualMode): void {
    this.visualMode = mode;
    this.backdrop?.setVisualMode(mode);
    this.trailEffect?.setVisualMode(mode);
  }

  setPaused(paused: boolean): void {
    this.registry.set('paused', paused);
    if (!this.snapshot || this.snapshot.phase === 'finished') return;
    this.inputBridge.clear();
    this.heldKeyboardActions.clear();
    if (paused) {
      this.trailEffect?.clear();
      this.publish(pauseRunner(this.snapshot), true);
      this.scene.pause();
    } else {
      this.publish(resumeRunner(this.snapshot), true);
      this.scene.resume();
    }
  }

  getSnapshot(): RunnerSnapshot {
    return this.snapshot;
  }

  createCheckpoint(): RunnerEngineCheckpoint | null {
    return this.createCheckpointFor(this.snapshot);
  }

  createSessionCheckpoint(): RunnerActiveSession | null {
    if (!this.canCreateSessionCheckpoint()) return null;
    const snapshot = this.snapshot.phase === 'paused' ? this.snapshot : pauseRunner(this.snapshot);
    const engine = this.createCheckpointFor(snapshot);
    if (!engine) return null;
    return {
      characterId: snapshot.characterId,
      mode: this.mode,
      storyStageId: this.mode === 'story' ? snapshot.storyStageId ?? null : null,
      snapshot,
      engine,
    };
  }

  canCreateSessionCheckpoint(): boolean {
    return Boolean(this.snapshot && ['running', 'paused'].includes(this.snapshot.phase) && !this.finishEmitted &&
      !this.finishPending && !this.pitFallCinematicActive);
  }

  private createCheckpointFor(snapshot: RunnerSnapshot): RunnerEngineCheckpoint | null {
    if (!snapshot || snapshot.phase !== 'paused' || this.finishEmitted || this.finishPending ||
      this.pitFallCinematicActive || !this.player || !this.spawner || !this.collectibles || !this.pits) return null;
    const obstacles = this.spawner.createCheckpoint();
    const collectibles = this.collectibles.createCheckpoint();
    const pits = this.pits.createCheckpoint();
    const entities: RunnerWorldEntityCheckpoint[] = [
      ...obstacles.entities, ...collectibles.entities, ...pits.entities,
    ];
    return {
      version: 1,
      player: this.player.createCheckpoint(),
      worldDistance: snapshot.worldDistance,
      // Current course generation is deterministic from distance and cursors;
      // keep an explicit seed slot for future randomized schedules.
      randomSeed: 0,
      obstacleCursor: obstacles.obstacleCursor,
      obstaclePending: obstacles.obstaclePending,
      obstacleWarnedKinds: obstacles.obstacleWarnedKinds,
      obstacleSkipPatternAfterDoubleJump: obstacles.obstacleSkipPatternAfterDoubleJump,
      pickupCursor: collectibles.pickupCursor,
      pickupHorizonMeters: collectibles.pickupHorizonMeters,
      pickupStageId: collectibles.pickupStageId,
      createdGateDistances: collectibles.createdGateDistances,
      pitCursor: pits.pitCursor,
      entities,
      collectedPickupIds: [...snapshot.collectedPickupIds],
      passedGateIds: [...snapshot.passedGateIds],
    };
  }

  canRestoreCheckpoint(checkpoint: RunnerEngineCheckpoint, snapshot: RunnerSnapshot): boolean {
    if (!checkpoint || checkpoint.version !== 1 || snapshot.phase !== 'paused' ||
      !Number.isFinite(checkpoint.worldDistance) || checkpoint.worldDistance !== snapshot.worldDistance ||
      !Number.isSafeInteger(checkpoint.randomSeed) || checkpoint.randomSeed !== 0 ||
      !Array.isArray(checkpoint.entities) || !Array.isArray(checkpoint.collectedPickupIds) ||
      !Array.isArray(checkpoint.passedGateIds) ||
      new Set(checkpoint.collectedPickupIds).size !== checkpoint.collectedPickupIds.length ||
      new Set(checkpoint.passedGateIds).size !== checkpoint.passedGateIds.length ||
      checkpoint.collectedPickupIds.length !== snapshot.collectedPickupIds.length ||
      checkpoint.collectedPickupIds.some((id) => !snapshot.collectedPickupIds.includes(id)) ||
      checkpoint.passedGateIds.length !== snapshot.passedGateIds.length ||
      checkpoint.passedGateIds.some((id) => !snapshot.passedGateIds.includes(id)) ||
      snapshot.collectedPickupIds.some((id) => typeof id !== 'string') ||
      snapshot.passedGateIds.some((id) => typeof id !== 'string')) return false;
    const sceneStage = snapshot.mode === 'story' ? snapshot.storyStageId ?? null : null;
    if ((checkpoint.pickupStageId ?? null) !== sceneStage) return false;
    const entityIds = new Set<string>();
    for (const entity of checkpoint.entities) {
      if (!entity || !['obstacle', 'pickup', 'pit', 'gate', 'goal'].includes(entity.kind) ||
        typeof entity.id !== 'string' || !Number.isFinite(entity.distanceMeters)) return false;
      const key = `${entity.kind}:${entity.id}`;
      if (entityIds.has(key)) return false;
      entityIds.add(key);
    }
    const obstacleCheckpoint = {
      obstacleCursor: checkpoint.obstacleCursor,
      obstaclePending: checkpoint.obstaclePending,
      obstacleWarnedKinds: checkpoint.obstacleWarnedKinds,
      obstacleSkipPatternAfterDoubleJump: checkpoint.obstacleSkipPatternAfterDoubleJump,
      entities: checkpoint.entities.filter((entity) => entity.kind === 'obstacle'),
    } as ReturnType<ObstacleSpawner['createCheckpoint']>;
    const collectibleCheckpoint = {
      pickupCursor: checkpoint.pickupCursor,
      pickupHorizonMeters: checkpoint.pickupHorizonMeters,
      pickupStageId: checkpoint.pickupStageId,
      createdGateDistances: checkpoint.createdGateDistances,
      entities: checkpoint.entities.filter((entity) => entity.kind === 'pickup' || entity.kind === 'gate' || entity.kind === 'goal'),
    } as ReturnType<CollectibleSpawner['createCheckpoint']>;
    const pitCheckpoint = {
      pitCursor: checkpoint.pitCursor,
      entities: checkpoint.entities.filter((entity) => entity.kind === 'pit'),
    } as ReturnType<PitSpawner['createCheckpoint']>;
    return this.player.canRestoreCheckpoint(checkpoint.player) &&
      this.spawner.canRestoreCheckpoint(obstacleCheckpoint, snapshot) &&
      this.collectibles.canRestoreCheckpoint(collectibleCheckpoint, snapshot) &&
      this.pits.canRestoreCheckpoint(pitCheckpoint, snapshot);
  }

  restoreCheckpoint(checkpoint: RunnerEngineCheckpoint, snapshot: RunnerSnapshot): boolean {
    if (!this.canRestoreCheckpoint(checkpoint, snapshot)) return false;
    const obstacleCheckpoint = {
      obstacleCursor: checkpoint.obstacleCursor,
      obstaclePending: checkpoint.obstaclePending,
      obstacleWarnedKinds: checkpoint.obstacleWarnedKinds,
      obstacleSkipPatternAfterDoubleJump: checkpoint.obstacleSkipPatternAfterDoubleJump,
      entities: checkpoint.entities.filter((entity) => entity.kind === 'obstacle'),
    } as ReturnType<ObstacleSpawner['createCheckpoint']>;
    const collectibleCheckpoint = {
      pickupCursor: checkpoint.pickupCursor,
      pickupHorizonMeters: checkpoint.pickupHorizonMeters,
      pickupStageId: checkpoint.pickupStageId,
      createdGateDistances: checkpoint.createdGateDistances,
      entities: checkpoint.entities.filter((entity) => entity.kind === 'pickup' || entity.kind === 'gate' || entity.kind === 'goal'),
    } as ReturnType<CollectibleSpawner['createCheckpoint']>;
    const pitCheckpoint = {
      pitCursor: checkpoint.pitCursor,
      entities: checkpoint.entities.filter((entity) => entity.kind === 'pit'),
    } as ReturnType<PitSpawner['createCheckpoint']>;

    if (!this.player.restoreCheckpoint(checkpoint.player) ||
      !this.spawner.restoreCheckpoint(obstacleCheckpoint, snapshot) ||
      !this.collectibles.restoreCheckpoint(collectibleCheckpoint, snapshot) ||
      !this.pits.restoreCheckpoint(pitCheckpoint, snapshot)) return false;
    this.snapshot = snapshot;
    this.backdrop.update(snapshot, 0);
    this.trailEffect.clear();
    this.drawPassiveEffect(snapshot.passiveEffectRemainingMs, snapshot.slideGuardRemainingMs);
    return true;
  }

  protected publish(snapshot: RunnerSnapshot, force = false): void {
    this.snapshot = snapshot;
    this.eventEmitter.snapshot(snapshot, this.time.now, force);
  }

  private drawPassiveEffect(remainingMs: number, slideGuardRemainingMs: number): void {
    this.passiveEffectArt.clear();
    const hiyoriActive = this.snapshot.characterId === 'hanayo-hiyori' && remainingMs > 0;
    const toaActive = this.snapshot.characterId === 'goth-student' &&
      ((this.player.isSliding && slideGuardRemainingMs > 0) || remainingMs > 0);
    const x = RUNNER_PLAYER_X;
    const y = this.player.gameObject.y - 38;
    if (!hiyoriActive && !toaActive) return;
    if (toaActive) {
      this.passiveEffectArt.fillStyle(0x9b68e8, 0.24).fillEllipse(x - 30, y + 9, 56, 24)
        .fillEllipse(x - 55, y + 14, 40, 16);
      this.passiveEffectArt.lineStyle(3, 0xd8b7ff, 0.8).lineBetween(x - 66, y + 15, x - 4, y + 15);
      return;
    }
    const sprite = this.player.gameObject;
    drawHiyoriGuard(this.passiveEffectArt, {
      x: sprite.x,
      feetY: sprite.y,
      scale: sprite.displayWidth / 96,
      remainingMs,
      rescuing: this.player.isRescuingFromPit,
      reducedMotion: this.motionPreference?.matches === true,
    });
  }

  private readonly handlePickup = (pickup: PickupDefinition): void => {
    const next = collectPickup(this.snapshot, pickup);
    if (next === this.snapshot) return;
    const awardedMs = next.mode === 'story' && pickup.kind === 'time'
      ? RUNNER_CONFIG.storySpeedBoostMs
      : 0;
    this.publish(next, true);
    this.player.setGiant(next.giantRemainingMs > 0);
    this.eventEmitter.pickup(pickup.id, pickup.kind, awardedMs);
  };

  private readonly shouldCollideWithFloor = (): boolean => {
    if (!this.player || !this.pits) return true;
    const body = this.player.body;
    const footX = (body.left + body.right) / 2;
    return !this.pits.isPlayerFootInPitOpening(footX);
  };

  private readonly handleHazardOverlap = (): void => {
    const { state, hit, blockedByPassive, passiveId, result } = tryResolveHazardHit(this.snapshot, this.player.isSliding);
    if (!hit) return;
    this.publish(state, true);
    if (blockedByPassive) {
      this.player.setPassiveEffect(state.passiveEffectRemainingMs);
      this.player.setProtected(state.protectionRemainingMs, state.giantRecoveryRemainingMs);
      if (passiveId === 'toa-ghost-glide') this.eventEmitter.toaGlideTriggered();
      else this.eventEmitter.passiveTriggered(state.passiveChargesRemaining, 'obstacle');
      return;
    }
    this.eventEmitter.hazardHit();
    this.player.setHurt(true);
    this.player.setProtected(state.protectionRemainingMs, state.giantRecoveryRemainingMs);
    if (result) this.emitFinished(result);
  };

  private readonly handlePitFall = (): PitFallContactResult => {
    if (this.finishEmitted || this.pitFallCinematicActive || this.snapshot.phase !== 'running') return 'ignored';
    const { state, blockedByPassive, result } = tryResolvePitFall(this.snapshot);
    if (blockedByPassive) {
      this.publish(state, true);
      this.heldKeyboardActions.clear();
      this.inputBridge.clear();
      this.player.setPassiveEffect(state.passiveEffectRemainingMs);
      this.player.setProtected(state.protectionRemainingMs, state.giantRecoveryRemainingMs);
      this.player.setGiant(state.giantRemainingMs > 0);
      this.player.beginPitRescue();
      this.eventEmitter.passiveTriggered(state.passiveChargesRemaining, 'pit');
      const safeY = this.player.gameObject.y;
      this.tweens.add({
        targets: this.player.gameObject,
        y: safeY + 36,
        duration: 180,
        ease: 'Cubic.In',
        onComplete: () => {
          this.tweens.add({
            targets: this.player.gameObject,
            y: safeY,
            duration: 320,
            ease: 'Back.Out',
            onComplete: () => this.player.endPitRescue(),
          });
        },
      });
      return 'rescued';
    }
    if (!result) return 'ignored';
    this.pitFallCinematicActive = true;
    this.checkpointTerminal(result, 'completed');
    this.trailEffect.clear();
    this.eventEmitter.pitFallStarted();
    this.pendingPitFinish = { state, result };
    this.heldKeyboardActions.clear();
    this.inputBridge.clear();
    this.player.beginPitFall();
    this.player.setGiant(false);
    this.passiveEffectArt.clear();
    this.pitFallTween = this.tweens.add({
      targets: this.player.gameObject,
      y: 620,
      duration: 700,
      ease: 'Cubic.In',
      onComplete: () => {
        this.pitFallTween = null;
        if (!this.pitFallCinematicActive || !this.pendingPitFinish) return;
        if (this.visualMode === 'standard') this.cameras.main.shake(250, 0.012);
        this.pitFinishTimer = this.time.delayedCall(250, this.finalizePitFall);
      },
    });
    return 'fatal';
  };

  private readonly finalizePitFall = (): void => {
    const pending = this.pendingPitFinish;
    if (!this.pitFallCinematicActive || !pending || this.finishEmitted) return;
    this.pitFinishTimer = null;
    this.pendingPitFinish = null;
    this.pitFallCinematicActive = false;
    this.publish(pending.state, true);
    this.emitFinished(pending.result);
  };

  private beginStoryFinish(result: RunnerResult): void {
    if (this.finishEmitted || this.finishPending) return;
    this.finishPending = true;
    this.checkpointTerminal(result, 'completed');
    this.inputBridge.clear();
    this.heldKeyboardActions.clear();
    this.trailEffect.clear();
    this.player.finish('victory');
    this.storyFinishTimer = this.time.delayedCall(RUNNER_CONFIG.storyVictoryHoldMs, () => {
      this.storyFinishTimer = null;
      this.finishPending = false;
      this.emitFinished(result);
    });
  }

  private beginStoryDefeat(result: RunnerResult): void {
    if (this.finishEmitted || this.finishPending) return;
    this.finishPending = true;
    this.checkpointTerminal(result, 'completed');
    this.inputBridge.clear();
    this.heldKeyboardActions.clear();
    this.trailEffect.clear();
    this.player.finish('gameOver');
    this.storyFinishTimer = this.time.delayedCall(RUNNER_CONFIG.storyDefeatHoldMs, () => {
      this.storyFinishTimer = null;
      this.finishPending = false;
      this.emitFinished(result);
    });
  }

  private emitFinished(result: RunnerResult): void {
    if (this.finishEmitted) return;
    result = this.captureTerminalTime(result);
    this.finishEmitted = true;
    this.inputBridge.clear();
    this.trailEffect.clear();
    const decision = result.mode === 'story' ? { isNewBest: false } : browserPersonalBestStore.record(result);
    const outcome: RunnerFinishOutcome = decision.isNewBest ? 'personal-best' : 'completed';
    const animation = result.mode === 'story'
      ? result.completedStage ? 'victory' : 'gameOver'
      : result.finishReason === 'pit' || !decision.isNewBest ? 'gameOver' : 'victory';
    this.player.finish(animation);
    this.checkpointTerminal(result, outcome);
    this.eventEmitter.finish(result, outcome);
  }

  private checkpointTerminal(result: RunnerResult, outcome: RunnerFinishOutcome): void {
    result = this.captureTerminalTime(result);
    const onTerminalCheckpoint = this.registry.get('onTerminalCheckpoint') as
      ((result: RunnerResult, outcome: RunnerFinishOutcome) => void) | undefined;
    onTerminalCheckpoint?.(result, outcome);
  }

  private captureTerminalTime(result: RunnerResult): RunnerResult {
    // elapsedMs excludes paused/offline time. Capture the real finish instant
    // once, including before a delayed victory/defeat/pit animation completes.
    this.terminalFinishedAtIso ??= new Date().toISOString();
    return { ...result, finishedAtIso: this.terminalFinishedAtIso };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) return;
    event.preventDefault();
    if (this.snapshot.phase !== 'running') return;
    if (this.heldKeyboardActions.has(event.code)) return;
    this.heldKeyboardActions.add(event.code);
    this.inputBridge.press(event.code === 'ArrowDown' ? 'slide' : 'jump');
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (!['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) return;
    event.preventDefault();
    this.heldKeyboardActions.delete(event.code);
    if (event.code === 'ArrowDown') this.inputBridge.release('slide');
    else if (!this.heldKeyboardActions.has('Space') && !this.heldKeyboardActions.has('ArrowUp')) {
      this.inputBridge.release('jump');
    }
  };

  private readonly handleBlur = (): void => {
    this.heldKeyboardActions.clear();
    this.inputBridge.clear();
    // A focus change during the initial countdown must not pause the Phaser
    // scene: the countdown phase has no pause/resume transition, which could
    // otherwise leave the run frozen before its pause overlay appears.
    if (this.snapshot?.phase === 'countdown') return;
    this.player?.setSliding(false);
    this.setPaused(true);
  };

  private handleLoadError(file: { key: string }): void {
    if (Object.values(RUNNER_BIOME_ART).some(({ key }) => key === file.key)) return; // The backdrop draws missing art.
    const callback = this.registry.get('onError') as (error: Error) => void;
    callback(new Error(`캐릭터 이미지 로딩 실패: ${file.key}`));
  }

  private cleanup(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.handleLoadError, this);
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.updateDetailMotion);
    this.detailMotion?.destroy();
    this.detailMotion = undefined;
    this.heldKeyboardActions.clear();
    this.inputBridge?.clear();
    this.pitFallTween?.stop();
    this.pitFallTween = null;
    this.pitFinishTimer?.remove(false);
    this.pitFinishTimer = null;
    this.storyFinishTimer?.remove(false);
    this.storyFinishTimer = null;
    this.finishPending = false;
    this.pendingPitFinish = null;
    this.pitFallCinematicActive = false;
    if (this.player) this.tweens.killTweensOf(this.player.gameObject);
    this.player?.destroy();
    this.spawner?.destroy();
    this.collectibles?.destroy();
    this.pits?.destroy();
    this.backdrop?.destroy();
    this.passiveEffectArt?.destroy();
    this.trailEffect?.destroy();
  }
}

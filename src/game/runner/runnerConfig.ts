export const RUNNER_CONFIG = Object.freeze({
  countdownMs: 3_000,
  storySpeedBoostMs: 3_000,
  storySpeedBoostRatio: 0.15,
  giantSpeedMultiplier: 2.5,
  speedPickupDurationMs: 3_000,
  speedPickupMultiplier: 2.5,
  maxSpeedPowerUpMultiplier: 2.5,
  storyLivesPerStage: 3,
  endlessLivesPerRun: 3,
  storyHitProtectionMs: 800,
  hiyoriGuardEffectMs: 700,
  storyVictoryHoldMs: 800,
  storyDefeatHoldMs: 1_000,
  gateSpeedBonusRatio: 0.05,
  firstPitDistanceMeters: 850,
  pitSpacingMeters: 1_750,
  pitWidthMeters: 30,
  widePitWidthMeters: 160,
  endlessWidePitFirstDistanceMeters: 8_600,
  endlessWidePitSpacingMeters: 6_000,
  storyWidePitWidthMeters: 130,
  pitHazardClearanceMeters: 200,
  gateClearanceMeters: 200,
  tutorialEndMeters: 1_000,
  practiceEndMeters: 2_000,
  earlyPatternStartMeters: 360,
  tutorialSlideDistanceMeters: 620,
  earlyPatternSpacingMeters: 594,
  denseSectionStartMeters: 2_000,
  densePatternSpacingMeters: 280,
  densePatternsPerSection: 3,
  denseRecoveryGapMeters: 515,
  endlessDenseWavesPerDifficultyTier: 2,
  endlessDenseSpacingDecreasePerTierMeters: 22,
  endlessDenseSpacingFloorMeters: 253,
  endlessDenseRecoveryDecreasePerTierMeters: 66,
  endlessDenseRecoveryFloorMeters: 385,
  endlessDenseWidePitRecoveryIntervalWaves: 4,
  endlessDenseWidePitRecoveryGapMeters: 715,
  postJumpCoinLandingClearanceMeters: 160,
  postJumpCoinRowCount: 3,
  postJumpCoinRowSpacingMeters: 18,
  postJumpCoinRowSearchRadiusMeters: 75,
  postJumpCoinRowSearchStepMeters: 5,
  postJumpCoinRowEveryNthHazard: 2,
  slideCoinRowEveryNthHazard: 2,
  pickupObjectClearanceMeters: 24,
  pickupCoinVisualClearanceMeters: 16,
  coinMotifEndlessIntervalMeters: 2_500,
  coinMotifSafeWindowMeters: 160,
  coinMotifSearchRadiusMeters: 1_000,
  coinMotifSearchStepMeters: 5,
  endlessSafePickupSpacingMeters: 75,
  speedPickupFirstDistanceMeters: 1_200,
  speedPickupSpacingMeters: 1_200,
  speedPickupSearchRadiusMeters: 180,
  speedPickupClearanceMeters: 36,
  // Add a short recovery beat after either 2.5x speed effect expires.
  powerUpPickupRecoveryMeters: 300,
  safePickupSpacingMeters: 90,
  safePickupMinimumGapMeters: 65,
  safePickupMaximumGapMeters: 115,
  timePickupFirstDistanceMeters: 1_360,
  timePickupSpacingMeters: 2_400,
  giantDurationMs: 6_000,
  giantRecoveryMs: 1_000,
  giantPickupLeadMeters: 100,
  giantPickupSearchRadiusMeters: 35,
  initialSpeedUnitsPerSecond: 302.5,
  maxSpeedUnitsPerSecond: 393.25,
  speedRampMs: 90_000,
  gravityY: 900,
  jumpImpulseY: -420,
  doubleJumpBarrierWidthPx: 64,
  // Keep above a single-jump apex (98px), but leave a ~325ms second-jump timing window.
  doubleJumpBarrierHeightPx: 142,
  metersPerWorldUnit: 1 / 3,
  staggerMs: 1_200,
  protectionMs: 1_200,
} as const);

export const RUNNER_GATE_DISTANCES_M = Object.freeze([2_000, 4_000, 6_000, 8_000, 10_000] as const);
export const ENDLESS_GATE_INTERVAL_METERS = 2_000;

export function isEndlessGateDistance(distanceMeters: number): boolean {
  return Number.isSafeInteger(distanceMeters) && distanceMeters >= ENDLESS_GATE_INTERVAL_METERS &&
    distanceMeters % ENDLESS_GATE_INTERVAL_METERS === 0;
}

export function isEndlessGateClearance(distanceMeters: number, objectHalfWidthMeters = 0): boolean {
  if (!Number.isFinite(distanceMeters)) return false;
  const nearestGate = Math.max(1, Math.round(distanceMeters / ENDLESS_GATE_INTERVAL_METERS)) *
    ENDLESS_GATE_INTERVAL_METERS;
  return Math.abs(distanceMeters - nearestGate) <= RUNNER_CONFIG.gateClearanceMeters +
    Math.max(0, objectHalfWidthMeters);
}

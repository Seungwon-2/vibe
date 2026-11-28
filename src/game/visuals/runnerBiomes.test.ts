import { describe, expect, it } from 'vitest';
import { isEndlessGateDistance } from '../runner/runnerConfig';
import { getBiomeForDistance, RUNNER_BIOMES } from './runnerBiomes';

function luminance(color: number): number {
  const channel = (shift: number) => {
    const value = ((color >> shift) & 0xff) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return channel(16) * 0.2126 + channel(8) * 0.7152 + channel(0) * 0.0722;
}

function contrastRatio(left: number, right: number): number {
  const a = luminance(left);
  const b = luminance(right);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('runner biome catalog', () => {
  it('keeps the longer endless scenery stretches aligned to bonus gates', () => {
    const transitionGates = [4_000, 8_000, 12_000, 18_000];
    expect(RUNNER_BIOMES.map((biome) => biome.startDistanceMeters))
      .toEqual([0, ...transitionGates]);
    expect(RUNNER_BIOMES.map((biome) => biome.landmark))
      .toEqual(['새벽 도심', '달빛 숲길', '수정 광산', '구름 위 하늘길', '별빛 무지개길']);
    expect(getBiomeForDistance(-10).id).toBe('dawn-city');
    for (const [index, distance] of transitionGates.entries()) {
      expect(isEndlessGateDistance(distance)).toBe(true);
      expect(getBiomeForDistance(distance - 0.01).id).toBe(RUNNER_BIOMES[index].id);
      expect(getBiomeForDistance(distance).id).toBe(RUNNER_BIOMES[index + 1].id);
    }
    expect(getBiomeForDistance(2_000).id).toBe('dawn-city');
    expect(getBiomeForDistance(16_000).id).toBe('cloud-skyway');
    expect(getBiomeForDistance(30_000).id).toBe('starlight-rainbow');
  });

  it('provides distinct editable colors with legible hazard outlines', () => {
    expect(new Set(RUNNER_BIOMES.map((biome) => biome.palette.sky)).size).toBe(RUNNER_BIOMES.length);
    expect(new Set(RUNNER_BIOMES.map((biome) => biome.palette.accent)).size).toBe(RUNNER_BIOMES.length);
    for (const { palette } of RUNNER_BIOMES) {
      expect(contrastRatio(palette.hazardContrast, palette.ground)).toBeGreaterThanOrEqual(4.5);
      expect(palette.groundTop).not.toBe(palette.pickupCoin);
      expect(palette.groundTop).not.toBe(palette.pickupTime);
      expect(palette.pickupTime).not.toBe(palette.pickupCoin);
      for (const color of Object.values(palette)) {
        expect(Number.isInteger(color) && color >= 0 && color <= 0xffffff).toBe(true);
      }
    }
  });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { cutoutPaleBackground } from './build-motion-atlases.mjs';
import { opaqueBounds } from './character-frame-utils.mjs';
import { MAX_UPSCALE, OUTPUT_FRAME_SIZE, OUTPUT_PIVOT_Y, TARGET_CONTENT_HEIGHT,
  measurePose, normalizePoses, removeNoise, segmentPoses } from './build-squad-back-frames.mjs';

function blank(width, height, rgba = [0, 0, 0, 0]) {
  const data = Buffer.alloc(width * height * 4);
  for (let index = 0; index < width * height; index += 1) data.set(rgba, index * 4);
  return { data, width, height };
}

function fillRect(frame, left, top, width, height, rgba = [40, 80, 200, 255]) {
  for (let y = top; y < top + height; y += 1) {
    for (let x = left; x < left + width; x += 1) frame.data.set(rgba, (y * frame.width + x) * 4);
  }
  return frame;
}

function eightPoses() {
  const frame = blank(600, 80);
  for (let index = 0; index < 8; index += 1) fillRect(frame, 10 + index * 70, 10, 20, 60);
  return frame;
}

test('segmentPoses returns eight left-to-right rects at the drawn positions', () => {
  const rects = segmentPoses(eightPoses(), 8);
  assert.equal(rects.length, 8);
  assert.deepEqual(rects.map(({ left }) => left), Array.from({ length: 8 }, (_, index) => 10 + index * 70));
  assert.ok(rects.every(({ width, top, height }) => width === 20 && top === 0 && height === 80));
});

test('segmentPoses merges a pose split by a gap narrower than mergeGapPx', () => {
  const frame = eightPoses();
  // Third pose (x 150-169) becomes a 4px sliver at 146-149 and a body at 154-169: two runs with a 4px gap.
  fillRect(frame, 150, 0, 4, 80, [0, 0, 0, 0]);
  fillRect(frame, 146, 10, 4, 60);
  assert.throws(() => segmentPoses(frame, 8, 0), /found 9/);
  assert.equal(segmentPoses(frame, 8, 10).length, 8);
});

test('segmentPoses reports the expected and found counts when poses are missing', () => {
  const frame = blank(600, 80);
  for (let index = 0; index < 7; index += 1) fillRect(frame, 10 + index * 70, 10, 20, 60);
  assert.throws(() => segmentPoses(frame, 8, 10, 'demo:run'), /expected 8 poses but found 7/);
});

test('removeNoise clears small specks and keeps real artwork', () => {
  const frame = fillRect(fillRect(blank(80, 40), 5, 5, 3, 3), 40, 10, 20, 20);
  removeNoise(frame, 200);
  assert.equal(frame.data[(6 * 80 + 6) * 4 + 3], 0);
  assert.equal(frame.data[(20 * 80 + 50) * 4 + 3], 255);
});

test('normalizePoses aligns every pose to the 384px canvas with feet on the pivot row', async () => {
  const tall = measurePose(fillRect(blank(40, 80), 10, 10, 20, 60), { left: 0, top: 0, width: 40, height: 80 }, 'tall');
  const short = measurePose(fillRect(blank(40, 80), 10, 30, 20, 40), { left: 0, top: 0, width: 40, height: 80 }, 'short');
  const outputs = await normalizePoses([tall, short]);
  const expectedTallHeight = Math.min(MAX_UPSCALE, TARGET_CONTENT_HEIGHT / 60) * 60;
  for (const [index, output] of outputs.entries()) {
    const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, OUTPUT_FRAME_SIZE);
    assert.equal(info.height, OUTPUT_FRAME_SIZE);
    const bounds = opaqueBounds(data, info.width, info.height);
    assert.equal(bounds.bottom, OUTPUT_PIVOT_Y - 1);
    for (let y = OUTPUT_PIVOT_Y; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) assert.equal(data[(y * info.width + x) * 4 + 3], 0);
    }
    if (index === 0) assert.ok(Math.abs(bounds.bottom - bounds.top + 1 - expectedTallHeight) <= 1);
  }
});

test('normalizePoses applies a pose relativeScale against the shared scale', async () => {
  const rect = { left: 0, top: 0, width: 40, height: 80 };
  const base = measurePose(fillRect(blank(40, 80), 10, 10, 20, 60), rect, 'base');
  const halved = { ...measurePose(fillRect(blank(40, 80), 10, 10, 20, 60), rect, 'halved'), relativeScale: 0.5 };
  const [full, half] = await Promise.all((await normalizePoses([base, halved])).map(async (output) => {
    const { data, info } = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const bounds = opaqueBounds(data, info.width, info.height);
    return { height: bounds.bottom - bounds.top + 1, bottom: bounds.bottom };
  }));
  assert.ok(Math.abs(half.height - full.height / 2) <= 1);
  assert.equal(half.bottom, OUTPUT_PIVOT_Y - 1);
});

test('cutoutPaleBackground clears a white band but keeps the coloured pose', () => {
  const frame = fillRect(blank(60, 40, [255, 255, 255, 255]), 20, 10, 20, 20);
  cutoutPaleBackground(frame, 40);
  for (const [x, y] of [[0, 0], [59, 0], [0, 39], [59, 39]]) assert.equal(frame.data[(y * 60 + x) * 4 + 3], 0);
  assert.equal(frame.data[(20 * 60 + 30) * 4 + 3], 255);
});

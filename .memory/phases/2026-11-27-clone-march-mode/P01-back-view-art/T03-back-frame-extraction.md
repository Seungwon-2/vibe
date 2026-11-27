# Task: T03 Back Frame Extraction

## Status: done

## Goal
승인된 뒷모습 시트 5장에서 캐릭터마다 달리기 8컷, 공격 8컷, 정지 1컷을 잘라 배경을 투명하게 만든다. 결과는 384×384 무손실 WebP(발 기준선 y=360)로 `public/assets/character/squad/<characterId>/`에 저장한다. 같은 결과가 재현되는지 `--check`로 검증할 수 있어야 P03 렌더러가 안정적으로 이 파일을 쓸 수 있다.

## Decision Summary
- 기존 게임 프레임 관례(384×384, pivot (192, 360), 무손실 WebP, `public/assets/character/game-motion/<id>/`)를 따르되, 새 폴더 `public/assets/character/squad/<id>/`를 쓴다.
- 칸 좌표를 고정하지 않고, 행(band)마다 투명 배경 처리 → 세로 열 점유(x-projection) 분할로 포즈를 찾는다. AI 생성 시트는 칸 위치가 조금씩 어긋나기 때문이다.
- 원본 시트는 읽기만 한다.

## Implementation

### I01. 추출·정규화 스크립트

- Related Files:
  - `scripts/build-squad-back-frames.mjs` :: `extractBand`, `removeNoise`, `segmentPoses`, `measurePose`, `normalizePoses`, `buildSquadBackFrames`, `main` — 추출 파이프라인; new
  - `scripts/squad-back-sheet-layout.mjs` :: `SQUAD_SHEETS`, `BACK_SHEET_SIZE`, `DEFAULT_BACK_BANDS`, `BACK_FRAME_COUNTS` — T01에서 만든 계약. 필요하면 캐릭터별 `bands`/`mergeGapPx`/`backgroundTolerance` override만 추가; modify(override만)
  - `scripts/build-motion-atlases.mjs` :: `cutoutPaleBackground(frame, tolerance)` — 테두리에서 이어진 옅은 배경만 지우고 갇힌 흰 디테일은 복원; read-only(import)
  - `scripts/character-frame-utils.mjs` :: `findOpaqueComponents`, `opaqueBounds` — read-only(import)
  - `package.json` :: `scripts` — `"assets:squad": "node scripts/build-squad-back-frames.mjs"`, `"assets:squad:check": "node scripts/build-squad-back-frames.mjs --check"` 추가; modify

#### Details
- **Signatures & Types**:
  ```js
  export const OUTPUT_FRAME_SIZE = 384;
  export const OUTPUT_PIVOT_Y = 360;          // 발의 가장 아래 불투명 행 = 359
  export const TARGET_CONTENT_HEIGHT = 336;
  export const TARGET_CONTENT_WIDTH = 368;
  export const MAX_UPSCALE = 1.5;
  export const MIN_NOISE_COMPONENT_PIXELS = 200;
  export const DEFAULT_MERGE_GAP_PX = 10;
  export const DEFAULT_BACKGROUND_TOLERANCE = 40;

  /** @typedef {{data:Buffer,width:number,height:number}} RawFrame  RGBA, 4 channels */
  /** @typedef {{left:number,top:number,width:number,height:number}} Rect */
  /** @typedef {RawFrame & {bounds:{left:number,top:number,right:number,bottom:number}, footCenterX:number, label:string}} MeasuredPose */

  /** @returns {RawFrame} full-width crop of rows [band.top, band.bottom) */
  export function extractBand(source, band) {}
  /** Clears (alpha=0) every opaque component smaller than minPixels. Mutates and returns frame. */
  export function removeNoise(frame, minPixels = MIN_NOISE_COMPONENT_PIXELS) {}
  /** @returns {Rect[]} left-to-right pose rects inside the band frame */
  export function segmentPoses(frame, expectedCount, mergeGapPx = DEFAULT_MERGE_GAP_PX, label = 'band') {}
  /** @returns {MeasuredPose} pose cropped to rect with opaque bounds and foot centre */
  export function measurePose(frame, rect, label) {}
  /** @returns {Promise<Buffer[]>} 384x384 RGBA PNG buffers, one per pose, same scale for all */
  export async function normalizePoses(poses) {}
  /** @returns {Promise<string[]>} written (or verified) output paths */
  export async function buildSquadBackFrames(sheet, checkOnly = false) {}
  export async function main(checkOnly = false) {}
  ```
- **Data & Schema Fields** (출력 경로, NN은 01부터 2자리):
  - `public/assets/character/squad/${sheet.id}/back-run-NN.webp` × 8 (1행 왼쪽→오른쪽)
  - `public/assets/character/squad/${sheet.id}/back-attack-NN.webp` × 8 (2행)
  - `public/assets/character/squad/${sheet.id}/back-idle-01.webp` × 1 (3행)
  - 검토용 `assets/character/reference/squad/proof/${sheet.slug}-proof.png`: 9열×2행, 칸 192×192. 1행은 run 1~8 + idle, 2행은 attack 1~8 + 빈 칸. 각 프레임은 0.5배로 축소하고, 8px 체커보드(#ffffff/#e6e6e6) 위에 칸마다 y=180 빨간 1px 기준선을 그린다.
- **Execution Flow / Logic** (`buildSquadBackFrames`):
  1. Precondition & Validation: `sharp(sheet.backSheetPath).metadata()`가 `BACK_SHEET_SIZE`(1536×1024)가 아니면 `throw new Error(\`${sheet.slug}: back sheet must be 1536x1024\`)`. 파일이 없으면 `throw new Error(\`${sheet.backSheetPath} is missing. Complete P01-T02 first.\`)`.
  2. Load: `sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })` → `{ data, width, height }`.
  3. 행 처리: `for (const kind of ['run', 'attack', 'reference'])`
     - `band = { ...DEFAULT_BACK_BANDS[kind], ...sheet.bands?.[kind] }`
     - `frame = extractBand(source, band)` → `cutoutPaleBackground(frame, sheet.backgroundTolerance ?? DEFAULT_BACKGROUND_TOLERANCE)` → `removeNoise(frame)`
     - `rects = segmentPoses(frame, BACK_FRAME_COUNTS[kind], sheet.mergeGapPx ?? DEFAULT_MERGE_GAP_PX, \`${sheet.slug}:${kind}\`)`
     - `poses.push(...rects.map((rect, i) => measurePose(frame, rect, \`${sheet.slug}:${kind}:${i + 1}\`)))`
  4. `segmentPoses` 알고리즘:
     - `occupied[x] = true` iff 열 x에 alpha > 0인 픽셀이 하나라도 있다.
     - 연속된 occupied 열을 구간 `{start, end}`로 묶는다.
     - 왼쪽부터 보며 `next.start - prev.end - 1 < mergeGapPx`이면 두 구간을 합친다(몸과 떨어진 소품·머리카락 조각 합치기).
     - 구간 수가 `expectedCount`와 다르면 `throw new Error(\`${label}: expected ${expectedCount} poses but found ${n} (x ranges: ${ranges}). Adjust bands/mergeGapPx in scripts/squad-back-sheet-layout.mjs or regenerate the sheet.\`)`.
     - 각 구간 → `{ left: start, top: 0, width: end - start + 1, height: frame.height }`.
  5. `measurePose`: rect만큼 잘라낸 RawFrame에서 `opaqueBounds`를 구한다(없으면 `throw new Error(\`${label} is empty\`)`). `footCenterX`는 bounds 아래쪽 20% 행(`bottom - floor(h*0.2)` ~ `bottom`)에 있는 불투명 픽셀 x좌표의 평균이다(rect 기준 좌표).
  6. `normalizePoses`: `maxH = max(bounds 높이)`, `maxW = max(bounds 폭)`. `scale = Math.min(MAX_UPSCALE, TARGET_CONTENT_HEIGHT / maxH, TARGET_CONTENT_WIDTH / maxW)`. 프레임마다:
     - bounds 영역만 `extract` 후 `resize(round(w*scale), round(h*scale), { kernel: 'lanczos3' })`
     - `left = Math.round(OUTPUT_FRAME_SIZE / 2 - (footCenterX - bounds.left) * scale)`, `top = OUTPUT_PIVOT_Y - round(h*scale)`
     - `left < 2 || top < 2 || left + w' > OUTPUT_FRAME_SIZE - 2`이면 `throw new Error(\`${label} exceeds the 384x384 canvas after alignment\`)`
     - 384×384 투명 캔버스에 `composite` → PNG 버퍼
  7. 저장/검사: 각 버퍼를 `sharp(buf).webp({ lossless: true, effort: 6 }).toBuffer()`로 인코딩한다. `checkOnly`이면 기존 파일과 `Buffer.equals`로 비교하고, 다르거나 없으면 `throw new Error(\`${file} is missing or stale. Run npm run assets:squad.\`)`. 아니면 `fs.mkdir(..., { recursive: true })` 후 쓴다. proof PNG도 같은 방식으로 저장/검사한다.
  8. `main`: `SQUAD_SHEETS` 5개를 순서대로 처리한다. 하나라도 실패하면 오류 메시지를 출력하고 `process.exitCode = 1`로 끝낸다(남은 캐릭터도 시도해서 모든 실패를 한 번에 보여 준다). 진입 가드는 T01 스크립트와 같다.

### I02. 스크립트 단위 테스트

- Related Files:
  - `scripts/build-squad-back-frames.test.mjs` :: node:test 케이스 — 합성 이미지로 분할·정규화 검증; new

#### Details
- `import { test } from 'node:test'; import assert from 'node:assert/strict';` (기존 `scripts/motion-study-layout.test.mjs` 스타일)
- 케이스:
  1. 600×80 투명 프레임에 폭 20px 불투명 사각형 8개를 70px 간격으로 그리면 `segmentPoses(frame, 8)`가 왼쪽 정렬된 8개 rect를 반환하고, `left` 값이 그린 위치와 같다.
  2. 사각형 하나를 4px 틈으로 두 조각 내도(`mergeGapPx` 10) 8개로 센다.
  3. 사각형 7개만 있으면 `/expected 8 poses but found 7/` 오류를 던진다.
  4. `removeNoise`가 3×3(9px) 점은 지우고 20×20 사각형은 남긴다.
  5. 높이가 다른 두 포즈(60px, 40px)를 `normalizePoses`에 넣으면, 두 출력 모두 384×384이고 가장 아래 불투명 행이 359이며, 360행 이하는 모두 투명하다. 큰 포즈의 높이는 `min(1.5, 336/60) * 60` ±1이다.
  6. 흰 배경(255,255,255) 위 파란 사각형 band에 `cutoutPaleBackground(frame, 40)`을 적용하면 네 모서리는 alpha 0, 사각형 중심은 alpha 255이다.

### I03. 실제 시트 처리와 시각 검토

- `npm run assets:squad` 실행 → 85개 WebP와 proof 5장 생성.
- T02 사전 측정 결과(흰색 판정 `min(R,G,B) < 235`): Rin 1행의 포즈 간 최소 간격이 **6px**이다. 기본 `mergeGapPx` 10이면 두 포즈가 합쳐지므로, `SQUAD_SHEETS`의 Rin 항목에 `mergeGapPx: 4`를 먼저 넣고 실행한다. 다른 4명은 최소 간격 17px 이상이라 기본값으로 충분할 것으로 예상한다.
- 분할 오류가 나면 오류 메시지의 x 범위를 보고 해당 캐릭터 `SQUAD_SHEETS` 항목에 `bands`(행 경계 조정) 또는 `mergeGapPx`(조각 합치기 기준)만 추가한다. 포즈끼리 붙어 있어 분할이 불가능하면 사용자에게 그 행만 재생성해 달라고 요청하고 멈춘다.
- proof 5장을 열어 확인한다: 흰 머리·흰 옷 가장자리(Rin, Hiyori, Rang)가 배경과 함께 지워지지 않았는지, 소품이 남았는지, 달리기 순서가 자연스러운지, 기준선 위에 발이 있는지. 흰 부분이 지워졌으면 그 캐릭터만 `backgroundTolerance`를 낮춰(예: 25) 다시 실행한다.

## Acceptance Criteria
- [x] `public/assets/character/squad/<id>/`에 5명 × 17개 = 85개의 384×384 무손실 WebP가 있다.
- [x] `npm run assets:squad:check`가 성공한다.
- [x] `node --test scripts/build-squad-back-frames.test.mjs`의 케이스가 모두 통과한다(6개 계획 + relativeScale 1개 = 7개).
- [x] proof 5장을 시각 검토한 결과(이상 없음 또는 조정 내역)를 아래 Progress에 기록했다.

## Validation
- `node --test scripts/build-squad-back-frames.test.mjs` — 6 passed
- `npm run test:scripts` — 기존 6개 + 새 6개 = 12 passed
- `npm run assets:squad` → `npm run assets:squad:check` — 종료 코드 0
- `npm run assets:validate` — 기존 러너 에셋 검증이 여전히 통과
- `npm test` — 기존 366개 통과(변경 없음 확인)

## Commit Message
```text
feat(assets): extract squad back-view frames from approved sheets

Plan: 2026-11-27-clone-march-mode
Phase: P01-back-view-art
Task: T03-back-frame-extraction

- Add band segmentation and normalization script with --check mode
- Generate 8 run, 8 attack and 1 idle 384px WebP frames for five characters
- Add proof sheets and node:test coverage for segmentation and alignment
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - override: Rin에만 `mergeGapPx: 4`를 추가했다(`squadSheet()`에 선택 인자 `overrides` 추가). 다른 4명은 기본값으로 8/8/1 분할에 성공했다.
  - **청사진과 다르게 구현한 점 1 (정지 프레임 크기)**: 생성 시트의 3행 정지 포즈가 달리기 포즈보다 크게 그려져 있었다(달리기 대비 Rin 약 1.23배, Hiyori 1.29배, Mary 1.21배, Rang 1.15배, Toa 1.02배). 같은 배율로 두면 카운트다운(정지) → 달리기 전환 때 부대가 줄어들어 보인다. 그래서 `MeasuredPose.relativeScale`을 추가하고, 정지 포즈를 **달리기 8컷 높이의 중앙값**에 맞췄다. 테스트 1개(relativeScale)를 추가했다.
  - **청사진과 다르게 구현한 점 2 (폭 기준)**: 1을 적용하자 공통 배율이 커져 Rin run:3(머리카락이 옆으로 퍼진 포즈)이 캔버스를 넘었다. 프레임을 발 중심으로 가운데 정렬하므로, 폭 제한을 "bounds 폭"이 아니라 "발 중심에서 더 먼 쪽 × 2"로 계산하도록 바꿨다.
  - proof 시각 검토: 5명 모두 배경이 깨끗하게 제거됐다. Rin·Hiyori·Rang의 흰/은색 머리 가장자리도 보존됐다. Rang 발밑 그림자는 남지 않아 `clearFloorShadow`가 필요 없었다. 17프레임 모두 발이 기준선(y=360)에 있고, 정지 프레임 크기가 달리기와 맞는다. `backgroundTolerance`는 조정하지 않았다(기본 40).
  - 검증: `test:scripts` 13 passed(기존 6 + 새 7). `assets:squad:check` exit 0(프레임 1개를 변조하면 exit 1, 복원하면 0). `assets:validate` exit 0. `npm test` 366 passed. `lint`·`typecheck` 0 오류. 85프레임 모두 384×384 WebP, 알파 있음, 합계 약 5.2MB.

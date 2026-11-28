# Task: T01 Generation Kit

## Status: done

## Goal
사용자가 ChatGPT 이미지 생성으로 5명의 뒷모습 모션 시트를 만들 수 있도록 세 가지를 준비한다. (1) 업로드용 참조 패널 크롭 이미지 5장, (2) 생성 시트와 추출 스크립트가 공유하는 레이아웃 계약, (3) 캐릭터별 프롬프트와 승인 체크리스트를 담은 한국어 가이드 문서. 이것이 있어야 T02의 사용자 생성·승인과 T03의 추출이 같은 규격을 따른다.

## Decision Summary
- D07: 시트 1장 = BACK RUN 8컷 + BACK ATTACK 8컷 + BACK REFERENCE 1장. D08: ChatGPT, 참조 이미지 업로드, Claude는 프롬프트와 칸 규격 작성.
- 원본 `assets/character/reference/*-motion-study.png`와 `stellive_sd_masters_512x512/*`는 읽기만 하고 절대 덮어쓰지 않는다.

## Implementation

### I01. 레이아웃 계약 모듈

- Related Files:
  - `scripts/squad-back-sheet-layout.mjs` :: `SQUAD_SHEETS`, `BACK_SHEET_SIZE`, `REFERENCE_PANEL_RECT`, `DEFAULT_BACK_BANDS`, `BACK_FRAME_COUNTS` — 생성 시트 규격과 캐릭터 목록의 단일 출처; new
  - `scripts/motion-study-layout.mjs` :: `MOTION_SHEETS` — slug·accentColor 참고용; read-only

#### Details
- **Signatures & Types** (JSDoc, ESM, 기존 `scripts/*.mjs` 스타일):
  ```js
  /** @typedef {{left:number,top:number,width:number,height:number}} Rect */
  /** @typedef {{top:number,bottom:number}} Band */
  /** @typedef {{id:string,slug:string,displayName:string,motionStudyPath:string,masterPath:string,
   *   referencePanelPath:string,backSheetPath:string,backgroundTolerance?:number,
   *   bands?:Partial<Record<'run'|'attack'|'reference',Band>>,mergeGapPx?:number}} SquadSheet */

  export const BACK_SHEET_SIZE = Object.freeze({ width: 1536, height: 1024 });
  export const REFERENCE_PANEL_RECT = Object.freeze({ left: 0, top: 828, width: 670, height: 196 });
  // Equal thirds so the standing reference pose fits at the same scale as the running poses.
  export const DEFAULT_BACK_BANDS = Object.freeze({
    run: Object.freeze({ top: 0, bottom: 341 }),
    attack: Object.freeze({ top: 341, bottom: 682 }),
    reference: Object.freeze({ top: 682, bottom: 1024 }),
  });
  export const BACK_FRAME_COUNTS = Object.freeze({ run: 8, attack: 8, reference: 1 });
  /** @type {readonly SquadSheet[]} */
  export const SQUAD_SHEETS = Object.freeze([ /* 5 entries below */ ]);
  ```
- **Data & Schema Fields** (`SQUAD_SHEETS`, 이 순서 그대로):
  | id | slug | displayName | masterPath 파일명 |
  | --- | --- | --- | --- |
  | `player-default` | `aokumo-rin` | Aokumo Rin | `01_aokumo_rin_master.png` |
  | `goth-student` | `shizuki-toa` | Shizuki Toa | `02_shizuki_toa_master.png` |
  | `cogane-rang` | `cogane-rang` | Cogane Rang | `07_kogane_rang_master.png` |
  | `hanayo-hiyori` | `hanayo-hiyori` | Hanayo Hiyori | `06_hanayo_hiyori_master.png` |
  | `tokino-mary` | `tokino-mary` | Tokino Mary | `08_tokino_merry_master.png` |
  - `motionStudyPath`: `assets/character/reference/${slug}-motion-study.png`
  - `masterPath`: `assets/character/reference/stellive_sd_masters_512x512/${파일명}`
  - `referencePanelPath`: `assets/character/reference/squad/${slug}-reference-panel.png`
  - `backSheetPath`: `assets/character/reference/squad/${slug}-back-motion.png` (T02에서 사용자가 저장할 위치)
  - `backgroundTolerance`, `bands`, `mergeGapPx`는 지금 넣지 않는다. T03에서 실제 시트를 보고 필요한 캐릭터에만 추가하는 per-sheet override다.
- **Execution Flow / Logic**: 상수만 export한다. 부수효과 없음.

### I02. 참조 패널 크롭 스크립트

- Related Files:
  - `scripts/build-squad-reference-crops.mjs` :: `buildReferenceCrops(checkOnly: boolean): Promise<void>` — 모션 스터디 하단 REFERENCE 패널(FRONT/SIDE/BACK)을 잘라 업로드용 PNG 생성; new
  - `assets/character/reference/squad/*-reference-panel.png` — 생성물 5개; new
  - `package.json` :: `scripts` — `"assets:squad-refs": "node scripts/build-squad-reference-crops.mjs"`, `"assets:squad-refs:check": "node scripts/build-squad-reference-crops.mjs --check"`, `"test:scripts": "node --test \"scripts/*.test.mjs\""` 추가; modify
    - `test:scripts`가 필요한 이유: `npm test`(vitest)는 `src/**/*.test.{ts,tsx}`만 실행해서 `scripts/*.test.mjs`(기존 `motion-study-layout.test.mjs` 6개 포함)는 지금까지 수동 실행이었다.
    - glob은 따옴표로 감싸 셸이 아닌 Node가 펼치게 한다(Windows cmd와 POSIX sh에서 동일하게 동작, Node 22 지원). 2026-11-27에 `node --test "scripts/*.test.mjs"` 실행 결과 6 passed를 확인했다.
    - `npm test`에 합치지 않고 별도 스크립트로 둔다. 기존 `test` 동작을 바꾸지 않기 위해서다.

#### Details
- **Execution Flow / Logic**:
  1. Precondition: 각 `sheet.motionStudyPath`에 대해 `sharp(path).metadata()`가 정확히 1536×1024여야 한다. 아니면 `throw new Error(\`${sheet.slug}: motion study must be 1536x1024, got ${w}x${h}\`)`.
  2. Core: `sharp(path).extract(REFERENCE_PANEL_RECT).png({ compressionLevel: 9 }).toBuffer()`.
  3. Write: `checkOnly === false`이면 `fs.mkdir(dirname, { recursive: true })` 후 `referencePanelPath`에 쓴다. `checkOnly === true`이면 파일이 없거나 바이트가 다르면 `throw new Error(\`${path} is missing or stale. Run npm run assets:squad-refs.\`)`(기존 `build-motion-atlases.mjs`의 `saveOrCheck`처럼 `Buffer.equals` 비교).
  4. Return: 처리한 경로를 `console.log`로 한 줄씩 출력.
  - 진입 가드는 기존 스크립트와 동일: `if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { await buildReferenceCrops(process.argv.includes('--check')); }`
- 생성 후 5장을 직접 열어 FRONT/SIDE/BACK 세 그림과 라벨이 모두 들어 있고 잘리지 않았는지 확인한다. 잘렸으면 `REFERENCE_PANEL_RECT`만 조정한다(전 캐릭터 공통값 유지, 폭은 최대 700).

### I03. 생성 가이드 문서

- Related Files:
  - `docs/squad-back-sheet-guide.md` :: 한국어 가이드; new
  - `assets/character/reference/*-motion-study.png` — 외형 확인용(작성 전 5장을 모두 열어 본다); read-only

#### Details
- 문서 구성(제목 순서 고정):
  1. **목적**: 분신 대행진 모드용 뒷모습 시트 5장, D07 구성 요약.
  2. **준비물(캐릭터마다 3장 업로드)**: `motionStudyPath`, `referencePanelPath`, `masterPath`.
  3. **출력 규격(필수)**:
     - 가로 1536×1024 PNG. ChatGPT에서 "landscape 1536x1024"를 지정한다.
     - 배경은 순백(#FFFFFF) 단색. 칸 테두리, 격자, 글자, 라벨, 제목, 바닥 그림자, 먼지, 반짝이, 탄환·마법 이펙트를 모두 넣지 않는다.
     - 캔버스를 위아래 3등분한다. 각 행 높이는 약 341px이고, 각 포즈의 키는 행 높이 안(약 300px 이하)에 들어와야 한다.
     - 1행(y 0~341): 뒷모습 달리기 8포즈. 왼쪽부터 순서대로, 폭 약 192px 칸마다 하나씩 일정 간격으로, 서로 닿지 않게(최소 12px 간격) 둔다.
     - 2행(y 341~682): 소품을 앞(화면 안쪽)으로 겨누며 달리는 뒷모습 8포즈. 1행과 같은 간격이다.
     - 3행(y 682~1024): 가운데에 서 있는 뒷모습 1장.
     - 모든 포즈는 같은 크기와 같은 발 높이로, 카메라가 캐릭터 바로 뒤에서 약간 위에서 본 시점으로 그린다.
  4. **캐릭터별 프롬프트**: 아래 공통 영어 프롬프트에 캐릭터 블록을 끼운 완성본 5개를 각각 코드 블록으로 싣는다.
     - 공통 프롬프트 골격:
       ```text
       Using the uploaded motion study, reference panel and character master as the exact design source,
       draw a clean sprite sheet of {NAME} seen from directly BEHIND (back view, camera slightly above),
       in the same chibi SD proportions, line art and soft cel shading as the motion study.
       Canvas: landscape 1536x1024, pure flat white background (#FFFFFF).
       Row 1 (top third): 8 frames of a back-view running cycle, left to right, evenly spaced, not touching.
       Row 2 (middle third): 8 frames of a back-view running cycle while {ATTACK_POSE}, evenly spaced, not touching.
       Row 3 (bottom third): 1 standing back-view pose, centered.
       In row 1 the character {RUN_POSE}.
       Keep every frame the same scale and the same foot baseline. Keep costume, hair and prop identical to the references:
       {APPEARANCE}.
       Do NOT draw any text, labels, titles, borders, grid lines, cell boxes, floor shadows, dust, sparkles, motion lines,
       projectiles or magic effects. Do not crop any part of the character or prop.
       ```
     - 캐릭터 블록(작성 전 각 모션 스터디의 FRONT/SIDE/BACK과 PROP 칸을 직접 보고 외형 문구를 확인·보정한다):
       | 캐릭터 | APPEARANCE 초안 | RUN_POSE | ATTACK_POSE |
       | --- | --- | --- | --- |
       | Aokumo Rin | long silver-white twin tails with blue streaks and dark blue ribbons, frilled maid headdress, navy and royal-blue maid dress with white frills and apron, white socks, blue shoes | holds a wooden broom low at her side in one hand | pointing the wooden broom forward with both hands like a wand |
       | Shizuki Toa | long black-purple hair in low twin tails with white hair ties, black blazer, purple plaid skirt, magenta bow, black socks and shoes | carries a purple shotgun on her shoulder | aiming the purple shotgun forward with both hands |
       | Cogane Rang | messy silver-grey hair with tiger ears and golden bells, white kimono-style sleeves, brown and gold outfit, striped tiger tail | carries a black spiked club with a bell and chain over her shoulder | thrusting the black spiked club forward with both hands |
       | Hanayo Hiyori | long light-brown twin tails fading to pink, large white bow with a cherry blossom, white and pink frilly dress with plaid skirt and sheer cape | holds a black birdcage with a pink spirit flame at her side | holding the black birdcage raised forward with both hands |
       | Tokino Mary | long blonde hair with a black-and-teal ribbon and gold button clip, black-and-white gothic lolita dress with teal bows, striped socks | hugs a brown teddy bear with an eye patch under one arm | holding the brown teddy bear out forward with both hands |
  5. **저장 위치**: `backSheetPath` 경로와 파일명을 캐릭터별 표로 싣는다. 다른 이름으로 저장하면 T02 검사에서 실패한다는 점도 적는다.
  6. **승인 체크리스트**(T02와 동일 문구):
     - [ ] 1536×1024, 순백 배경, 글자·테두리·그림자·이펙트 없음
     - [ ] 1행 8포즈가 모두 뒷모습 달리기이고, 다리가 번갈아 나오는 자연스러운 순서
     - [ ] 2행 8포즈가 모두 뒷모습이며, 소품을 앞으로 겨눔
     - [ ] 3행에 서 있는 뒷모습 1장
     - [ ] 머리색·머리 모양·장식·의상·소품이 원본과 같음(원본에 없는 무기나 장식 없음)
     - [ ] 포즈끼리 닿지 않고, 그림 일부가 캔버스 밖으로 잘리지 않음
     - [ ] 17포즈의 크기와 발 높이가 비슷함
  7. **다시 생성하는 요령**: 전체 재생성보다 "Keep everything, but redraw frame 5 of row 2 so that…"처럼 부분 수정을 요청한다. 흰 배경이 회색이 되면 "pure white #FFFFFF background"를 다시 강조한다. 예전 AI 초안이 포즈 변형과 배경 찌꺼기로 탈락한 이력(`2026-10-26-rin-unified-motion.md`)도 적는다.
  8. **다음 단계**: 5장을 모두 저장하면 Claude에게 "T02 진행해줘" 또는 "current 보고 이어서 해줘"라고 말한다.

## Acceptance Criteria
- [x] `assets/character/reference/squad/`에 `*-reference-panel.png` 5장이 생기고, 각 이미지에 FRONT·SIDE·BACK 그림이 잘리지 않고 들어 있다.
- [x] `npm run assets:squad-refs:check`가 성공한다.
- [x] `npm run test:scripts`가 기존 script 테스트를 실행하고 통과한다.
- [x] `docs/squad-back-sheet-guide.md`에 캐릭터별 완성 프롬프트 5개, 저장 경로 표, 체크리스트가 있다.
- [x] 원본 모션 스터디와 512 원본 파일의 git diff가 없다.

## Validation
- `node scripts/build-squad-reference-crops.mjs` — 5개 경로 출력
- `npm run assets:squad-refs:check` — 종료 코드 0
- `npm run test:scripts` — 기존 `motion-study-layout.test.mjs` 6 passed
- `git status --short assets/character/reference` — 새 `squad/` 폴더만 추가되고 기존 파일은 변경 없음
- `npm run lint && npm run typecheck` — 기존과 동일하게 통과(.mjs는 lint 대상이 아님)

## Commit Message
```text
docs(squad): add back-view sheet generation kit

Plan: 2026-11-27-clone-march-mode
Phase: P01-back-view-art
Task: T01-generation-kit

- Add the shared back-sheet layout contract and reference panel crop script
- Add five upload-ready reference panels and npm asset scripts
- Add npm run test:scripts so node:test suites under scripts/ run with one command
- Add the Korean ChatGPT generation guide with per-character prompts and checklist
- Include the clone-march decisions, plan and phase documents
```
(이 커밋에 `.memory/decisions/2026-11-27-clone-march-mode.md`, `.memory/plans/2026-11-27-clone-march-mode.md`, `.memory/phases/2026-11-27-clone-march-mode/**`, `.memory/current.md`도 함께 포함한다.)

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - 참조 패널 5장을 쌓아 시각 검토했다. 5장 모두 FRONT·SIDE·BACK이 잘리지 않아 `REFERENCE_PANEL_RECT`는 조정하지 않았다. Toa·Hiyori 패널 오른쪽 끝에 이웃 패널(COLOR/PROP) 가장자리가 조금 보이지만, 업로드용 참조라 그대로 둔다. Mary 시트는 패널 머리글이 위쪽에 있어 "REFERENCE" 라벨이 잘리지만 그림과 FRONT/SIDE/BACK 라벨은 온전하다.
  - 프롬프트의 외형 문구는 패널을 보고 보정했다. Rin은 빗자루 손잡이가 어두운 색, Toa는 흰 털 머리끈과 유령 장식 산탄총, Rang은 검은 크롭톱·흰 다리 감개, Hiyori는 몸 주변 영혼불꽃 제외 문구 추가, Mary는 등 뒤 큰 검은 리본.
  - 검증 결과: `assets:squad-refs:check` exit 0, 패널 하나를 숨기면 exit 1(오류 메시지 확인) 후 복원하면 exit 0. `test:scripts` 6 passed. `lint`·`typecheck` 오류 0. 원본 png diff 없음.

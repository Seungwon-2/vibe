# Task: T01 히요리 원본 모션과 의상 비교

## Status: pending

## Goal

모든 등록 컷과 실제 재생 경로를 비교해 어떤 컷의 어느 부분을 고쳐야 하는지 기록한다.

## Decision Summary

- 의상의 구조는 첨부 정면 전신을 따르고, 선택창 초상은 색과 얼굴 인상의 비교 자료로 사용한다.
- 승리와 달리기를 우선으로 두고, 토아는 동작 단계와 관절 비교에 사용한다.

## Implementation

### I01. 기준 자료와 실제 재생 경로

- `public/assets/character/game-motion/hanayo-hiyori/detail/` 읽기. 투명 PNG 768×768. `idle-01`, `run-01`~`12`, `jump`, `double-jump`, `slide`, `hurt`, `victory`, `game-over` 각 `01`~`06`. 총 49컷.
- 같은 경로 아래 `detail-gameplay/` 읽기. 파일명 stem이 같은 투명 WebP 512×512.
- `src/game/characters/characterDetailMotion.ts`의 `getCharacterDetailAnimations(id: CharacterId)`, `src/game/runner/RunnerDetailMotion.ts`의 `update(deltaMs: number, countdownElapsedMs: number | null): void`, `src/game/runner/RunnerScene.ts`의 `preload(): void`를 읽는다. 히요리는 별도 출발 상세 컷이 없고 카운트다운 대기에서 달리기 첫 컷으로 이어진다. 더블점프 하강에 상세 06컷을 사용한다.
- `src/app/screens/CharacterSelect.tsx`와 `src/app/components/CharacterPreview.tsx`를 읽는다. 선택창은 승리 `01→02→03→04→05→06`을 0.8배로 1회 재생하고 06을 유지한다. 인게임 승리 6컷도 따로 비교한다.
- 의상과 얼굴의 기준은 앞서 첨부된 정면 전신과 `public/assets/character/selector-art/roster/hanayo-hiyori-full.webp`, 메인 일러스트의 `.memory/reviews/stella-runner-dawn-city/art-revision-9/hiyori-costume-target.png`다. 등불 세부는 `.memory/reviews/stella-runner-dawn-city/art-revision-2/hiyori-lantern-source.png`로 대조한다. 얼굴 카드는 화면에서 같은 인상인지 확인하는 대상이다.
- 토아 원본은 `public/assets/character/game-motion/goth-student/detail/`에서 같은 동작을 읽는다. 머리 대 몸 비율, 어깨·골반·무릎 높이, 지지발을 비교하며 의상 묘사의 기준으로 가져오지 않는다.

### I02. 문제 컷 판정 및 자료 작성

- 이 Phase 아래 `review/baseline/findings.md`, `review/baseline/sheet.webp`, `review/baseline/index.html`을 신규 작성한다. 96×96 게임 크기와 확대 크기를 제공하고 PNG 기준 중심은 (384, 720), 96px 표시 기준은 (48, 90)으로 고정한다. 카메라 패닝이나 프레임별 자동 자르기로 움직임을 상쇄하지 않는다.
- `findings.md`에 동작 ID, 프레임 번호, 앞뒤 컷, 의상 또는 동작 문제, 기준 이미지, 수정 판정, 이유, 우선순위, 원본 SHA-256을 기록한다. 정상 컷도 어떤 동작이 검토됐는지 표시한다.
- 의상 체크는 목의 칼라와 가슴 프릴 및 리본, 어깨에서 이어지는 긴 소매, 허리 벚꽃, 흰색·연보라 겹치마와 긴 뒷자락, 격자 장식, 스타킹·신발, 머리의 벚꽃과 분홍 그라데이션, 등불의 고리·창살·분홍 불빛을 포함한다. 가려진 소품과 갑자기 나타나거나 없어지는 소품을 구분한다.
- 동작 체크는 달리기 12→01 연결, 두 다리의 교차와 접지, 점프 정점과 착지, 슬라이드 진입·유지·기상, 피격 방향, 승리 마지막 포즈를 포함한다. 승리 05의 가로 확장과 낮아지는 자세는 이미 관찰한 사례로 넣고 03~06의 연결을 재확인한다.
- 누락 또는 크기 불일치가 있으면 정확한 경로를 기록한다. 원본 읽기와 검토 파일 작성까지 수행한다.

## Acceptance Criteria

- [ ] 49컷, 실제 출발, 얼굴 카드와 전신 초상의 비교 근거가 남는다.
- [ ] 우선 보정 컷과 상태별 문제를 프레임 번호로 확인할 수 있다.

## Validation

- `node scripts/build-runner-detail.mjs --check`로 현행 PNG와 WebP의 일치 기준을 확인한다.
- `npm run dev -- --host 127.0.0.1` 실행 중 `/.memory/phases/2026-11-29-hiyori-sprite-polish/P01-hiyori-motion/review/baseline/`에서 이미지·재생을 확인한다.

## Commit Message

```text
docs(character): audit Hiyori costume and motion frames

Plan: 2026-11-29-hiyori-sprite-polish
Phase: P01-hiyori-motion
Task: T01-audit-hiyori-motion

- 전체 동작과 선택 화면의 기준 프레임 및 문제 컷 기록
```

## Progress

- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending

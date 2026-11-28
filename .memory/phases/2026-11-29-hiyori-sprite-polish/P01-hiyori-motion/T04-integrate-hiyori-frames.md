# Task: T04 확정된 프레임을 로컬 게임에 반영

## Status: pending

## Goal

선택창과 실제 달리기가 확정된 히요리 프레임을 같은 구도와 색으로 읽도록 배치해 검증한다.

## Decision Summary

- 원본 PNG와 인게임 WebP는 같은 프레임에서 파생한다. 검토에서 확정한 basename만 교체한다.
- 선택창과 인게임은 기존 승리 6컷 재생 순서를 기준으로 검증한다.

## Implementation

### I01. 프레임 교체와 변환

- 입력은 `review/priority/manifest.json`과 `review/remaining/manifest.json` 및 각각의 `candidate/`다. 스키마는 `characterId: "hanayo-hiyori"`, `width: 768`, `height: 768`, `pivot: {x:384,y:720}`, `frames: {file: string, originalSha256: string, candidateSha256: string, reason: string}[]`다.
- `public/assets/character/game-motion/hanayo-hiyori/detail/<file>`와 `detail-gameplay/<stem>.webp`를 수정한다. 후보 SHA-256, 대상 원본 SHA-256, 투명도, 크기, 파일명과 중복을 먼저 검사한다. 현재 바이트가 후보와 이미 같으면 재적용을 건너뛴다. 다른 원본이면 덮어쓰기를 멈추고 차이를 기록한다.
- 원본을 확보하고 준비된 파일을 교체한다. `node scripts/build-runner-detail.mjs`로 768→512 Lanczos3 무손실 WebP를 생성한다. 이 스크립트는 토아도 처리하므로 실행 전 기준 검증을 먼저 하고 토아 및 미수정 히요리 컷의 SHA-256을 실행 전후에 비교한다. 변환 또는 검증 실패 시 교체한 원본과 파생본을 함께 복구한다.
- `src/app/screens/CharacterSelect.tsx`와 `src/app/screens/CharacterSelect.test.tsx`에서 6컷 순서와 마지막 포즈 유지가 맞는지 확인한다. 선택창은 기존 0.8배 1회 재생을 사용한다.
- `src/game/characters/characterDetailMotion.ts`의 `getCharacterDetailAnimations`, `src/game/runner/RunnerScene.ts`의 `preload`, `src/game/runner/RunnerDetailMotion.ts`의 `update`가 같은 stem을 읽는지 확인한다. 384px 카탈로그 프레임과 런타임 아틀라스는 로딩 문제나 실제 대체 표시가 확인될 때만 후속 조치로 남긴다.

### I02. 결과 기록

- `review/integration.md`에 확정 번호, 원본·변환본·서버 응답 해시, 동작별 실제 확인 범위와 미확인 항목을 기록한다. 선택창에서는 히요리 재선택 시 재생이 다시 시작되고 마지막 포즈를 유지하는지 확인한다. 인게임에서는 달리기, 공중, 슬라이드, 피격, 승리 또는 실패를 비교 자료와 대조한다.

## Acceptance Criteria

- [ ] 선택창과 게임의 PNG/WebP 원본 계열이 일치한다.
- [ ] 기존 콜라이더와 애니메이션 타이밍에서 정상 작동하고 관련 없는 원본 해시가 같다.

## Validation

- `node scripts/build-runner-detail.mjs --check`
- `npm run build`, `npm run lint`, `npm test`
- `npm run dev -- --host 127.0.0.1`에서 일반 선택·플레이 화면, 그리고 변경된 두 URL의 응답을 확인한다.

## Commit Message

```text
art(character): integrate approved Hiyori animation frames

Plan: 2026-11-29-hiyori-sprite-polish
Phase: P01-hiyori-motion
Task: T04-integrate-hiyori-frames

- 확정 PNG와 인게임 무손실 WebP 적용 및 정상 진입 경로 검증
```

## Progress

- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending

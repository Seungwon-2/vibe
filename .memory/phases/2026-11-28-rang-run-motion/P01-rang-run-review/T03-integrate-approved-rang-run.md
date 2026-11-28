# Task: T03 승인된 랑 달리기 로컬 반영

## Status: in_progress

## Goal

사용자가 승인한 달리기 후보를 기존 경로에 반영해 개발 서버와 빌드에서 불러오는 것을 확인한다.

## Decision Summary

- 승인된 후보 리비전의 파일을 기존 상세 프레임 경로에 교체한다. 게임은 기존 20fps와 프레임 순서를 사용한다.

## Implementation

### I01. 검증 후 적용

- Related Files
  - `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/revision-13/candidate/manifest.json`, `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/revision-13/candidate/run-NN.png` 읽기
  - `public/assets/character/game-motion/cogane-rang/detail/run-NN.png` 중 승인된 컷 수정
  - `src/game/characters/characterDetailMotion.ts` :: `getCharacterDetailAnimations`, `src/game/runner/runnerDetailMotion.ts` :: `RunnerDetailMotion.update` 읽기
  - `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/revision-13/notes.md` 반영·검증 결과 추가

#### Details

- **스키마**는 후보 13의 `characterId`, `revision`, `width`, `height`, `pivot`와 `frames[].number`, `file`, `originalSha256`, `candidateSha256`를 사용한다. 승인 컷 번호를 후보의 번호·파일명과 대조한다. 상세 파일의 768×768 크기와 (384, 720) 기준점을 사용한다.
- **사전 검사**는 후보 해시 및 경로와 현재 게임 파일 해시를 전부 확인한다. 원본이나 승인 후보 해시와 다른 파일이 있으면 어느 파일이 바뀌었는지 보고한다. 이미 같은 후보가 설치된 컷은 건너뛴다.
- **적용**은 원본 바이트를 확보하고 대상과 같은 파일시스템에서 준비한 뒤 교체한다. 중간 실패 시 교체된 파일을 원본으로 복구한다. 개발 서버와 `dist/assets/character/game-motion/cogane-rang/detail/`의 승인 컷 해시를 대조하고, 수정 대상 밖 12컷 중 나머지와 같은 폴더의 슬라이드·복귀 프레임 해시를 적용 전후에 대조한다.

## Acceptance Criteria

- [x] 사용자 승인 내역과 일치하는 런타임 컷을 로컬 개발 서버와 빌드가 제공한다.
- [ ] 랑을 선택해 정상 달리기와 슬라이드 후 복귀를 확인하고, 브라우저 검증 범위를 기록한다.

## Validation

- `npm test`, `npm run build`, `npm run lint`, `npm run assets:validate`를 실행해 모두 통과하는지 확인한다.
- `npm run dev -- --host 127.0.0.1`로 서버를 실행하거나 기존 서버를 사용한다. 일반 선택·플레이 경로에서 랑의 달리기와 슬라이드 복귀를 확인하고 실제 확인 범위를 기록한다.

## Commit Message

```text
art(character): apply approved Rang run frames

Plan: 2026-11-28-rang-run-motion
Phase: P01-rang-run-review
Task: T03-integrate-approved-rang-run

- 승인된 컷을 로컬 게임의 상세 경로에 교체
- 개발 서버·빌드 해시와 재생 검증 기록
```

## Progress

- [x] 작업 완료
- [ ] 검증 통과
- commit: pending

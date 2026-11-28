# Task: T03 나머지 동작의 의상과 연결 보정

## Status: pending

## Goal

대기, 출발, 슬라이드, 점프, 더블점프, 피격, 게임 오버의 확인된 문제 컷을 먼저 정한 의상 기준으로 정리한다.

## Decision Summary

- 기존 프레임 번호와 물리 타이밍을 유지하고 어색함이 확인된 컷만 바꾼다.
- 선택창 얼굴 카드와 전신 초상 사이에 의상이나 얼굴이 실제로 충돌하는 경우 비교 기록에 남긴다.

## Implementation

### I01. 상태별 보정

- `review/baseline/findings.md`, `review/priority/notes.md`, `public/assets/character/game-motion/hanayo-hiyori/detail/`를 읽는다. 수정 후보 경로는 `review/remaining/candidate/<stem>-NN.png`다.
- `idle-01`에서 `run-01`로 바뀔 때 골반과 얼굴 방향을 비교한다. 별도 `start` 상세 파일은 현재 없으므로 기존 연결 컷부터 고친다. `slide-01`~`06`은 소매·머리카락이 앞으로 뒤집히는지와 기상 방향을 확인한다. `jump-01`~`06`과 `double-jump-01`~`06`은 몸통 회전과 다리 가려짐을 확인한다. 더블점프 하강에는 06이 유지되므로 치맛자락과 옆얼굴이 그 컷에서도 읽히도록 한다. `hurt` 및 `game-over` 각 6컷에서 반응 방향, 눈·표정, 손과 소매 연결, 등불의 실루엣을 확인한다.
- 의상은 앞서 첨부된 정면 전신과 `public/assets/character/selector-art/roster/hanayo-hiyori-full.webp`, 메인 일러스트의 `.memory/reviews/stella-runner-dawn-city/art-revision-9/hiyori-costume-target.png`를 기준으로 삼는다. 토아의 같은 동작을 머리 대 몸 비율과 관절의 기준으로 삼고, 히요리 원본의 얼굴·팔레트·명암을 유지한다. PNG는 768×768 투명이고 원본 피벗 (384, 720)을 유지한다. 수정된 소품이 지면 또는 신체를 관통하던 부분이 해결됐는지 96px에서 확인한다.
- `review/remaining/manifest.json`에 `characterId: "hanayo-hiyori"`, `width: 768`, `height: 768`, `pivot: {x:384,y:720}`, `frames: {file: string, originalSha256: string, candidateSha256: string, reason: string}[]`를 기록한다. 문제 없는 동작은 빈 후보를 생산할 필요 없이 `review/remaining/notes.md`에 판단을 남긴다.

### I02. 재생과 범위 확인

- `review/remaining/index.html`에 대기→달리기, 달리기→슬라이드→달리기, 점프→하강 및 연속 더블점프의 실제 연결과 피격·실패를 표시한다. 런타임 재생 배열은 `src/game/runner/RunnerScene.ts`의 애니메이션 등록과 `src/game/runner/RunnerDetailMotion.ts`의 상세 컷 선택을 사용한다. 정지컷과 느린 재생을 함께 제공한다.
- 등불과 보호막이 겹치는지는 `.memory/reviews/hiyori-blossom-guard/index.html` 및 `src/game/visuals/hiyoriGuardArt.ts`로 대조한다. 보호막 코드, 콜라이더 및 패시브 수치는 후보 범위 밖으로 둔다. 얼굴 카드나 초상화 자체에 재작화가 필요하면 관찰 근거를 기록해 별도로 확인한다.

## Acceptance Criteria

- [ ] 일곱 동작 구간의 전후 연결과 의상 판정이 남아 있다.
- [ ] 수정된 컷은 파일명, 이유, 원본과 후보 해시로 확인할 수 있다.

## Validation

- `npm run dev -- --host 127.0.0.1`에서 `review/remaining/index.html`의 전후 재생을 확인한다.
- `Get-FileHash -Algorithm SHA256`으로 매니페스트와 실제 파일을 대조한다.

## Commit Message

```text
art(character): prepare Hiyori action frame corrections

Plan: 2026-11-29-hiyori-sprite-polish
Phase: P01-hiyori-motion
Task: T03-polish-remaining-clips

- 점프와 슬라이드 등 나머지 동작의 확인된 문제 컷 후보 준비
```

## Progress

- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending

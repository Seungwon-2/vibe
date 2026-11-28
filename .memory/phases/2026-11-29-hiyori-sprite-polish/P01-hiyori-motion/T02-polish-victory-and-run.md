# Task: T02 승리·달리기 우선 보정 후보

## Status: pending

## Goal

선택창 승리와 인게임 달리기에서 가장 눈에 띄는 연결을 같은 의상 기준으로 보정해 전후 재생을 제공한다.

## Decision Summary

- 선택창 승리 05컷과 앞뒤 연결을 우선 검토한다. 원본과 후보는 모두 6컷 재생을 기준으로 비교한다.
- 달리기의 보폭과 속도를 유지하고 앞뒤 발이 읽히도록 손본다.
- 정면 전신샷과 메인 일러스트를 의상과 소품에 사용한다. 신체 비율과 관절은 토아, 색과 명암은 기존 히요리 프레임을 기준으로 삼는다.

## Implementation

### I01. 제작 범위와 후보 형식

- 입력은 같은 Phase의 `review/baseline/findings.md`와 `public/assets/character/game-motion/hanayo-hiyori/detail/`다. `victory-03`~`06`은 앞뒤 컷과 함께 확인한다. 달리기 01~12는 전체 주기로 검토하고 토아의 대응 컷을 기준으로 접지, 양쪽 다리 교대와 12→01 연결을 맞춘다.
- 후보는 `review/priority/candidate/<stem>-NN.png`에 저장한다. 히요리 원본을 ImageGen 편집 대상으로 제공한다. 토아 같은 번호의 컷은 비율과 표현 기준이다. 프롬프트는 `review/priority/prompts.md`에 기록한다.
- 768×768 투명 PNG, 오른쪽 진행, (384, 720)에 중심·발 기준을 둔다. 접지 컷은 인접 원본과 발 기준을 맞추고 공중 동작의 발 높이는 자연스러운 궤적에 남긴다. 겹치마의 앞뒤, 소매 방향, 머리카락의 지연, 꽃 장식과 등불의 가려짐을 연결해서 확인한다.
- `review/priority/manifest.json`의 스키마는 `characterId: "hanayo-hiyori"`, `width: 768`, `height: 768`, `pivot: {x: 384, y: 720}`, `frames: {file: string, originalSha256: string, candidateSha256: string, reason: string}[]`다. 파일명은 현재 `detail/` 경로의 basename과 같다. 변경한 컷만 넣는다.

### I02. 비교 재생

- `review/priority/index.html`에서 원본과 후보를 같은 기준선·배율로 비교한다. 달리기는 12컷을 20fps로 반복하고, 인게임 승리 10fps와 선택창 승리 8fps에서 각각 6컷 재생 후 마지막 컷을 유지한다.
- 의상은 `public/assets/character/selector-art/roster/hanayo-hiyori-full.webp`와 `.memory/reviews/stella-runner-dawn-city/art-revision-9/hiyori-costume-target.png`를 비교한다. 윤곽선·명암은 `public/assets/character/game-motion/goth-student/detail/`의 대응 컷에서 확인한다.
- 후보가 원본보다 이어짐이 나쁘거나 의상 요소가 새로 틀어지면 후보에서 제외하고 `review/priority/notes.md`에 이유를 기록한다. 승인 전 런타임 파일을 덮어쓰지 않는다.

## Acceptance Criteria

- [ ] 선택창과 인게임의 승리 6컷 전후를 볼 수 있는 재생 자료가 있다.
- [ ] 달리기 12→01 전환과 승리 착지에서 갑작스러운 폭 변화나 의상 점프를 확인할 수 있다.

## Validation

- `npm run dev -- --host 127.0.0.1`에서 `review/priority/index.html`을 열어 96px·확대·정지컷을 확인한다.
- `Get-FileHash -Algorithm SHA256`으로 후보·원본 바이트를 매니페스트와 대조한다.

## Commit Message

```text
art(character): prepare Hiyori victory and run candidates

Plan: 2026-11-29-hiyori-sprite-polish
Phase: P01-hiyori-motion
Task: T02-polish-victory-and-run

- 캐릭터 선택과 달리기의 보정 후보 및 비교 재생 준비
```

## Progress

- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending

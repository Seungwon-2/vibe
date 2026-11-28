# Task: T01 토아·랑 원본 비교

## Status: done

## Goal

랑의 달리기에서 어색해 보이는 구간을 20fps 재생과 프레임 정지 화면으로 확인하고, 얼굴 카드·초상에서 유지할 특징을 기록한다.

## Decision Summary

- 토아는 달리기 리듬과 신체 비율의 비교 기준이다. 랑의 고유한 체형과 실루엣은 보정 기준으로 기록한다.

## Implementation

### I01. 실제 게임 에셋으로 비교판 제작

- Related Files
  - `src/game/characters/characterDetailMotion.ts` :: `getCharacterDetailAnimations(id: CharacterId): DetailAnimations` 읽기
  - `src/game/runner/runnerAnimationConfig.ts` :: `getRunnerAnimationPlayback`의 run 20fps 읽기
  - `public/assets/character/game-motion/cogane-rang/detail/run-01.png`~`run-12.png`, `public/assets/character/game-motion/goth-student/detail/run-01.webp`~`run-12.webp` 읽기
  - `src/app/screens/characterSelectArt.ts` :: `getCharacterSelectFaceUrl(character: CharacterDefinition): string`, `src/game/characters/characterCatalog.ts` :: `getCharacter('cogane-rang').portraitUrl` 읽기
  - `public/assets/character/selector-art/roster/cogane-rang-face.webp`, `public/assets/character/selector-art/cogane-rang.webp` 읽기
  - `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/baseline/run-review.html`, `comparison.png`, `findings.md` 생성

#### Details

- **데이터**는 캐릭터 ID별 12컷을 1~12 순으로 담는다. 컷 필드는 번호(정수), 경로(문자열), 원본 너비·높이(각 768px)다. 관찰표는 컷 번호, 왼발·오른발 상태(접지·이동·가림·판단 보류), 눈·골반 높이(px 또는 빈칸), 관찰 내용(문자열)을 담는다.
- **재생**은 두 스프라이트를 동일 시간축에서 컷당 50ms로 반복하고 일시정지·이전·다음 버튼을 제공한다. 768×768 원본의 (384, 720)에 해당하는 96×96 논리 캔버스의 (48, 90) 기준점을 같은 위치에 두고, 확대 표시에서도 비례를 유지한다. 공중 컷의 발을 선에 붙이거나 프레임별로 중심을 재정렬하면 원래 상하 움직임을 숨기므로 실제 캔버스 배치를 사용한다.
- **비교**는 좌우 발이 엇갈리는 순간, 지지 발이 미끄러져 보이는 순간, 상체와 골반이 내려갔다 올라오는 타이밍, 12→1 연결에 집중한다. 머리·골반은 유사한 보행 단계끼리 비교하고 귀·꼬리·장식의 외곽선은 신장 측정에서 제외한다. 얼굴 카드와 초상에서는 머리·눈·귀·의상 색과 장식을 확인한다.
- **오류 처리**는 프레임 누락·중복이나 파일을 열 수 없는 경우 경로를 보고하고 해당 비교판 완료 처리를 보류한다. 가려진 관절과 접지는 관찰표에 불확실성을 기록한다.

## Acceptance Criteria

- [x] 토아·랑 각 12컷이 20fps로 함께 반복되고 이전·다음으로 12→1과 1→12를 넘길 수 있다.
- [x] 어색한 구간과 근거, 랑 얼굴 카드·초상과 스프라이트의 공통 특징이 기록됐다.

## Validation

- `npm run assets:validate`로 기본 아틀라스를 검사한다.
- `run-review.html`을 로컬 브라우저로 열어 12컷, 동기 재생, 프레임 이동, 정지, 얼굴 카드·초상 표시를 확인한다.

## Commit Message

```text
docs(character): record Rang run baseline

Plan: 2026-11-28-rang-run-motion
Phase: P01-rang-run-review
Task: T01-review-rang-run-baseline

- 토아와 랑의 원본 12컷 비교 자료 추가
- 보정 후보 구간과 캐릭터 특징 기록
```

## Progress

- [x] 작업 완료
- [x] 검증 통과
- commit: 아래 비교 자료와 함께 기록

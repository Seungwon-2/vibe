# Task: T02 랑 달리기 후보 제작

## Status: done

## Goal

T01에서 발견한 어색한 구간을 보정해 원본·후보·토아를 같은 화면에서 재생한다.

## Decision Summary

- 랑의 얼굴과 색, 의상, 귀, 꼬리는 T01에서 확인한 초상과 게임 스프라이트를 기준으로 삼는다. 수정 범위는 T01에서 근거를 남긴 컷과 연결에 필요한 인접 컷이다.

## Implementation

### I01. 근거가 있는 구간 보정과 비교 자료 제작

- Related Files
  - `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/baseline/findings.md`, `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/baseline/run-review.html` 읽기
  - `public/assets/character/game-motion/cogane-rang/detail/run-01.png`~`run-12.png`, `public/assets/character/game-motion/goth-student/detail/run-01.webp`~`run-12.webp` 읽기
  - `.memory/phases/2026-11-28-rang-run-motion/P01-rang-run-review/review/candidate/run-01.png`~`run-12.png` 중 수정 컷, `candidate/manifest.json`, `run-review.html`, `comparison.png`, `notes.md` 생성

#### Details

- **스키마**는 `characterId: "cogane-rang"`, `revision: number`(정수, 1부터), `width: 768`, `height: 768`, `pivot: [384, 720]`, `frames: Array<{number: number; file: string; originalSha256: string; candidateSha256: string}>`이다. 배열은 수정 컷만 포함하며 번호는 1~12에서 유일하다. 파일명은 `run-NN.png`, 해시는 소문자 64자리 16진수다.
- **흐름**은 T01의 접지·교차·골반 진단을 보며 수정 구간과 인접 컷을 고른 후 후보를 만든다. 후보는 투명 경계가 있는 768×768 RGBA PNG로 저장한다. 프레임 사이에서 머리·골반은 점진적으로 이동하고, 접지 발은 지지 구간에서 화면 기준으로 갑자기 앞뒤로 튀지 않아야 한다. 공중 컷은 원본의 공중 단계와 높이를 기준으로 본다.
- **미리보기**는 원본과 후보 버전의 12컷을 같은 20fps와 발 기준선에서 재생한다. 후보 버전의 수정 대상 밖 컷에는 원본을 사용한다. 후보 파일 경계가 잘리거나 눈·의상·귀·꼬리가 인접 컷에서 바뀌면 해당 컷을 다시 검토한다.
- **완료**는 원본·후보 차이와 수정 번호를 기록하고 사용자가 검토할 수 있는 비교판을 제공하는 것이다.

## Acceptance Criteria

- [x] 접지·교차·상체 변화와 12→1 연결을 원본·후보·토아 비교판에서 확인할 수 있다.
- [x] 후보 PNG가 768×768 투명 RGBA이며 매니페스트의 파일명·해시와 일치한다.
- [x] 검토 중 사용하는 랑의 게임 파일 해시가 원본 매니페스트와 일치한다.

## Validation

- `node --version`으로 프로젝트 지원 버전(22.12 이상, 25 미만)을 확인한다. Node의 `crypto.createHash('sha256')`와 프로젝트의 `sharp`로 후보와 원본 해시, 크기, RGBA와 네 변의 투명 픽셀을 검사한다.
- 비교 HTML을 열고 20fps 재생 및 정지, 앞뒤 컷 이동, 12→1 연결과 수정 대상 밖 원본 프레임 재생을 확인한다.

## Commit Message

```text
art(character): prepare Rang run motion candidates

Plan: 2026-11-28-rang-run-motion
Phase: P01-rang-run-review
Task: T02-prepare-rang-run-candidate

- 랑의 달리기 보정 후보와 검토 자료 저장
- 승인 대상으로 삼을 프레임과 해시 기록
```

## Progress

- [x] 작업 완료
- [x] 검증 통과
- commit: 이 작업 문서와 후보를 함께 기록

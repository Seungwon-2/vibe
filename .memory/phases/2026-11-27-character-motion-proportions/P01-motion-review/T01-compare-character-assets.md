# Task: T01 다섯 캐릭터의 모션과 UI 에셋 비교

## Status: done

## Goal

토아를 기준으로 각 캐릭터의 자세별 신체 비율과 화면별 식별 특징을 확인할 수 있는 비교 자료를 만든다.

## Decision Summary

- 토아를 기준으로 머리 대 몸 비율과 눈·어깨·골반·무릎을 비교한다. 각 캐릭터의 키와 실루엣 차이를 기록한다.
- 다섯 캐릭터의 게임 모션 9종과 얼굴 카드·초상 이미지를 포함한다. 이 작업의 산출물은 비교 자료다.

## Implementation

### I01. 실제 사용 프레임의 목록 확정

- **Related Files**
  - `src/game/characters/characterDetailMotion.ts`의 `getCharacterDetailAnimations`, `src/game/characters/characterCatalog.ts`의 `getCharacter`와 `qualityAnimations` — 프레임 URL 확인용.
  - `src/game/runner/RunnerScene.ts`의 `animationFrames`와 `runnerDetailMotion.ts`의 `RunnerDetailMotion.update`, `getOpeningFrame`, `RangSlideMotion` — 재생 분기 확인용.
  - `src/app/screens/characterSelectArt.ts`의 `getCharacterSelectFaceUrl`, `characterCatalog.ts`의 `portraitUrl`, `src/app/components/CharacterPreview.tsx`의 `CharacterPreview` — UI 이미지와 대표 모션 확인용.
  - `public/assets/character/game-motion/**`, `public/assets/character/selector-art/**` — 에셋 확인용.
  - 이 작업 폴더의 `review/asset-inventory.csv` — 에셋 목록 신규 작성.

#### Details

- **Signatures & Types** — 기존 `getCharacter(id: CharacterId): CharacterDefinition`, `getCharacterDetailAnimations(id: CharacterId): DetailAnimations`, `getCharacterSelectFaceUrl(character: CharacterDefinition): string`를 바탕으로 URL을 확인한다. 새 게임 API는 필요하지 않다.
- **Data & Schema Fields** — CSV 1행은 `character_id,clip,subphase,source,frame,relative_path,use_note`. 캐릭터 ID는 `goth-student`, `player-default`, `hanayo-hiyori`, `tokino-mary`, `cogane-rang`. `clip`은 `idle,start,run,slide,jump,doubleJump,hurt,victory,gameOver,face,portrait` 중 하나다. `subphase`는 동작 단계가 없으면 빈 값이다. `source`는 `detail,quality,derived,roster,portrait,missing` 중 하나다. `frame`은 1기반 원본 번호 또는 빈 값이고, `relative_path`는 저장소 루트 기준 경로 또는 빈 값이다. `use_note`는 반복·유지·미사용·대체 이유에 사용한다.
- **Execution Flow**
  1. 각 게임 모션에서 상세 프레임으로 화면을 덮는 경우 상세 경로를 적고, 그 외에는 실제 사용하는 기본 프레임을 적는다. 전용 클립이 없고 기존 달리기를 보여주는 경우에는 `derived`와 해당 경로를 적는다.
  2. 대기와 출발은 카운트다운과 주행 진입을 분리한다. 린·토아는 눈 깜빡임과 출발 2장을 표시하고, 메리·히요리는 대기 후 달리기로 이어지는 분기를, 랑은 카운트다운 때 표시되는 달리기를 표시한다.
  3. 슬라이드는 진입·유지·복귀, 점프와 더블 점프는 상승·하강, 피격은 등록된 순서와 유지 자세, 승리·실패는 처음과 마지막 자세를 확인한다. 랑의 슬라이드 복귀에서 `slide-04-05.png`를 포함한다. 원본 번호와 실제 재생 순서가 다른 경우 두 값을 구별해 적는다.
  4. 얼굴 카드 `public/assets/character/selector-art/roster/{id}-face.webp`와 캐릭터 정의의 `portraitUrl`을 각각 확인한다. 얼굴 카드와 전신 승리 미리보기의 대응도 비교 자료에서 보여준다.
  5. 파일이 없거나 분기 확인이 불가능하면 경로를 추정해서 채우지 않고 `missing` 또는 확인 한계를 기록한다.

### I02. 비율표와 이미지 비교판 작성

- **Related Files**
  - 이 작업 폴더의 `review/proportions.csv`, `review/comparison.md`, `review/game-motion.png`, `review/selector-art.png` — 신규 비교 자료.

#### Details

- `proportions.csv` 열은 `character_id,clip,subphase,frame,head_top_y,chin_y,eye_y,shoulder_y,hip_y,knee_y,contact_foot_y,notes`다. 좌표는 원본을 96×96으로 환산한 이미지 좌표다. 정수 또는 소수점 한 자리까지 기록하고 가려진 지점은 비워 둔다. 머리 위 장식이나 귀가 머리 정수리를 가리면 추정 기준을 `notes`에 기록한다.
- `game-motion.png`에는 다섯 캐릭터와 9종의 동작을 표시한다. 원본의 캔버스와 발 기준점 `(48,90)`을 유지한 상태에서 자세가 대응하는 대표 컷을 표시한다. 발이 공중에 뜨는 컷은 애니메이션에 있는 높이 그대로 둔다. 토아를 첫 열에 두고 그림 하단에 동작 단계와 원본 프레임 번호를 표기한다.
- `selector-art.png`에는 5명 각각의 얼굴 카드, 초상, 대표 게임 프레임을 나란히 놓는다. 얼굴의 크롭이 서로 다르면 같은 픽셀 키와 무관하게 눈·머리카락·의상 색과 장식처럼 공통으로 보이는 특징을 본다.
- `comparison.md`에는 모션별 차이, 가려진 지점, 별도 클립이 없는 동작, 화면별 일관성, 메리 4–6번과 10–12번의 관찰을 기록한다. 전체 실루엣의 높이만으로 관절이 내려갔다고 결론 내리지 않는다.

## Acceptance Criteria

- [x] 캐릭터 5명마다 모션 9종과 얼굴 카드·초상의 실제 에셋 경로 또는 대체 이유가 있다.
- [x] 토아와 비교할 대표 자세, 96×96 기준 눈·어깨·골반·무릎 수치 또는 가림 표시가 있다.
- [x] 메리 달리기의 우선 보정 지점을 원본 프레임 번호와 함께 찾을 수 있다.

## Validation

- `npm.cmd run assets:validate`로 기존 아틀라스 기준을 확인한다. 별도로 `asset-inventory.csv`의 비어 있지 않은 모든 경로가 존재하는지 검사한다. 아틀라스 검사는 상세 에셋 목록 검사를 대체하지 않는다.
- `game-motion.png`와 `selector-art.png`를 열어 잘린 프레임이나 누락된 동작, 비교 기준점과 라벨을 확인한다.

## Commit Message

```text
docs(art): compare character motion and selector assets

Plan: 2026-11-27-character-motion-proportions
Phase: P01-motion-review
Task: T01-compare-character-assets
```

## Progress

- [x] 구현 완료
- [x] 검증 통과. 이미지 경로 260개와 기준 좌표 51개를 확인했고 기본 아틀라스 검사 5종이 통과했다.

import { useEffect, useRef, useState } from 'react';
import type { AudioPreferences } from '../../audio/audioPreferences';
import { browserRunnerAudio } from '../../audio/RunnerAudioManager';
import { browserRunnerMusic } from '../../audio/RunnerMusicManager';
import { getCharacter } from '../../game/characters/characterCatalog';
import { SQUAD_HERO_SHORT_NAMES } from '../../game/squad/squadAssets';
import { getSquadSkill } from '../../game/squad/squadSkills';
import { getSquadStage } from '../../game/squad/squadStages';
import { formatSquadTime } from '../../game/squad/squadFormat';
import { SquadGame } from '../../game/squad/SquadGame';
import { SquadInputBridge } from '../../game/squad/SquadInput';
import { createSquadState, getSquadHudSnapshot } from '../../game/squad/squadSimulation';
import type { SquadEvent, SquadHeroSlot, SquadHudSnapshot, SquadResult, SquadRunSetup } from '../../game/squad/squadTypes';
import { AudioSettingsDialog } from '../components/AudioSettingsDialog';
import { CountdownOverlay } from '../components/CountdownOverlay';
import './SquadRunScreen.css';

const HIT_SOUND_GAP_MS = 120;
const SKILL_KEYS = ['Digit1', 'Digit2', 'Digit3'] as const;

export type SquadRunScreenProps = {
  setup: SquadRunSetup;
  onFinish(result: SquadResult): void;
  onExit(): void;
  audioPreferences: AudioPreferences;
  onAudioPreferencesChange(preferences: AudioPreferences): void;
  onUnlockAudio(): void;
};

/** Only a touch device held sideways is blocked; desktop windows are landscape and play in a centred portrait stage. */
function isTouchLandscape(): boolean {
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(orientation: landscape)').matches;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}

export function SquadRunScreen({ setup, onFinish, onExit, audioPreferences, onAudioPreferencesChange,
  onUnlockAudio }: SquadRunScreenProps): React.JSX.Element {
  const character = getCharacter(setup.heroes[0].characterId);
  const [hud, setHud] = useState<SquadHudSnapshot>(() => getSquadHudSnapshot(createSquadState(setup)));
  const [countdown, setCountdown] = useState<number | null>(3);
  const [userPaused, setUserPaused] = useState(false);
  const [rotateBlocked, setRotateBlocked] = useState(isTouchLandscape);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exitConfirmation, setExitConfirmation] = useState(false);
  const [inputBridge] = useState(() => new SquadInputBridge());
  const lastHitSoundAt = useRef(Number.NEGATIVE_INFINITY);
  const resumeButtonRef = useRef<HTMLButtonElement>(null);
  const exitConfirmButtonRef = useRef<HTMLButtonElement>(null);
  const paused = userPaused || rotateBlocked || settingsOpen || exitConfirmation;
  const pauseOverlayOpen = (userPaused || rotateBlocked) && !settingsOpen && !exitConfirmation;
  const finished = hud.phase === 'victory' || hud.phase === 'defeat';
  const canCast = (slot: number): boolean => !paused && hud.phase === 'running' && (hud.skills[slot]?.readyInMs ?? 1) <= 0;

  useEffect(() => {
    // Pointer type can change without a resize (a 2-in-1 leaving tablet mode), so it is watched too.
    const media = typeof window.matchMedia === 'function'
      ? ['(orientation: landscape)', '(pointer: coarse)'].map((query) => window.matchMedia(query)) : [];
    const update = (): void => setRotateBlocked(isTouchLandscape());
    media.forEach((query) => query.addEventListener?.('change', update));
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      media.forEach((query) => query.removeEventListener?.('change', update));
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      inputBridge.clear();
    };
  }, [inputBridge]);

  useEffect(() => {
    // Hiding the tab goes through the same pause state as the button, so the overlay is there on return.
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') setUserPaused(true);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (paused || finished) browserRunnerMusic.pause();
    else browserRunnerMusic.play(getSquadStage(hud.stageNumber).sections[hud.section - 1].biomeId);
  }, [hud.stageNumber, hud.section, paused, finished]);

  useEffect(() => {
    if (pauseOverlayOpen && !rotateBlocked) window.requestAnimationFrame(() => resumeButtonRef.current?.focus());
  }, [pauseOverlayOpen, rotateBlocked]);

  useEffect(() => {
    if (exitConfirmation) window.requestAnimationFrame(() => exitConfirmButtonRef.current?.focus());
  }, [exitConfirmation]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.defaultPrevented || isEditableTarget(event.target) || finished) return;
      const skillSlot = SKILL_KEYS.indexOf(event.code as (typeof SKILL_KEYS)[number]);
      if (skillSlot >= 0) {
        if (!canCast(skillSlot)) return;
        event.preventDefault();
        inputBridge.requestCast(skillSlot as SquadHeroSlot);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        if (exitConfirmation) setExitConfirmation(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (userPaused) { if (!rotateBlocked) setUserPaused(false); }
        else if (!rotateBlocked) setUserPaused(true);
        return;
      }
      if ((event.code !== 'KeyP' && event.key.toLowerCase() !== 'p') || exitConfirmation || settingsOpen) return;
      event.preventDefault();
      if (userPaused) { if (!rotateBlocked) setUserPaused(false); }
      else setUserPaused(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function handleEvent(event: SquadEvent): void {
    if (event.type === 'gate-passed') {
      browserRunnerAudio.playEffect('gate');
    } else if (event.type === 'units-lost' && event.count > 0) {
      const now = performance.now();
      if (now - lastHitSoundAt.current < HIT_SOUND_GAP_MS) return;
      lastHitSoundAt.current = now;
      browserRunnerAudio.playEffect('hit');
    } else if (event.type === 'crate-broken') {
      browserRunnerAudio.playEffect('time-pickup');
    } else if (event.type === 'boss-defeated' && event.kind === 'mid') {
      browserRunnerAudio.playEffect('double-jump');
    } else if (event.type === 'skill-cast') {
      browserRunnerAudio.playEffect('jump');
    }
  }

  const stage = getSquadStage(hud.stageNumber);
  const section = stage.sections[hud.section - 1];
  const stageLabel = stage.sections.length > 1
    ? `스테이지 ${hud.stageNumber} · ${hud.section}구간 ${section.label}`
    : `스테이지 ${hud.stageNumber} · ${section.label}`;
  return (
    <main className="squad-screen" aria-label={`${character.displayName} 분신 대행진`}>
      <div className="squad-stage" role="region" aria-label="분신 대행진 게임 화면">
        <SquadGame setup={setup} inputBridge={inputBridge} paused={paused}
          onHud={setHud} onEvent={handleEvent}
          onCountdown={(value) => setCountdown(value > 0 ? value : null)}
          onFinished={onFinish} />
        <div className="squad-hud">
          <div className="squad-hud__top">
            <button type="button" className="squad-hud__pause" aria-label="일시정지"
              disabled={finished} onClick={() => setUserPaused(true)}>Ⅱ</button>
            <span className="squad-hud__section">{stageLabel}</span>
            <span className="squad-hud__time" aria-label="경과 시간">{formatSquadTime(hud.elapsedMs)}</span>
          </div>
          <div className="squad-hud__units" aria-live="polite">부대 <strong>{hud.units}</strong></div>
          <ul className="squad-hud__upgrades" aria-label="강화 단계">
            <li>연사 Lv{hud.upgrades.fireRate}</li>
            <li>공격 Lv{hud.upgrades.damage}</li>
            <li>발사 Lv{hud.upgrades.multishot}</li>
          </ul>
          {hud.boss && (
            <div className="squad-hud__boss" role="status">
              <span>{hud.boss.kind === 'final' ? '최종 보스' : '중간 보스'}</span>
              <span className="squad-hud__boss-bar">
                <span style={{ width: `${Math.max(0, hud.boss.hp / hud.boss.maxHp) * 100}%` }} />
              </span>
              <strong>{hud.boss.hp}</strong>
            </div>
          )}
        </div>
        <div className="squad-skills" role="group" aria-label="영웅 스킬">
          {hud.skills.map((skill) => {
            const definition = getSquadSkill(skill.characterId);
            const ready = skill.readyInMs <= 0;
            const seconds = Math.ceil(skill.readyInMs / 1000);
            const name = SQUAD_HERO_SHORT_NAMES[skill.characterId];
            return (
              <button key={skill.slot} type="button" className={`squad-skill${ready ? ' is-ready' : ''}`}
                disabled={!canCast(skill.slot)}
                aria-label={`${name} ${definition.name} ${ready ? '사용 가능' : `${seconds}초 후`}`}
                style={{ '--skill-ready': String(1 - skill.readyInMs / skill.cooldownMs) } as React.CSSProperties}
                onClick={() => inputBridge.requestCast(skill.slot)}>
                <img src={`/assets/character/selector-art/roster/${skill.characterId}-face.webp`} alt="" draggable={false} />
                <span className="squad-skill__name">{definition.name}</span>
                {!ready && <span className="squad-skill__cooldown" aria-hidden="true">{seconds}</span>}
                <kbd aria-hidden="true">{skill.slot + 1}</kbd>
              </button>
            );
          })}
        </div>
        {countdown !== null && <CountdownOverlay value={countdown} />}
        {pauseOverlayOpen && (
          <div className="runner-overlay runner-overlay--pause" role="dialog" aria-modal="true" aria-labelledby="squad-pause-title">
            <div className="runner-pause-card">
              <strong id="squad-pause-title">{rotateBlocked ? '화면을 세로로 돌려 주세요' : '일시 정지'}</strong>
              <p>{rotateBlocked ? '세로 화면으로 바꾸면 계속할 수 있어요.' : '잠시 쉬었다가 계속할 수 있어요.'}</p>
              <div className="runner-result-actions">
                <button ref={resumeButtonRef} type="button" disabled={rotateBlocked} onClick={() => setUserPaused(false)}>계속하기</button>
                <button type="button" disabled={rotateBlocked} onClick={() => { onUnlockAudio(); setSettingsOpen(true); }}>사운드 설정</button>
                <button type="button" onClick={() => setExitConfirmation(true)}>나가기</button>
              </div>
            </div>
          </div>
        )}
        {settingsOpen && <AudioSettingsDialog preferences={audioPreferences} onChange={onAudioPreferencesChange}
          onUnlockAudio={onUnlockAudio} onClose={() => setSettingsOpen(false)} />}
        {exitConfirmation && (
          <div className="runner-overlay runner-overlay--confirm" role="alertdialog" aria-modal="true" aria-labelledby="squad-exit-title">
            <div className="runner-pause-card">
              <strong id="squad-exit-title">이번 판을 종료할까요?</strong>
              <p>분신 대행진은 이어하기가 없어서, 지금 나가면 기록이 남지 않아요.</p>
              <div className="runner-result-actions">
                <button ref={exitConfirmButtonRef} type="button" onClick={onExit}>종료하고 메뉴로</button>
                <button type="button" onClick={() => setExitConfirmation(false)}>계속 플레이하기</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterSelect } from './app/screens/CharacterSelect';
import { MainMenu } from './app/screens/MainMenu';
import { ModeSelect, type ModeSelectChoice } from './app/screens/ModeSelect';
import { SquadFormation } from './app/screens/SquadFormation';
import { SquadResultScreen } from './app/screens/SquadResultScreen';
import { SquadStageSelect } from './app/screens/SquadStageSelect';
import { RankingScreen } from './app/screens/RankingScreen';
import { PersonalHistoryScreen } from './app/screens/PersonalHistoryScreen';
import { RunResult } from './app/screens/RunResult';
import { StoryResult } from './app/screens/StoryResult';
import { AchievementsScreen } from './app/screens/AchievementsScreen';
import { ShopScreen } from './app/screens/ShopScreen';
import { StageSelect } from './app/screens/StageSelect';
import type { CharacterId } from './game/characters/characterTypes';
import type { RunnerFinishOutcome, RunnerMode, RunnerResult, StoryStageId } from './game/runner/runnerTypes';
import { browserPersonalBestStore } from './services/PersonalBestStore';
import { browserRunGateway } from './services/LocalRunGateway';
import type { PersonalBestRecord, PersonalRunHistoryRecord, PublicLeaderboardRecord, RunGateway } from './services/RunGateway';
import { AuthenticatedRunGateway, RunApiError } from './services/AuthenticatedRunGateway';
import { HybridRunGateway } from './services/HybridRunGateway';
import { useRunnerAuth } from './auth/AuthProvider';
import { readEntraSettings } from './auth/entraConfig';
import { browserPlayerProfileStore } from './services/LocalPlayerProfileStore';
import { settleRun, type SettlementResult } from './services/PlayerProgression';
import { recordRunAndUnlock } from './services/AchievementService';
import { equipCosmetic, purchaseCosmetic, unequipCosmetic } from './services/CosmeticService';
import type { CosmeticKind } from './services/CosmeticCatalog';
import { getCosmetic } from './services/CosmeticCatalog';
import { shouldShowRunnerTutorial } from './game/runner/runnerTutorial';
import { browserRunnerAudio } from './audio/RunnerAudioManager';
import { browserRunnerMusic } from './audio/RunnerMusicManager';
import { DEFAULT_AUDIO_PREFERENCES, loadAudioPreferences, saveAudioPreferences, type AudioPreferences } from './audio/audioPreferences';
import { ResumeSessionDialog } from './app/components/ResumeSessionDialog';
import { moveDirectionalFocus } from './app/keyboardNavigation';
import { browserRunnerSessionStore, getSessionStoreWarning } from './services/RunnerSessionStore';
import type { RunnerActiveSession, RunnerSessionEnvelope, RunnerSessionScope, RunnerTerminalSession } from './game/runner/runnerSessionTypes';
import { SQUAD_STAGE_COUNT } from './game/squad/squadStages';
import type { SquadResult, SquadRunSetup } from './game/squad/squadTypes';
import { browserSquadProgressStore, type SquadHeroFormation, type SquadSettlement } from './services/SquadProgressStore';

const RunScreen = lazy(async () => {
  const module = await import('./app/screens/RunScreen');
  return { default: module.RunScreen };
});

const SquadRunScreen = lazy(async () => {
  const module = await import('./app/screens/SquadRunScreen');
  return { default: module.SquadRunScreen };
});

type AppScreen = 'menu' | 'mode-select' | 'character-select' | 'stage-select' | 'run' | 'result' | 'rankings' | 'personal-history' | 'achievements' | 'shop'
  | 'squad-stage' | 'squad-formation' | 'squad-run' | 'squad-result';
type FinishedRun = {
  runId: number;
  result: RunnerResult;
  outcome: RunnerFinishOutcome;
  submittedRank: number | null;
  submissionPending: boolean;
  recordError: string | null;
  settlement: SettlementResult;
  newlyUnlockedAchievementIds: readonly string[];
  achievementBonusCoins: number;
};
type BestLoadState = { key: string; record: PersonalBestRecord | null; error: string | null };
type RankingLoadState = { requestId: number; rows: PublicLeaderboardRecord[]; error: string | null };
type PersonalHistoryLoadState = { requestId: number; rows: PersonalRunHistoryRecord[]; cursor: string | null; error: string | null; loading: boolean };

function App(): React.JSX.Element {
  const auth = useRunnerAuth();
  const cloudRecordsAvailable = auth.mode === 'cloud' && auth.status === 'signed-in' && auth.apiConsentStatus === 'available';
  const cloudRecordsPending = auth.mode === 'cloud' && auth.status === 'signed-in' && auth.apiConsentStatus === 'checking';
  const cloudGateway = useMemo(() => new AuthenticatedRunGateway(readEntraSettings().apiBaseUrl, auth.acquireApiToken),
    [auth.acquireApiToken]);
  const runGateway = useMemo<RunGateway>(() => new HybridRunGateway(browserRunGateway,
    cloudRecordsAvailable ? cloudGateway : null), [cloudGateway, cloudRecordsAvailable]);
  const canUseRecords = auth.mode === 'local' || (auth.status === 'signed-in' && !cloudRecordsPending);
  const sessionScope = useMemo<RunnerSessionScope | null>(() => {
    if (auth.mode === 'local') return { kind: 'guest' };
    if (auth.mode === 'cloud' && auth.status === 'signed-in' && auth.account?.homeAccountId) {
      return { kind: 'account', id: auth.account.homeAccountId };
    }
    return null;
  }, [auth.account?.homeAccountId, auth.mode, auth.status]);
  const [audioPreferences, setAudioPreferences] = useState<AudioPreferences>(() => {
    try {
      return loadAudioPreferences(window.localStorage);
    } catch {
      return { ...DEFAULT_AUDIO_PREFERENCES };
    }
  });
  const [screen, setScreen] = useState<AppScreen>('menu');
  useEffect(() => {
    const handleDirectionalFocus = (event: globalThis.KeyboardEvent): void => {
      // Arrow keys remain gameplay controls. Dialog buttons stay keyboard navigable while paused.
      if ((screen === 'run' || screen === 'squad-run') && !(event.target instanceof Element
        && event.target.closest('[role="dialog"], [role="alertdialog"]'))) return;
      moveDirectionalFocus(event);
    };
    document.addEventListener('keydown', handleDirectionalFocus);
    return () => document.removeEventListener('keydown', handleDirectionalFocus);
  }, [screen]);
  const [selectedCharacterId, setSelectedCharacterId] = useState<CharacterId>('player-default');
  const [selectedMode, setSelectedMode] = useState<RunnerMode>('endless');
  const [selectedStageId, setSelectedStageId] = useState<StoryStageId>('dawn-city');
  const [squadProgress, setSquadProgress] = useState(() => browserSquadProgressStore.load());
  const [squadStage, setSquadStage] = useState(1);
  const [squadEntry, setSquadEntry] = useState<'menu' | 'mode-select'>('mode-select');
  const [squadSetup, setSquadSetup] = useState<SquadRunSetup | null>(null);
  const [squadRunId, setSquadRunId] = useState(0);
  const squadFinishedRunId = useRef<number | null>(null);
  const [squadFinished, setSquadFinished] = useState<{ result: SquadResult; settlement: SquadSettlement } | null>(null);
  const [profile, setProfile] = useState(() => browserPlayerProfileStore.load());
  const [finishedRun, setFinishedRun] = useState<FinishedRun | null>(null);
  const [runId, setRunId] = useState(0);
  const latestRunId = useRef(0);
  const submittedRunIds = useRef(new Set<number>());
  const sessionRunRef = useRef<{ runId: string; scope: RunnerSessionScope; mode: RunnerMode;
    storyStageId: StoryStageId | null } | null>(null);
  const processedTerminalRunId = useRef<string | null>(null);
  const [sessionEnvelope, setSessionEnvelope] = useState<RunnerSessionEnvelope | null>(null);
  const [sessionRecoveryReady, setSessionRecoveryReady] = useState(false);
  const [sessionStorageWarning, setSessionStorageWarning] = useState<string | null>(null);
  const [confirmingNewRun, setConfirmingNewRun] = useState(false);
  const [resumePromptDismissed, setResumePromptDismissed] = useState(false);
  const [initialRunSession, setInitialRunSession] = useState<RunnerActiveSession | null>(null);
  const [bestState, setBestState] = useState<BestLoadState>({ key: '', record: null, error: null });
  const [rankingRequestId, setRankingRequestId] = useState(0);
  const [historyRequestId, setHistoryRequestId] = useState(0);
  const [historyState, setHistoryState] = useState<PersonalHistoryLoadState>({ requestId: -1, rows: [], cursor: null, error: null, loading: false });
  const historyRequestCounter = useRef(0);
  const historyPageInFlight = useRef(false);
  const [achievementsReturnTo, setAchievementsReturnTo] = useState<'menu' | 'stage-select'>('menu');
  const [shopReturnTo, setShopReturnTo] = useState<'menu' | 'character-select'>('menu');
  const [rankingState, setRankingState] = useState<RankingLoadState>({ requestId: -1, rows: [], error: null });
  const recordContextKey = auth.mode === 'cloud'
    ? `${auth.account?.homeAccountId ?? 'signed-out'}:${cloudRecordsAvailable ? 'cloud' : 'local'}` : 'local';
  const bestScreenKey = screen === 'menu' ? 'menu'
    : screen === 'result' && finishedRun ? `result:${finishedRun.runId}` : null;
  const bestRequestKey = canUseRecords && bestScreenKey ? `${recordContextKey}:${bestScreenKey}` : null;
  const overallBest = bestRequestKey && bestState.key === bestRequestKey ? bestState.record : null;
  const bestLoading = cloudRecordsPending || (bestRequestKey !== null && bestState.key !== bestRequestKey);
  const bestError = bestRequestKey && bestState.key === bestRequestKey ? bestState.error : null;
  const rankingLoading = screen === 'rankings' && rankingState.requestId !== rankingRequestId;
  const rankingRows = rankingState.requestId === rankingRequestId ? rankingState.rows : [];
  const rankingError = rankingState.requestId === rankingRequestId ? rankingState.error : null;

  useEffect(() => {
    setSessionRecoveryReady(false);
    setSessionEnvelope(null);
    setConfirmingNewRun(false);
    setResumePromptDismissed(false);
    if (!sessionScope) return;
    const read = browserRunnerSessionStore.read(sessionScope);
    if (read.ok) {
      setSessionEnvelope(read.value);
      setSessionStorageWarning(null);
    } else {
      setSessionStorageWarning(getSessionStoreWarning('read', read.reason));
      setSessionEnvelope(null);
    }
    setSessionRecoveryReady(true);
  }, [sessionScope]);

  const writeEnvelope = useCallback((envelope: RunnerSessionEnvelope): boolean => {
    const result = browserRunnerSessionStore.write(envelope);
    if (!result.ok) {
      setSessionStorageWarning(getSessionStoreWarning('write', result.reason));
      return false;
    }
    setSessionStorageWarning(null);
    setSessionEnvelope(envelope);
    return true;
  }, []);

  function saveActiveSession(session: RunnerActiveSession): void {
    const run = sessionRunRef.current;
    if (!run) return;
    writeEnvelope({ schemaVersion: 1, kind: 'active', savedAt: new Date().toISOString(),
      accountScope: run.scope, runId: run.runId, payload: session });
  }

  const saveTerminalSession = useCallback((result: RunnerResult, outcome: RunnerFinishOutcome, settled = false,
    presentation?: RunnerTerminalSession['presentation']): boolean => {
    const run = sessionRunRef.current;
    if (!run) return false;
    const mode = result.mode ?? run.mode;
    const storyStageId = mode === 'story' ? result.storyStageId ?? run.storyStageId : null;
    const payload: RunnerTerminalSession = { characterId: result.characterId, mode,
      storyStageId,
      result, outcome, settled, ...(presentation ? { presentation } : {}) };
    return writeEnvelope({ schemaVersion: 1, kind: 'terminal', savedAt: new Date().toISOString(),
      accountScope: run.scope, runId: run.runId, payload });
  }, [writeEnvelope]);

  useEffect(() => {
    if (!sessionRecoveryReady || screen !== 'menu' || sessionEnvelope?.kind !== 'terminal' ||
        processedTerminalRunId.current === sessionEnvelope.runId) return;
    const envelope = sessionEnvelope;
    const payload = envelope.payload;
    if (envelope.kind !== 'terminal') return;
    processedTerminalRunId.current = envelope.runId;
    sessionRunRef.current = { runId: envelope.runId, scope: envelope.accountScope,
      mode: payload.mode, storyStageId: payload.storyStageId };
    latestRunId.current += 1;
    const recoveredRunId = latestRunId.current;
    const stableRunKey = `${envelope.runId}:${payload.result.finishedAtIso}`;
    const settlement = settleRun(browserPlayerProfileStore, stableRunKey, payload.result);
    const achievements = recordRunAndUnlock(browserPlayerProfileStore, stableRunKey, payload.result);
    browserPersonalBestStore.record(payload.result);
    const presentation = payload.presentation ?? {
      settlement,
      newlyUnlockedAchievementIds: achievements.newlyUnlockedAchievementIds,
      achievementBonusCoins: achievements.bonusCoins,
    };
    setProfile(achievements.profile);
    setSelectedCharacterId(payload.characterId);
    setSelectedMode(payload.mode);
    setSelectedStageId(payload.storyStageId ?? 'dawn-city');
    setRunId(recoveredRunId);
    setFinishedRun({ runId: recoveredRunId, result: payload.result, outcome: payload.outcome,
      submittedRank: null, submissionPending: false, recordError: null,
      settlement: presentation.settlement, newlyUnlockedAchievementIds: presentation.newlyUnlockedAchievementIds,
      achievementBonusCoins: presentation.achievementBonusCoins });
    setScreen('result');
    if (!payload.settled || !payload.presentation) saveTerminalSession(payload.result, payload.outcome, true, presentation);
  }, [saveTerminalSession, screen, sessionEnvelope, sessionRecoveryReady]);

  useEffect(() => {
    browserRunnerAudio.setPreferences(audioPreferences);
    browserRunnerMusic.setPreferences(audioPreferences);
    try {
      saveAudioPreferences(audioPreferences, window.localStorage);
    } catch {
      // Audio preferences remain active in memory when browser storage is unavailable.
    }
  }, [audioPreferences]);

  useEffect(() => {
    if (screen !== 'run' && screen !== 'squad-run') browserRunnerMusic.play('title');
  }, [screen]);

  useEffect(() => {
    const unlock = (): void => {
      browserRunnerAudio.unlock();
      browserRunnerMusic.unlock();
    };
    const handleButtonClick = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest('button');
      if (!button || button.disabled || button.closest('.runner-stage')) return;
      browserRunnerAudio.unlock();
      browserRunnerMusic.unlock();
      browserRunnerAudio.playEffect('ui-click');
    };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('click', handleButtonClick, true);
    return () => {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('click', handleButtonClick, true);
    };
  }, []);

  useEffect(() => {
    if (!bestRequestKey) return;
    let current = true;
    void runGateway.getBest().then((best) => {
      if (current) setBestState({ key: bestRequestKey, record: best, error: null });
    }).catch((error: unknown) => {
      if (!current) return;
      if (error instanceof RunApiError) {
        const source = cloudRecordsAvailable ? '클라우드 기록' : '기록';
        const details = [
          `HTTP ${error.status}`,
          error.code,
          error.correlationId ? `요청 ID ${error.correlationId}` : null,
        ].filter(Boolean).join(' · ');
        setBestState({ key: bestRequestKey, record: null,
          error: `${source}을 불러오지 못했습니다${details ? ` (${details})` : ''}. ${error.message}` });
        return;
      }
      setBestState({ key: bestRequestKey, record: null,
        error: cloudRecordsAvailable ? '클라우드 기록 요청에 실패했습니다. 로그인과 API 권한 상태를 확인해 주세요.'
          : '이 브라우저의 기록을 불러오지 못했습니다.' });
    });
    return () => { current = false; };
  }, [bestRequestKey, runGateway, cloudRecordsAvailable]);

  useEffect(() => {
    if (screen !== 'rankings') return;
    let current = true;
    if (!canUseRecords) return;
    void runGateway.getRanking().then((rows) => {
      if (current) setRankingState({ requestId: rankingRequestId, rows, error: null });
    }).catch(() => {
      if (current) setRankingState({ requestId: rankingRequestId, rows: [],
        error: '기록을 불러오지 못했습니다. 메인 메뉴로 돌아가 다시 시도해 주세요.' });
    });
    return () => { current = false; };
  }, [screen, rankingRequestId, runGateway, canUseRecords]);

  useEffect(() => {
    if (screen !== 'personal-history' || !canUseRecords) return;
    let current = true;
    void runGateway.getPersonalHistory({ limit: 20, cursor: null }).then((page) => {
      if (current) setHistoryState({ requestId: historyRequestId, rows: [...page.items], cursor: page.nextCursor, error: null, loading: false });
    }).catch((error: unknown) => {
      if (current) setHistoryState({ requestId: historyRequestId, rows: [], cursor: null,
        error: error instanceof RunApiError ? error.message : '내 기록을 불러오지 못했습니다. 다시 시도해 주세요.', loading: false });
    });
    return () => { current = false; };
  }, [screen, historyRequestId, runGateway, canUseRecords]);

  function openRankings(): void {
    setRankingRequestId((requestId) => requestId + 1);
    setScreen('rankings');
  }

  function openPersonalHistory(): void {
    if (!canUseRecords) return;
    const requestId = historyRequestCounter.current + 1;
    historyRequestCounter.current = requestId;
    historyPageInFlight.current = false;
    setHistoryRequestId(requestId);
    setHistoryState({ requestId, rows: [], cursor: null, error: null, loading: true });
    setScreen('personal-history');
  }

  async function loadMorePersonalHistory(): Promise<void> {
    const cursor = historyState.cursor;
    const requestId = historyRequestId;
    if (!cursor || historyState.loading || historyPageInFlight.current || historyState.requestId !== requestId) return;
    historyPageInFlight.current = true;
    setHistoryState((current) => current.requestId === requestId ? { ...current, loading: true, error: null } : current);
    try {
      const page = await runGateway.getPersonalHistory({ limit: 20, cursor });
      setHistoryState((current) => current.requestId === requestId
        ? { ...current, rows: [...current.rows, ...page.items], cursor: page.nextCursor, error: null, loading: false }
        : current);
    } catch (error) {
      setHistoryState((current) => current.requestId === requestId
        ? { ...current, error: error instanceof RunApiError ? error.message : '기록을 더 불러오지 못했습니다. 다시 시도해 주세요.', loading: false }
        : current);
    } finally {
      historyPageInFlight.current = false;
    }
  }

  function openAchievements(from: 'menu' | 'stage-select'): void {
    setAchievementsReturnTo(from);
    setScreen('achievements');
  }

  function openShop(from: 'menu' | 'character-select'): void {
    setShopReturnTo(from);
    setScreen('shop');
  }

  function handleCosmeticPurchase(cosmeticId: string): boolean {
    const result = purchaseCosmetic(browserPlayerProfileStore, cosmeticId);
    setProfile(browserPlayerProfileStore.load());
    return result.ok;
  }

  function handleCosmeticEquip(characterId: CharacterId, cosmeticId: string): boolean {
    const result = equipCosmetic(browserPlayerProfileStore, characterId, cosmeticId);
    setProfile(browserPlayerProfileStore.load());
    return result.ok;
  }

  function handleCosmeticUnequip(characterId: CharacterId, kind: CosmeticKind): void {
    unequipCosmetic(browserPlayerProfileStore, characterId, kind);
    setProfile(browserPlayerProfileStore.load());
  }

  function createStableRunId(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function resumeSavedRun(): void {
    if (!sessionScope || !sessionEnvelope || sessionEnvelope.kind !== 'active') return;
    const payload = sessionEnvelope.payload;
    sessionRunRef.current = { runId: sessionEnvelope.runId, scope: sessionEnvelope.accountScope,
      mode: payload.mode, storyStageId: payload.storyStageId };
    setSelectedCharacterId(payload.characterId);
    setSelectedMode(payload.mode);
    setSelectedStageId(payload.storyStageId ?? 'dawn-city');
    setInitialRunSession(payload);
    setResumePromptDismissed(false);
    latestRunId.current += 1;
    setRunId(latestRunId.current);
    setFinishedRun(null);
    setScreen('run');
  }

  function confirmDiscardAndStart(): void {
    if (!sessionScope || !sessionEnvelope || sessionEnvelope.kind !== 'active') return;
    const payload = sessionEnvelope.payload;
    const removed = browserRunnerSessionStore.remove(sessionScope);
    if (!removed.ok) {
      setSessionStorageWarning(getSessionStoreWarning('remove', removed.reason));
      setConfirmingNewRun(false);
      return;
    }
    setSessionEnvelope(null);
    setSessionStorageWarning(null);
    setConfirmingNewRun(false);
    setResumePromptDismissed(false);
    startRun(payload.characterId, payload.mode, payload.storyStageId);
  }

  function acknowledgeTerminal(action: () => void): void {
    if (sessionEnvelope?.kind === 'terminal' && sessionScope) {
      const removed = browserRunnerSessionStore.remove(sessionScope);
      if (!removed.ok) {
        setSessionStorageWarning(getSessionStoreWarning('remove', removed.reason));
        return;
      }
      setSessionEnvelope(null);
      processedTerminalRunId.current = null;
      sessionRunRef.current = null;
    }
    action();
  }

  function startRun(characterId = selectedCharacterId, mode = selectedMode, stageId = mode === 'story' ? selectedStageId : null): void {
    if (!canUseRecords) return;
    // Start from this explicit button/keyboard action while browser user activation is available.
    browserRunnerAudio.unlock();
    browserRunnerMusic.unlock();
    if (sessionScope) sessionRunRef.current = { runId: createStableRunId(), scope: sessionScope,
      mode, storyStageId: mode === 'story' ? stageId : null };
    setInitialRunSession(null);
    latestRunId.current += 1;
    setSelectedCharacterId(characterId);
    setSelectedMode(mode);
    setSelectedStageId(stageId ?? 'dawn-city');
    setFinishedRun(null);
    setRunId(latestRunId.current);
    setScreen('run');
  }

  function startSquadRun(formation: SquadHeroFormation, stageNumber: number): void {
    // Start from this explicit button action while browser user activation is available.
    browserRunnerAudio.unlock();
    browserRunnerMusic.unlock();
    const { heroes } = browserSquadProgressStore.load();
    const hero = (characterId: CharacterId) => ({ characterId, level: heroes[characterId].level });
    setSquadSetup({ heroes: [hero(formation[0]), hero(formation[1]), hero(formation[2])], stageNumber });
    setSquadFinished(null);
    setSquadRunId((id) => id + 1);
    setScreen('squad-run');
  }

  /** Clone March opens on its stage select, from the title's bonus button or the mode select card. */
  function openSquadStages(entry: 'menu' | 'mode-select'): void {
    const progress = browserSquadProgressStore.load();
    setSquadProgress(progress);
    setSquadStage(progress.unlockedStage);
    setSquadEntry(entry);
    setScreen('squad-stage');
  }

  const localSignInPreview = import.meta.env.DEV
    && new URLSearchParams(window.location.search).get('preview') === 'sign-in';

  const menu = <MainMenu onStart={() => {
    browserRunnerAudio.unlock();
    browserRunnerMusic.unlock();
    setScreen('mode-select');
  }} onBonusGame={() => {
    browserRunnerAudio.unlock();
    browserRunnerMusic.unlock();
    openSquadStages('menu');
  }} onRankings={openRankings} onHistory={openPersonalHistory}
    onAchievements={() => openAchievements('menu')} onShop={() => openShop('menu')}
    topRun={overallBest} topRunLoading={bestLoading} topRunError={bestError}
    showControlsHelp={shouldShowRunnerTutorial()} audioPreferences={audioPreferences}
    onAudioPreferencesChange={setAudioPreferences} onUnlockAudio={() => browserRunnerAudio.unlock()}
    authMode={localSignInPreview ? 'cloud' : auth.mode} recordSource={cloudRecordsAvailable ? 'cloud' : 'local'}
    authStatus={localSignInPreview ? 'signed-out' : auth.status}
    authError={localSignInPreview ? null : auth.error}
    accountName={auth.account?.name ?? null} accountUsername={auth.account?.username ?? null}
    apiConsentStatus={localSignInPreview ? 'unavailable' : auth.apiConsentStatus}
    apiConsentError={localSignInPreview ? null : auth.apiConsentError}
    onRequestApiConsent={() => { if (!localSignInPreview) void auth.requestApiConsent(); }}
    onSignIn={() => { if (!localSignInPreview) void auth.signIn(); }}
    onSignOut={() => { void auth.signOut(); }} />;

  const showResumePrompt = sessionRecoveryReady && screen === 'menu' && sessionEnvelope?.kind === 'active'
    && !resumePromptDismissed && !localSignInPreview;

  const menuWithRecovery = <>
    {menu}
    {showResumePrompt &&
      <ResumeSessionDialog envelope={sessionEnvelope} warning={sessionStorageWarning}
        confirmingNewRun={confirmingNewRun} onResume={resumeSavedRun}
        onRequestNewRun={() => setConfirmingNewRun(true)} onConfirmNewRun={confirmDiscardAndStart}
        onCancelNewRun={() => setConfirmingNewRun(false)} onDismiss={() => setResumePromptDismissed(true)}
        onDismissWarning={() => setSessionStorageWarning(null)} />}
    {sessionStorageWarning && !showResumePrompt &&
      <div className="runner-session-warning" role="alert">{sessionStorageWarning}
        <button type="button" onClick={() => setSessionStorageWarning(null)} aria-label="안내 닫기">×</button>
      </div>}
  </>;

  if (auth.mode === 'configuration-error' || (auth.mode === 'cloud' && auth.status !== 'signed-in')) return menuWithRecovery;

  if (screen === 'character-select') {
    return (
      <CharacterSelect selectedCharacterId={selectedCharacterId}
        profile={profile}
        onShop={() => openShop('character-select')}
        onConfirm={(characterId) => {
          setSelectedCharacterId(characterId);
          if (selectedMode === 'story') setScreen('stage-select');
          else startRun(characterId);
        }}
        onBack={() => setScreen('menu')} />
    );
  }

  if (screen === 'mode-select') {
    return <ModeSelect onSelect={(mode: ModeSelectChoice) => {
      if (mode === 'squad') {
        openSquadStages('mode-select');
        return;
      }
      setSelectedMode(mode);
      setScreen('character-select');
    }} onBack={() => setScreen('menu')} />;
  }

  if (screen === 'stage-select') {
    return <StageSelect profile={profile} selectedStageId={selectedStageId}
      onSelect={setSelectedStageId}
      onStart={() => startRun(selectedCharacterId, 'story', selectedStageId)}
      onAchievements={() => openAchievements('stage-select')}
      onBack={() => setScreen('character-select')} />;
  }

  if (screen === 'achievements') {
    return <AchievementsScreen profile={profile} onBack={() => setScreen(achievementsReturnTo)}
      backLabel={achievementsReturnTo === 'menu' ? '← 타이틀로' : '← 스테이지 선택으로'} />;
  }

  if (screen === 'shop') {
    return <ShopScreen profile={profile} initialCharacterId={selectedCharacterId}
      backLabel={shopReturnTo === 'menu' ? '← 타이틀로' : '← 캐릭터 선택으로'}
      onBack={() => setScreen(shopReturnTo)} onPurchase={handleCosmeticPurchase}
      onEquip={handleCosmeticEquip} onUnequip={handleCosmeticUnequip} />;
  }

  if (screen === 'run') {
    const currentRunId = runId;
    const trailCosmeticId = (profile.equippedCosmeticIdsByCharacter[selectedCharacterId] ?? [])
      .find((cosmeticId) => getCosmetic(cosmeticId)?.kind === 'trail') ?? null;
    return (
      <Suspense fallback={<main className="run-screen run-screen--loading" role="status">게임을 준비하고 있어요…</main>}>
        <RunScreen key={`${currentRunId}:${selectedCharacterId}`} characterId={selectedCharacterId}
          mode={selectedMode} storyStageId={selectedMode === 'story' ? selectedStageId : null}
          trailCosmeticId={trailCosmeticId}
          audioPreferences={audioPreferences} onAudioPreferencesChange={setAudioPreferences}
          onUnlockAudio={() => browserRunnerAudio.unlock()}
          initialSession={initialRunSession}
          onCheckpoint={saveActiveSession}
          onTerminalCheckpoint={(result, outcome) => { saveTerminalSession(result, outcome, false); }}
          storageWarning={sessionStorageWarning}
          onExit={() => {
            latestRunId.current += 1;
            setScreen('menu');
          }}
          onFinish={(result, outcome) => {
            if (latestRunId.current !== currentRunId || submittedRunIds.current.has(currentRunId)) return;
            browserRunnerAudio.playEffect(result.finishReason === 'stage-complete' ? 'victory' : 'game-over');
            submittedRunIds.current.add(currentRunId);
            saveTerminalSession(result, outcome, false);
            const persistentRunId = sessionRunRef.current?.runId ?? `${currentRunId}`;
            const stableRunKey = `${persistentRunId}:${result.finishedAtIso}`;
            const settlement = settleRun(browserPlayerProfileStore, stableRunKey, result);
            const achievements = recordRunAndUnlock(browserPlayerProfileStore,
              stableRunKey, result);
            setProfile(achievements.profile);
            saveTerminalSession(result, outcome, true, {
              settlement,
              newlyUnlockedAchievementIds: achievements.newlyUnlockedAchievementIds,
              achievementBonusCoins: achievements.bonusCoins,
            });
            setFinishedRun({ runId: currentRunId, result, outcome, submittedRank: null,
              submissionPending: true, recordError: null, settlement,
              newlyUnlockedAchievementIds: achievements.newlyUnlockedAchievementIds,
              achievementBonusCoins: achievements.bonusCoins });
            setScreen('result');
            void runGateway.submitRun(result).then((receipt) => {
              if (latestRunId.current !== currentRunId) return;
              setFinishedRun((current) => current?.runId === currentRunId
                ? { ...current, submittedRank: receipt.personalBest?.rank ?? null, submissionPending: false }
                : current);
            }).catch((error: unknown) => {
              if (latestRunId.current !== currentRunId) return;
              setFinishedRun((current) => current?.runId === currentRunId
                ? { ...current, submissionPending: false,
                  recordError: error instanceof RunApiError
                    ? `${error.message} (HTTP ${error.status}${error.code ? ` · ${error.code}` : ''}${error.correlationId ? ` · 요청 ID ${error.correlationId}` : ''})`
                    : '기록을 저장하지 못했습니다. 이번 결과는 이 화면에서 확인할 수 있습니다.' }
                : current);
            });
          }} />
      </Suspense>
    );
  }

  if (screen === 'squad-stage') {
    return <SquadStageSelect progress={squadProgress} selectedStage={squadStage} onSelect={setSquadStage}
      onNext={() => setScreen('squad-formation')} onBack={() => setScreen(squadEntry)}
      backLabel={squadEntry === 'menu' ? '← 홈으로' : '← 모드 선택으로'} />;
  }

  if (screen === 'squad-formation') {
    return <SquadFormation progress={squadProgress} stageNumber={squadStage}
      onLevelUp={(characterId) => {
        const levelUp = browserSquadProgressStore.levelUp(characterId);
        setSquadProgress(levelUp.progress);
        return levelUp;
      }}
      onStart={(formation) => {
        setSquadProgress(browserSquadProgressStore.saveFormation(formation));
        startSquadRun(formation, squadStage);
      }}
      onBack={() => setScreen('squad-stage')} />;
  }

  if (screen === 'squad-run' && squadSetup) {
    const currentSquadRunId = squadRunId;
    return (
      <Suspense fallback={<main className="run-screen run-screen--loading" role="status">게임을 준비하고 있어요…</main>}>
        <SquadRunScreen key={`squad:${currentSquadRunId}`} setup={squadSetup}
          audioPreferences={audioPreferences} onAudioPreferencesChange={setAudioPreferences}
          onUnlockAudio={() => browserRunnerAudio.unlock()}
          onExit={() => setScreen('menu')}
          onFinish={(result) => {
            if (squadFinishedRunId.current === currentSquadRunId) return;
            squadFinishedRunId.current = currentSquadRunId;
            browserRunnerAudio.playEffect(result.outcome === 'victory' ? 'victory' : 'game-over');
            const settlement = browserSquadProgressStore.settle(result);
            setSquadProgress(settlement.progress);
            setSquadFinished({ result, settlement });
            setScreen('squad-result');
          }} />
      </Suspense>
    );
  }

  if (screen === 'squad-result' && squadFinished) {
    const { result, settlement } = squadFinished;
    const stageNumber = result.stageNumber;
    const formation: SquadHeroFormation = [result.heroes[0], result.heroes[1], result.heroes[2]];
    return <SquadResultScreen result={result} settlement={settlement}
      onNextStage={result.outcome === 'victory' && stageNumber < SQUAD_STAGE_COUNT ? () => {
        setSquadStage(stageNumber + 1);
        startSquadRun(formation, stageNumber + 1);
      } : null}
      onRetry={() => startSquadRun(formation, stageNumber)}
      onChangeFormation={() => {
        setSquadStage(stageNumber);
        setScreen('squad-formation');
      }}
      onStageSelect={() => setScreen('squad-stage')} />;
  }

  if (screen === 'result' && finishedRun) {
    const bestDistance = (auth.mode === 'cloud' ? overallBest?.distanceMeters :
      browserPersonalBestStore.getBest(finishedRun.result.characterId)?.distanceMeters) ??
      Math.round(finishedRun.result.distanceMeters);
    if (finishedRun.result.mode === 'story') {
      return <StoryResult result={finishedRun.result} settlement={finishedRun.settlement}
        newlyUnlockedAchievementIds={finishedRun.newlyUnlockedAchievementIds}
        achievementBonusCoins={finishedRun.achievementBonusCoins}
        onRetry={() => acknowledgeTerminal(() => startRun(finishedRun.result.characterId, 'story', finishedRun.result.storyStageId ?? 'dawn-city'))}
        onNextStage={(stageId) => acknowledgeTerminal(() => startRun(finishedRun.result.characterId, 'story', stageId))}
        onStageSelect={() => acknowledgeTerminal(() => setScreen('stage-select'))} />;
    }
    return (
      <RunResult result={finishedRun.result} outcome={finishedRun.outcome} bestDistanceMeters={bestDistance}
        settlement={finishedRun.settlement}
        newlyUnlockedAchievementIds={finishedRun.newlyUnlockedAchievementIds}
        achievementBonusCoins={finishedRun.achievementBonusCoins}
        submittedRank={finishedRun.submittedRank} recordPending={finishedRun.submissionPending}
        recordSource={cloudRecordsAvailable ? 'cloud' : 'local'}
        recordError={finishedRun.recordError} bestLookupError={bestError} overallBest={overallBest}
        onRetry={() => acknowledgeTerminal(() => startRun(finishedRun.result.characterId))}
        onChooseCharacter={() => acknowledgeTerminal(() => setScreen('character-select'))}
        onRankings={() => acknowledgeTerminal(openRankings)} />
    );
  }

  if (screen === 'rankings') {
    return (
      <RankingScreen rows={rankingRows} loading={rankingLoading} error={rankingError} source={cloudRecordsAvailable ? 'cloud' : 'local'}
        onBack={() => setScreen('menu')} />
    );
  }

  if (screen === 'personal-history') {
    const historyIsCurrent = historyState.requestId === historyRequestId;
    return <PersonalHistoryScreen rows={historyIsCurrent ? historyState.rows : []} source={cloudRecordsAvailable ? 'cloud' : 'local'}
      loading={!historyIsCurrent || historyState.loading} error={historyIsCurrent ? historyState.error : null}
      hasMore={historyIsCurrent && historyState.cursor !== null} onLoadMore={() => { void loadMorePersonalHistory(); }}
      onRetry={openPersonalHistory}
      onBack={() => setScreen('menu')} />;
  }

  return menuWithRecovery;
}

export default App;

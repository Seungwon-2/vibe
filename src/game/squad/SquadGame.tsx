import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import type { CharacterId } from '../characters/characterTypes';
import { createSquadGameConfig } from './createSquadGameConfig';
import type { SquadInputBridge } from './SquadInput';
import { SquadScene } from './SquadScene';
import type { SquadEvent, SquadHudSnapshot, SquadResult } from './squadTypes';

export type SquadGameProps = {
  characterId: CharacterId;
  inputBridge: SquadInputBridge;
  paused: boolean;
  onHud(snapshot: SquadHudSnapshot): void;
  onEvent(event: SquadEvent): void;
  onCountdown(value: 0 | 1 | 2 | 3): void;
  onFinished(result: SquadResult): void;
};

function getScene(game: Phaser.Game | null): SquadScene | null {
  if (!game?.isBooted) return null;
  const scene = game.scene.keys.SquadScene;
  return scene instanceof SquadScene ? scene : null;
}

export function SquadGame({ characterId, inputBridge, paused, onHud, onEvent, onCountdown, onFinished }: SquadGameProps): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const initialPaused = useRef(paused);
  const callbacksRef = useRef({ onHud, onEvent, onCountdown, onFinished });
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    callbacksRef.current = { onHud, onEvent, onCountdown, onFinished };
  }, [onHud, onEvent, onCountdown, onFinished]);

  useEffect(() => {
    if (!hostRef.current) return;
    let game: Phaser.Game | null = null;
    try {
      game = new Phaser.Game(createSquadGameConfig(hostRef.current, characterId, inputBridge, {
        onHud: (snapshot) => callbacksRef.current.onHud(snapshot),
        onEvent: (event) => callbacksRef.current.onEvent(event),
        onCountdown: (value) => callbacksRef.current.onCountdown(value),
        onFinished: (result) => callbacksRef.current.onFinished(result),
        onError: (failure) => setError(failure.message),
      }, initialPaused.current));
      gameRef.current = game;
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '게임 화면을 시작할 수 없습니다.';
      queueMicrotask(() => setError(message));
    }
    return () => {
      inputBridge.clear();
      gameRef.current = null;
      game?.destroy(true);
    };
  }, [characterId, inputBridge, attempt]);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    game.registry.set('paused', paused);
    getScene(game)?.setPaused(paused);
  }, [paused, attempt]);

  useEffect(() => {
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') getScene(gameRef.current)?.setPaused(true);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return (
    <div className="squad-game">
      <div ref={hostRef} className="squad-game__canvas" aria-label="분신 대행진 게임 화면" />
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>다시 시도</button>
        </div>
      )}
    </div>
  );
}

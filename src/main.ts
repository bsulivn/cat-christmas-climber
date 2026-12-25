import './style.css';
import { SoundManager } from './audio/sound';
import { CAT_PROFILES } from './game/constants';
import { GameEngine } from './game/engine';
import type { CatId, ControlMode } from './game/types';
import { InputController } from './input/input';
import { loadArtwork, type Artwork } from './renderer/art';
import { GameRenderer } from './renderer/renderer';
import { fetchSharedLeaderboard, submitSharedScore } from './leaderboardApi';
import {
  loadBestScore,
  loadControlMode,
  loadLastPlayerName,
  loadMuted,
  loadTheme,
  loadSelectedCat,
  saveBestScore,
  saveControlMode,
  saveLastPlayerName,
  saveMuted,
  saveSelectedCat,
  saveTheme,
  type LeaderboardEntry,
} from './storage';
import { GameUI } from './ui/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiLayer = document.getElementById('ui-layer') as HTMLElement;

loadArtwork().then(start, (error) => {
  console.error('Could not load the game artwork', error);
  uiLayer.innerHTML = '<button class="primary-btn retry">Artwork unavailable · Retry</button>';
  uiLayer.querySelector('button')!.onclick = () => location.reload();
});

function start(art: Artwork) {
  const sound = new SoundManager(loadMuted());
  let theme = loadTheme();
  const renderer = new GameRenderer(canvas, art, theme);
  const input = new InputController(
    canvas, loadControlMode(), x => renderer.clientXToWorldX(x), syncUI
  );

  let leaderboardEntries: LeaderboardEntry[] = [];
  let submittedEntryId: string | null = null;
  let submission: 'idle' | 'saving' | 'failed' = 'idle';
  let board: 'loading' | 'global' | 'offline' = 'loading';
  let runId = '';
  let requestVersion = 0;
  let deathSnapshotUrl: string | null = null;

  function createRunId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function defaultPlayerName(catId: CatId): string {
    return CAT_PROFILES.find((c) => c.id === catId)?.name ?? 'Festive Cat';
  }

  async function refreshLeaderboard() {
    const version = ++requestVersion;
    board = 'loading';
    syncUI();
    try {
      const entries = await fetchSharedLeaderboard();
      if (version !== requestVersion) return;
      leaderboardEntries = entries;
      board = 'global';
    } catch {
      if (version !== requestVersion) return;
      leaderboardEntries = [];
      board = 'offline';
    }
    syncUI();
  }

  async function postCurrentRun(customName?: string) {
    const snap = engine.getSnapshot();
    if (snap.score <= 0 || submission === 'saving') return;
    if (!runId) runId = createRunId();
    const version = ++requestVersion;
    const explicit = customName !== undefined;
    const trimmed = (customName ?? loadLastPlayerName()).trim().slice(0, 16);
    if (explicit && trimmed) {
      saveLastPlayerName(trimmed);
    }
    const postName = trimmed || defaultPlayerName(snap.catId);

    submission = 'saving';
    syncUI();
    try {
      const { entry, entries } = await submitSharedScore(
        postName,
        snap.score,
        snap.catId,
        runId,
        Boolean(trimmed)
      );
      if (version !== requestVersion) return;
      leaderboardEntries = entries;
      submittedEntryId = entry.id;
      board = 'global';
      submission = 'idle';
    } catch {
      if (version !== requestVersion) return;
      submission = 'failed';
      board = 'offline';
      leaderboardEntries = [];
    }
    syncUI();
  }

  const engine = new GameEngine(loadBestScore(), loadSelectedCat(), {
    onBounce: () => sound.playBounce(),
    onTwigSnap: () => sound.playTwigSnap(),
    onSnowPoof: () => sound.playSnowPoof(),
    onSpring: () => sound.playSpring(),
    onOrnament: () => sound.playOrnament(),
    onJetpack: () => sound.playJetpack(),
    onStomp: () => sound.playStomp(),
    onHighScore: () => sound.playHighScore(),
    onGameOver: (score, _isNewBest, report) => {
      sound.playGameOver();
      submittedEntryId = null;
      submission = 'idle';
      deathSnapshotUrl =
        report.cause === 'fall' ? null : renderer.captureImpactSnapshot(engine, report);
      if (score > loadBestScore()) {
        saveBestScore(score);
      }
      if (score > 0) {
        void postCurrentRun();
      } else {
        void refreshLeaderboard();
      }
    },
  });

  const ui = new GameUI(uiLayer, art, {
    onSelectCat: (catId: CatId) => {
      saveSelectedCat(catId);
      engine.setCat(catId);
      syncUI();
    },
    onPlay: async () => {
      const permission = input.requestMotionPermissionIfNeeded();
      sound.unlock();
      await permission;
      submittedEntryId = null;
      submission = 'idle';
      deathSnapshotUrl = null;
      runId = createRunId();
      requestVersion++;
      engine.startGame(engine.player.catId);
      syncUI();
    },
    onPauseToggle: () => {
      if (engine.mode === 'playing') engine.pause();
      else if (engine.mode === 'paused') engine.resume();
      syncUI();
    },
    onMuteToggle: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      saveMuted(muted);
      syncUI();
    },
    onControlModeChange: async (next: ControlMode) => {
      input.setControlMode(next);
      // Remember deliberate choices only. A denied prompt isn't an opt-out.
      saveControlMode(next);
      syncUI();
      if (next === 'motion' || next === 'both') {
        await input.requestMotionPermissionIfNeeded();
        syncUI();
      }
    },
    onThemeToggle: () => {
      theme = theme === 'midnight' ? 'snowy' : 'midnight';
      saveTheme(theme);
      renderer.setTheme(theme);
      syncUI();
    },
    onLeaderboardOpen: refreshLeaderboard,
    onBackToTitle: () => {
      submittedEntryId = null;
      submission = 'idle';
      deathSnapshotUrl = null;
      engine.resetWorld(engine.player.catId, 'title');
      syncUI();
    },
    onSubmitScore: (name: string) => {
      void postCurrentRun(name);
    },
  });

  function syncUI(): void {
    ui.sync(engine.getSnapshot(), sound.isMuted(), input.getControlMode(), {
      entries: leaderboardEntries,
      lastPlayerName: loadLastPlayerName(),
      submittedEntryId, board, submission,
    }, theme, input.isMotionUnavailable(), deathSnapshotUrl);
  }

  function handleResize(): void {
    const frame = uiLayer.querySelector('.ui-frame')!.getBoundingClientRect();
    const viewHeight = renderer.resize(frame.width, frame.height);
    engine.setViewHeight(viewHeight);
  }

  window.addEventListener('resize', handleResize);
  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (engine.mode === 'playing') {
        engine.pause();
        syncUI();
      } else if (engine.mode === 'paused') {
        engine.resume();
        syncUI();
      }
    }
  });

  let lastTime = performance.now();
  let lastHudScore = -1;

  // Auto-pause if user switches apps/tabs on mobile; reset clock on return
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (engine.mode === 'playing') {
        engine.pause();
        syncUI();
      }
    } else {
      lastTime = performance.now();
    }
  });

  handleResize();
  syncUI();

  function frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    engine.update(dt, input.getInputState(dt));
    renderer.render(engine);

    const snap = engine.getSnapshot();
    if (snap.score !== lastHudScore && engine.mode === 'playing') {
      lastHudScore = snap.score;
      if (snap.score > loadBestScore()) {
        saveBestScore(snap.score);
      }
      syncUI();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

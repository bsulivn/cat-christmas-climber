import './style.css';
import { SoundManager } from './audio/sound';
import { GameEngine } from './game/engine';
import type { CatId } from './game/types';
import { InputController } from './input/input';
import { loadArtwork, type Artwork } from './renderer/art';
import { GameRenderer } from './renderer/renderer';
import { fetchSharedLeaderboard, submitSharedScore } from './leaderboardApi';
import {
  loadBestScore,
  loadControlMode,
  loadLastPlayerName,
  loadLeaderboard,
  loadMuted,
  loadTheme,
  loadSelectedCat,
  saveBestScore,
  saveControlMode,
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
      leaderboardEntries = loadLeaderboard();
      board = 'offline';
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
    onGameOver: (score) => {
      sound.playGameOver();
      submittedEntryId = null;
      if (score > loadBestScore()) {
        saveBestScore(score);
      }
      void refreshLeaderboard();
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
      runId = crypto.randomUUID?.() ?? '';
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
    onControlModeToggle: async () => {
      const next = input.getControlMode() === 'tilt' ? 'touch' : 'tilt';
      input.setControlMode(next);
      // Remember deliberate choices only. A denied prompt isn't an opt-out.
      saveControlMode(next);
      if (next === 'tilt') await input.requestMotionPermissionIfNeeded();
      syncUI();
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
      engine.resetWorld(engine.player.catId, 'title');
      syncUI();
    },
    onSubmitScore: async (name: string) => {
      if (submittedEntryId !== null || submission === 'saving') return;
      const version = ++requestVersion;
      submission = 'saving';
      syncUI();
      try {
        const snap = engine.getSnapshot();
        const { entry, entries } = await submitSharedScore(name, snap.score, snap.catId, runId);
        if (version !== requestVersion) return;
        leaderboardEntries = entries;
        submittedEntryId = entry.id;
        board = 'global';
        submission = 'idle';
      } catch {
        if (version !== requestVersion) return;
        submission = 'failed';
        board = 'offline';
        leaderboardEntries = loadLeaderboard();
      }
      syncUI();
    },
  });

  function syncUI(): void {
    ui.sync(engine.getSnapshot(), sound.isMuted(), input.getControlMode(), {
      entries: leaderboardEntries,
      lastPlayerName: loadLastPlayerName(),
      submittedEntryId, board, submission,
    }, theme, input.isMotionUnavailable());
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

import { CAT_PROFILES } from '../game/constants';
import type { CatId, ControlMode, GameSnapshot } from '../game/types';
import type { Artwork } from '../renderer/art';
import type { LeaderboardEntry, Theme } from '../storage';
import { paintScore } from './score';

export interface UICallbacks {
  onSelectCat: (catId: CatId) => void;
  onPlay: () => void;
  onPauseToggle: () => void;
  onMuteToggle: () => void;
  onControlModeToggle: () => void;
  onThemeToggle: () => void;
  onLeaderboardOpen: () => void;
  onBackToTitle: () => void;
  onSubmitScore: (name: string) => void;
}

export interface LeaderboardViewState {
  entries: LeaderboardEntry[];
  lastPlayerName: string;
  submittedEntryId: string | null;
  board: 'loading' | 'global' | 'offline';
  submission: 'idle' | 'saving' | 'failed';
}

export class GameUI {
  private root: HTMLElement;
  private callbacks: UICallbacks;

  private themeBtns!: NodeListOf<HTMLButtonElement>;
  private motionHints!: NodeListOf<HTMLElement>;
  private hudBar!: HTMLElement;
  private hudScore!: HTMLCanvasElement;
  private hudSub!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private ctrlBtn!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;

  private titlePanel!: HTMLElement;
  private titleBest!: HTMLElement;
  private titleCtrlBtn!: HTMLButtonElement;
  private titleMuteBtn!: HTMLButtonElement;
  private catButtons = new Map<CatId, HTMLButtonElement>();

  private pausePanel!: HTMLElement;
  private gameOverPanel!: HTMLElement;
  private leaderboardPanel!: HTMLElement;
  private goScore!: HTMLElement;
  private goBest!: HTMLElement;
  private goNewBest!: HTMLElement;
  private lbForm!: HTMLFormElement;
  private lbNameInput!: HTMLInputElement;
  private goLbList!: HTMLElement;
  private modalLbList!: HTMLElement;
  private showingTitleLeaderboard = false;
  private lastMode: GameSnapshot['mode'] | null = null;

  constructor(root: HTMLElement, private art: Artwork, callbacks: UICallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.buildDOM();
  }

  private buildDOM(): void {
    this.root.innerHTML = `
      <div class="ui-frame">
        <div class="hud-bar hidden" data-hud>
          <div class="hud-score">
            <img src="./assets/sprites/hud-star.png" alt="" />
            <canvas role="img" data-hud-score></canvas>
          </div>
          <button class="pause-btn" type="button" data-pause-btn aria-label="Pause">
            <img src="./assets/sprites/pause.png" alt="" />
          </button>
        </div>

        <div class="overlay-panel" data-title-panel>
          <h1 class="game-title">Cat Christmas<br/><em>Climber</em></h1>
          <p class="game-subtitle">Choose your climber</p>
          <div class="cat-grid" data-cat-grid></div>
          <button class="primary-btn" type="button" data-play-btn>Play!</button>
          <button class="secondary-btn" type="button" data-title-lb-btn>★ Global Leaderboard</button>
          <p class="motion-hint hidden" data-motion-hint role="status"></p>
          <div class="meta-row">
            <span data-title-best>Best: 0</span>
            <div>
              <button class="pill-toggle" type="button" data-title-ctrl>Tilt + Touch</button>
              <button class="pill-toggle" type="button" data-title-mute>SFX: On</button>
              <button class="pill-toggle" type="button" data-theme-btn></button>
            </div>
          </div>
        </div>

        <div class="overlay-panel hidden" data-pause-panel>
          <h2 class="game-title">Paused</h2>
          <p class="game-subtitle" data-hud-sub></p>
          <p class="motion-hint hidden" data-motion-hint role="status"></p>
          <div class="settings">
            <button class="pill-toggle" type="button" data-ctrl-btn></button>
            <button class="pill-toggle" type="button" data-mute-btn></button>
            <button class="pill-toggle" type="button" data-theme-btn></button>
          </div>
          <button class="primary-btn" type="button" data-resume-btn>Resume</button>
          <button class="secondary-btn" type="button" data-pause-title-btn>Change Cat</button>
        </div>

        <div class="overlay-panel hidden" data-gameover-panel>
          <div class="new-best-banner hidden" data-new-best>NEW BEST SCORE!</div>
          <h2 class="game-title">Timber!</h2>
          <div class="score-summary">
            <div class="score-stat">
              <div class="score-stat-label">SCORE</div>
              <div class="score-stat-val" data-go-score>0</div>
            </div>
            <div class="score-stat">
              <div class="score-stat-label">BEST</div>
              <div class="score-stat-val" data-go-best>0</div>
            </div>
          </div>
          <form class="lb-form" data-lb-form>
            <input
              class="lb-input"
              type="text"
              maxlength="16"
              placeholder="Enter your name..."
              autocomplete="nickname"
              data-lb-input
            />
            <button class="lb-save-btn" type="submit">Post score</button>
          </form>
          <div class="board-status" role="status" data-post-status></div>
          <div class="lb-section" data-go-lb-list></div>
          <button class="primary-btn" type="button" data-replay-btn>Play Again</button>
          <button class="secondary-btn" type="button" data-go-title-btn>Change Cat</button>
        </div>

        <div class="overlay-panel hidden" data-leaderboard-panel>
          <h2 class="game-title" data-board-title>Top Climbers</h2>
          <div class="lb-section lb-section--tall" data-modal-lb-list></div>
          <button class="primary-btn" type="button" data-lb-close-btn>Back</button>
        </div>
      </div>
    `;

    this.hudBar = this.root.querySelector('[data-hud]')!;
    this.hudScore = this.root.querySelector('[data-hud-score]')!;
    this.hudSub = this.root.querySelector('[data-hud-sub]')!;
    this.muteBtn = this.root.querySelector('[data-mute-btn]')!;
    this.ctrlBtn = this.root.querySelector('[data-ctrl-btn]')!;
    this.pauseBtn = this.root.querySelector('[data-pause-btn]')!;

    this.titlePanel = this.root.querySelector('[data-title-panel]')!;
    this.titleBest = this.root.querySelector('[data-title-best]')!;
    this.titleCtrlBtn = this.root.querySelector('[data-title-ctrl]')!;
    this.titleMuteBtn = this.root.querySelector('[data-title-mute]')!;

    this.pausePanel = this.root.querySelector('[data-pause-panel]')!;
    this.gameOverPanel = this.root.querySelector('[data-gameover-panel]')!;
    this.leaderboardPanel = this.root.querySelector('[data-leaderboard-panel]')!;
    this.goScore = this.root.querySelector('[data-go-score]')!;
    this.goBest = this.root.querySelector('[data-go-best]')!;
    this.goNewBest = this.root.querySelector('[data-new-best]')!;
    this.lbForm = this.root.querySelector('[data-lb-form]')!;
    this.lbNameInput = this.root.querySelector('[data-lb-input]')!;
    this.goLbList = this.root.querySelector('[data-go-lb-list]')!;
    this.modalLbList = this.root.querySelector('[data-modal-lb-list]')!;

    // Populate 4 selectable cats with live crayon avatars
    const catGrid = this.root.querySelector('[data-cat-grid]')!;
    for (const profile of CAT_PROFILES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-card';
      btn.dataset.catId = profile.id;

      const avatar = document.createElement('canvas');
      avatar.width = 300;
      avatar.height = 315;
      const actx = avatar.getContext('2d')!;
      actx.imageSmoothingQuality = 'high';
      actx.drawImage(this.art.coats[profile.id].jump, 0, 0, 300, 315);

      const nameEl = document.createElement('span');
      nameEl.className = 'cat-name';
      nameEl.textContent = profile.name;

      btn.appendChild(avatar);
      btn.appendChild(nameEl);
      btn.addEventListener('click', () => this.callbacks.onSelectCat(profile.id));

      catGrid.appendChild(btn);
      this.catButtons.set(profile.id, btn);
    }

    this.themeBtns = this.root.querySelectorAll('[data-theme-btn]');
    this.motionHints = this.root.querySelectorAll('[data-motion-hint]');
    this.themeBtns.forEach(btn => btn.addEventListener('click', this.callbacks.onThemeToggle));

    // Wire buttons
    this.root
      .querySelector('[data-play-btn]')!
      .addEventListener('click', () => this.callbacks.onPlay());
    this.root
      .querySelector('[data-replay-btn]')!
      .addEventListener('click', () => this.callbacks.onPlay());
    this.root
      .querySelector('[data-resume-btn]')!
      .addEventListener('click', () => this.callbacks.onPauseToggle());
    this.root
      .querySelector('[data-pause-title-btn]')!
      .addEventListener('click', () => this.callbacks.onBackToTitle());
    this.root
      .querySelector('[data-go-title-btn]')!
      .addEventListener('click', () => this.callbacks.onBackToTitle());
    this.root
      .querySelector('[data-title-lb-btn]')!
      .addEventListener('click', () => {
        this.showingTitleLeaderboard = true;
        this.callbacks.onLeaderboardOpen();
        this.titlePanel.classList.add('hidden');
        this.leaderboardPanel.classList.remove('hidden');
      });
    this.root
      .querySelector('[data-lb-close-btn]')!
      .addEventListener('click', () => {
        this.showingTitleLeaderboard = false;
        this.leaderboardPanel.classList.add('hidden');
        this.titlePanel.classList.remove('hidden');
      });
    this.lbForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.callbacks.onSubmitScore(this.lbNameInput.value);
    });

    this.pauseBtn.addEventListener('click', () => this.callbacks.onPauseToggle());
    this.muteBtn.addEventListener('click', () => this.callbacks.onMuteToggle());
    this.titleMuteBtn.addEventListener('click', () => this.callbacks.onMuteToggle());
    this.ctrlBtn.addEventListener('click', () => this.callbacks.onControlModeToggle());
    this.titleCtrlBtn.addEventListener('click', () => this.callbacks.onControlModeToggle());
  }

  sync(
    snapshot: GameSnapshot,
    muted: boolean,
    controlMode: ControlMode,
    lb: LeaderboardViewState,
    theme: Theme,
    motionUnavailable: boolean
  ): void {
    // Update selected cat highlight
    for (const [id, btn] of this.catButtons) {
      btn.setAttribute('aria-pressed', String(id === snapshot.catId));
    }

    // Controls & audio labels
    const ctrlLabel = controlMode === 'tilt' ? 'Tilt + Touch' : motionUnavailable ? 'Retry tilt' : 'Touch only';
    this.ctrlBtn.textContent = this.titleCtrlBtn.textContent = ctrlLabel;
    this.motionHints.forEach(hint => {
      hint.classList.toggle('hidden', !motionUnavailable);
      hint.textContent = window.isSecureContext
        ? 'Touch active. Allow motion in your browser to use tilt.'
        : 'Touch active. Open over HTTPS to use tilt.';
    });
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
        theme === 'snowy' ? '#a1d8ff' : '#112038');
      this.themeBtns.forEach(btn => {
        btn.textContent = theme === 'snowy' ? 'Dark mode' : 'Light mode';
      });
    }

    const sfxLabel = muted ? 'SFX: Off' : 'SFX: On';
    this.muteBtn.textContent = sfxLabel;
    this.titleMuteBtn.textContent = sfxLabel;

    // HUD
    paintScore(this.hudScore, snapshot.score);
    this.hudSub.textContent = `Score ${snapshot.score.toLocaleString()} · Best ${snapshot.bestScore.toLocaleString()} · ${snapshot.heightMeters}m`;
    this.titleBest.textContent = `★ Best: ${snapshot.bestScore.toLocaleString()}`;

    if (snapshot.mode !== 'title') {
      this.showingTitleLeaderboard = false;
    }

    // Panels visibility
    this.hudBar.classList.toggle('hidden', snapshot.mode !== 'playing');
    this.titlePanel.classList.toggle(
      'hidden',
      snapshot.mode !== 'title' || this.showingTitleLeaderboard
    );
    this.leaderboardPanel.classList.toggle(
      'hidden',
      !(snapshot.mode === 'title' && this.showingTitleLeaderboard)
    );
    this.pausePanel.classList.toggle('hidden', snapshot.mode !== 'paused');
    this.gameOverPanel.classList.toggle('hidden', snapshot.mode !== 'gameover');

    const boardLabel = lb.board === 'offline' ? 'Offline · This device only'
      : lb.board === 'loading' ? 'Loading global scores…' : 'Global Top 25';
    if (this.showingTitleLeaderboard) {
      this.leaderboardPanel.querySelector('[data-board-title]')!.textContent = boardLabel;
      this.renderLeaderboardList(this.modalLbList, lb.entries, null);
      this.modalLbList.classList.toggle('hidden', lb.board === 'loading');
    }

    if (snapshot.mode === 'gameover') {
      this.goScore.textContent = snapshot.score.toLocaleString();
      this.goBest.textContent = snapshot.bestScore.toLocaleString();
      this.goNewBest.classList.toggle('hidden', !snapshot.isNewBest);

      const canSubmit = snapshot.score > 0 && lb.submittedEntryId === null;
      this.lbForm.classList.toggle('hidden', !canSubmit);
      if (canSubmit && this.lastMode !== 'gameover') {
        this.lbNameInput.value = lb.lastPlayerName;
      }
      const save = this.lbForm.querySelector('button')!;
      save.disabled = lb.submission === 'saving';
      save.textContent = save.disabled ? 'Posting…' : lb.submission === 'failed' ? 'Retry' : 'Post score';
      this.gameOverPanel.querySelector('[data-post-status]')!.textContent =
        lb.submission === 'failed' ? 'Post unconfirmed · Retry when online' :
        lb.submittedEntryId ? (lb.entries.some(e => e.id === lb.submittedEntryId)
          ? 'Posted · Global Top 25' : 'Posted · Outside the top 25') : boardLabel;
      this.goLbList.classList.toggle('hidden', lb.board === 'loading' || lb.submission === 'failed');
      this.renderLeaderboardList(this.goLbList, lb.entries, lb.submittedEntryId);
    }

    this.lastMode = snapshot.mode;
  }

  private renderLeaderboardList(
    container: HTMLElement,
    entries: LeaderboardEntry[],
    highlightId: string | null
  ): void {
    if (entries.length === 0) {
      container.innerHTML =
        '<div class="lb-empty">No scores yet — climb the tree and claim #1!</div>';
      return;
    }

    const catNames = new Map(CAT_PROFILES.map((c) => [c.id, c.name]));
    container.innerHTML = '';
    const list = document.createElement('ol');
    list.className = 'lb-list';

    entries.forEach((entry, idx) => {
      const li = document.createElement('li');
      li.className = 'lb-row';
      if (entry.id === highlightId) li.classList.add('lb-row--highlight');

      const rank = document.createElement('span');
      rank.className = 'lb-rank';
      rank.textContent = `#${idx + 1}`;

      const name = document.createElement('span');
      name.className = 'lb-name';
      name.textContent = entry.name;

      const cat = document.createElement('span');
      cat.className = 'lb-cat';
      cat.textContent = catNames.get(entry.catId) ?? entry.catId;

      const score = document.createElement('span');
      score.className = 'lb-score';
      score.textContent = entry.score.toLocaleString();

      li.append(rank, name, cat, score);
      list.appendChild(li);
    });

    container.appendChild(list);
  }
}

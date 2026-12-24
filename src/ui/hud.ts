import { CAT_PROFILES } from '../game/constants';
import type { CatId, ControlMode, GameSnapshot } from '../game/types';
import type { Artwork } from '../renderer/art';
import { paintScore } from './score';

export interface UICallbacks {
  onSelectCat: (catId: CatId) => void;
  onPlay: () => void;
  onPauseToggle: () => void;
  onMuteToggle: () => void;
  onControlModeToggle: () => void;
  onBackToTitle: () => void;
}

export class GameUI {
  private root: HTMLElement;
  private callbacks: UICallbacks;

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
  private goScore!: HTMLElement;
  private goBest!: HTMLElement;
  private goNewBest!: HTMLElement;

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
          <div class="meta-row">
            <span data-title-best>Best: 0</span>
            <div>
              <button class="pill-toggle" type="button" data-title-ctrl>Controls: Tilt</button>
              <button class="pill-toggle" type="button" data-title-mute>SFX: On</button>
            </div>
          </div>
        </div>

        <div class="overlay-panel hidden" data-pause-panel>
          <h2 class="game-title">Paused</h2>
          <p class="game-subtitle" data-hud-sub></p>
          <div class="settings">
            <button class="pill-toggle" type="button" data-ctrl-btn></button>
            <button class="pill-toggle" type="button" data-mute-btn></button>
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
          <button class="primary-btn" type="button" data-replay-btn>Play Again</button>
          <button class="secondary-btn" type="button" data-go-title-btn>Change Cat</button>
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
    this.goScore = this.root.querySelector('[data-go-score]')!;
    this.goBest = this.root.querySelector('[data-go-best]')!;
    this.goNewBest = this.root.querySelector('[data-new-best]')!;

    // Populate 4 selectable cats with live crayon avatars
    const catGrid = this.root.querySelector('[data-cat-grid]')!;
    for (const profile of CAT_PROFILES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-card';
      btn.dataset.catId = profile.id;

      const avatar = document.createElement('canvas');
      avatar.width = 160;
      avatar.height = 168;
      avatar.getContext('2d')!.drawImage(this.art.coats[profile.id].jump, 0, 0, 160, 168);

      const nameEl = document.createElement('span');
      nameEl.className = 'cat-name';
      nameEl.textContent = profile.name;

      btn.appendChild(avatar);
      btn.appendChild(nameEl);
      btn.addEventListener('click', () => this.callbacks.onSelectCat(profile.id));

      catGrid.appendChild(btn);
      this.catButtons.set(profile.id, btn);
    }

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

    this.pauseBtn.addEventListener('click', () => this.callbacks.onPauseToggle());
    this.muteBtn.addEventListener('click', () => this.callbacks.onMuteToggle());
    this.titleMuteBtn.addEventListener('click', () => this.callbacks.onMuteToggle());
    this.ctrlBtn.addEventListener('click', () => this.callbacks.onControlModeToggle());
    this.titleCtrlBtn.addEventListener('click', () => this.callbacks.onControlModeToggle());
  }

  sync(snapshot: GameSnapshot, muted: boolean, controlMode: ControlMode): void {
    // Update selected cat highlight
    for (const [id, btn] of this.catButtons) {
      btn.setAttribute('aria-pressed', String(id === snapshot.catId));
    }

    // Controls & audio labels
    const ctrlLabel = controlMode === 'tilt' ? 'Tilt' : 'Touch';
    this.ctrlBtn.textContent = `Controls: ${ctrlLabel}`;
    this.titleCtrlBtn.textContent = `Controls: ${ctrlLabel}`;

    const sfxLabel = muted ? 'SFX: Off' : 'SFX: On';
    this.muteBtn.textContent = sfxLabel;
    this.titleMuteBtn.textContent = sfxLabel;

    // HUD
    paintScore(this.hudScore, snapshot.score);
    this.hudSub.textContent = `Score ${snapshot.score.toLocaleString()} · Best ${snapshot.bestScore.toLocaleString()} · ${snapshot.heightMeters}m`;
    this.titleBest.textContent = `★ Best: ${snapshot.bestScore.toLocaleString()}`;

    // Panels visibility
    this.hudBar.classList.toggle(
      'hidden',
      snapshot.mode !== 'playing'
    );
    this.titlePanel.classList.toggle('hidden', snapshot.mode !== 'title');
    this.pausePanel.classList.toggle('hidden', snapshot.mode !== 'paused');
    this.gameOverPanel.classList.toggle('hidden', snapshot.mode !== 'gameover');

    if (snapshot.mode === 'gameover') {
      this.goScore.textContent = snapshot.score.toLocaleString();
      this.goBest.textContent = snapshot.bestScore.toLocaleString();
      this.goNewBest.classList.toggle('hidden', !snapshot.isNewBest);
    }
  }
}

// ===== Pomodoro Timer =====

const MODES = {
  work: { name: '工作', duration: 25 * 60, color: 'work', next: 'shortBreak' },
  shortBreak: { name: '短休息', duration: 5 * 60, color: 'shortBreak', next: 'work' },
  longBreak: { name: '长休息', duration: 15 * 60, color: 'longBreak', next: 'work' },
};

const WORK_SESSIONS_BEFORE_LONG_BREAK = 4;

class PomodoroTimer {
  constructor() {
    // State
    this.currentMode = 'work';
    this.timeRemaining = MODES.work.duration;
    this.totalDuration = MODES.work.duration;
    this.isRunning = false;
    this.intervalId = null;
    this.completedSessions = 0;

    // DOM elements
    this.timeDisplay = document.getElementById('timeDisplay');
    this.modeLabel = document.getElementById('modeLabel');
    this.btnStart = document.getElementById('btnStart');
    this.btnReset = document.getElementById('btnReset');
    this.progressFill = document.querySelector('.progress-ring-fill');
    this.modeTabs = document.querySelectorAll('.mode-tab');
    this.toggleAlwaysOnTop = document.getElementById('toggleAlwaysOnTop');
    this.sessionCountEl = document.getElementById('sessionCount');
    this.sessionDots = [
      document.getElementById('sessionDot1'),
      document.getElementById('sessionDot2'),
      document.getElementById('sessionDot3'),
      document.getElementById('sessionDot4'),
    ];
    this.audioCtx = null;

    // Circumference of the progress ring (r=90)
    this.circumference = 2 * Math.PI * 90;

    // Bind methods
    this.tick = this.tick.bind(this);
    this.handleStartPause = this.handleStartPause.bind(this);
    this.handleReset = this.handleReset.bind(this);
    this.handleModeSwitch = this.handleModeSwitch.bind(this);
    this.handleAlwaysOnTop = this.handleAlwaysOnTop.bind(this);

    // Initialize
    this.init();
  }

  init() {
    // Set initial progress
    this.progressFill.style.strokeDasharray = this.circumference;
    this.progressFill.style.strokeDashoffset = '0';

    // Set body class for theming
    document.body.className = this.currentMode === 'work' ? 'work' : this.currentMode;

    // Event listeners
    this.btnStart.addEventListener('click', this.handleStartPause);
    this.btnReset.addEventListener('click', this.handleReset);
    this.modeTabs.forEach(tab => {
      tab.addEventListener('click', () => this.handleModeSwitch(tab.dataset.mode));
    });
    this.toggleAlwaysOnTop.addEventListener('change', this.handleAlwaysOnTop);

    // Hide always-on-top toggle if not in Electron
    if (!window.electronAPI) {
      const bottomBar = document.querySelector('.bottom-bar');
      if (bottomBar) bottomBar.style.display = 'none';
    }

    // Request browser notification permission
    if (!window.electronAPI && 'Notification' in window && Notification.permission === 'default') {
      // Defer permission request to first user interaction
      const requestPermission = () => {
        Notification.requestPermission();
        document.removeEventListener('click', requestPermission);
      };
      document.addEventListener('click', requestPermission, { once: true });
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        this.handleStartPause();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        this.handleReset();
      }
    });

    // Update display
    this.updateDisplay();
    this.updateSessionDots();
  }

  // ===== Timer Controls =====

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    document.body.classList.add('running');

    // Update button
    this.btnStart.classList.add('paused');
    this.btnStart.querySelector('.btn-icon').textContent = '⏸';
    this.btnStart.querySelector('.btn-text').textContent = '暂停';

    // Start interval
    this.intervalId = setInterval(this.tick, 1000);

    // Immediate tick for responsiveness
    this.tick();
  }

  pause() {
    if (!this.isRunning) return;
    this.isRunning = false;
    document.body.classList.remove('running');

    // Update button
    this.btnStart.classList.remove('paused');
    this.btnStart.querySelector('.btn-icon').textContent = '▶';
    this.btnStart.querySelector('.btn-text').textContent = '开始';

    // Clear interval
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  reset() {
    this.pause();
    this.timeRemaining = MODES[this.currentMode].duration;
    this.totalDuration = MODES[this.currentMode].duration;
    this.updateDisplay();
    this.updateProgress(false);
  }

  skip() {
    this.pause();
    this.timeRemaining = 0;
    this.completeSession();
  }

  tick() {
    if (this.timeRemaining <= 0) {
      this.completeSession();
      return;
    }

    this.timeRemaining--;
    this.updateDisplay();
    this.updateProgress(true);
  }

  // ===== Session Completion =====

  completeSession() {
    this.pause();

    if (this.currentMode === 'work') {
      this.completedSessions++;
      this.updateSessionDots();
      this.showToast(`🎉 工作完成！休息一下吧~`);

      // Determine next break type
      if (this.completedSessions % WORK_SESSIONS_BEFORE_LONG_BREAK === 0) {
        this.switchMode('longBreak');
      } else {
        this.switchMode('shortBreak');
      }
    } else {
      // Break finished, switch back to work
      const wasLongBreak = this.currentMode === 'longBreak';
      this.showToast(wasLongBreak ? '长休息结束，继续加油！' : '休息结束，开始工作吧！');
      this.switchMode('work');
    }

    // Play notification
    this.playNotification();

    // System notification
    if (window.electronAPI) {
      const modeName = MODES[this.currentMode].name;
      window.electronAPI.sendNotification(
        '番茄钟',
        `「${modeName}」时间到！`
      );
    } else if ('Notification' in window && Notification.permission === 'granted') {
      const modeName = MODES[this.currentMode].name;
      new Notification('番茄钟', {
        body: `「${modeName}」时间到！`,
        icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="%23e74c3c"/></svg>',
      });
    }
  }

  // ===== Mode Switching =====

  switchMode(mode) {
    this.currentMode = mode;
    this.timeRemaining = MODES[mode].duration;
    this.totalDuration = MODES[mode].duration;

    // Update body class
    document.body.className = MODES[mode].color;
    if (this.isRunning) {
      document.body.classList.add('running');
    }

    // Update UI
    this.updateDisplay();
    this.updateProgress(false);
    this.updateModeLabel();
    this.updateModeTabs();

    // Reset button state
    this.btnStart.classList.remove('paused');
    this.btnStart.querySelector('.btn-icon').textContent = '▶';
    this.btnStart.querySelector('.btn-text').textContent = '开始';
  }

  handleModeSwitch(mode) {
    if (mode === this.currentMode && this.timeRemaining === MODES[mode].duration) return;
    this.pause();
    this.switchMode(mode);
  }

  // ===== Display Updates =====

  updateDisplay() {
    const mins = Math.floor(this.timeRemaining / 60);
    const secs = this.timeRemaining % 60;
    this.timeDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  updateProgress(animate) {
    const offset = this.circumference * (1 - this.timeRemaining / this.totalDuration);
    if (!animate) {
      this.progressFill.style.transition = 'none';
    }
    this.progressFill.style.strokeDashoffset = String(offset);

    if (!animate) {
      // Force reflow
      this.progressFill.offsetHeight;
      this.progressFill.style.transition = '';
    }
  }

  updateModeLabel() {
    this.modeLabel.textContent = MODES[this.currentMode].name;
  }

  updateModeTabs() {
    this.modeTabs.forEach(tab => {
      tab.classList.toggle('active', tab.dataset.mode === this.currentMode);
    });
  }

  updateSessionDots() {
    const currentCycle = this.completedSessions % WORK_SESSIONS_BEFORE_LONG_BREAK;
    this.sessionDots.forEach((dot, i) => {
      dot.classList.remove('completed', 'current');
      if (i < currentCycle) {
        dot.classList.add('completed');
      } else if (i === currentCycle && this.currentMode === 'work') {
        dot.classList.add('current');
      }
    });
    this.sessionCountEl.textContent = String(this.completedSessions);
  }

  // ===== Event Handlers =====

  handleStartPause() {
    if (this.isRunning) {
      this.pause();
    } else {
      this.start();
    }
  }

  handleReset() {
    this.reset();
  }

  handleAlwaysOnTop() {
    if (window.electronAPI) {
      window.electronAPI.setAlwaysOnTop(this.toggleAlwaysOnTop.checked);
    }
  }

  // ===== Notification =====

  playNotification() {
    try {
      // Use Web Audio API for a pleasant chime
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }

      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      // Play a three-note ascending chime
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + i * 0.18);
        gain.gain.linearRampToValueAtTime(0.3, now + i * 0.18 + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.5);
      });
    } catch (e) {
      // Silently ignore audio errors
    }
  }

  // ===== Toast =====

  showToast(message) {
    const existing = document.querySelector('.notification-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'notification-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => toast.remove(), 3000);
  }
}

// ===== Boot =====
document.addEventListener('DOMContentLoaded', () => {
  window.pomodoro = new PomodoroTimer();

  // Initial mode label
  window.pomodoro.updateModeLabel();
  window.pomodoro.updateModeTabs();
});

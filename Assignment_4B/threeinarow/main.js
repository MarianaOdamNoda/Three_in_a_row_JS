(() => {
  'use strict';

  const API_BASE = 'https://threeinarow-api.onrender.com/threeinarow';
  const STORAGE_KEY = 'three-in-a-row-save';
  const BEST_SCORE_KEY = 'three-in-a-row-best-scores';

  const state = {
    puzzle: null,
    originalPuzzle: null,
    source: 'sample',
    moves: 0,
    seconds: 0,
    timerId: null,
    gameWon: false,
    hintsUsed: 0
  };

  const dom = {
    boardWrap: document.getElementById('boardWrap'),
    message: document.getElementById('message'),
    puzzleSource: document.getElementById('puzzleSource'),
    themePicker: document.getElementById('themePicker'),
    loadPuzzleBtn: document.getElementById('loadPuzzleBtn'),
    checkPuzzleBtn: document.getElementById('checkPuzzleBtn'),
    hintBtn: document.getElementById('hintBtn'),
    saveBtn: document.getElementById('saveBtn'),
    resumeBtn: document.getElementById('resumeBtn'),
    resetBtn: document.getElementById('resetBtn'),
    showErrorsChk: document.getElementById('showErrorsChk'),
    moveCount: document.getElementById('moveCount'),
    timer: document.getElementById('timer'),
    bestScore: document.getElementById('bestScore')
  };

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    attachEvents();
    applyTheme(dom.themePicker.value);
    renderBestScore();
    loadPuzzle('sample');
  }

  function attachEvents() {
    dom.loadPuzzleBtn.addEventListener('click', () => loadPuzzle(dom.puzzleSource.value));
    dom.checkPuzzleBtn.addEventListener('click', checkPuzzle);
    dom.showErrorsChk.addEventListener('change', renderBoard);
    dom.themePicker.addEventListener('change', (event) => applyTheme(event.target.value));
    dom.hintBtn.addEventListener('click', giveHint);
    dom.saveBtn.addEventListener('click', saveGame);
    dom.resumeBtn.addEventListener('click', resumeGame);
    dom.resetBtn.addEventListener('click', resetPuzzle);
    dom.boardWrap.addEventListener('click', handleBoardClick);
  }

  async function loadPuzzle(source) {
    stopTimer();
    setMessage('Loading puzzle...');

    try {
      const response = await fetch(`${API_BASE}/${source}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const puzzle = await response.json();
      state.puzzle = clonePuzzle(puzzle);
      state.originalPuzzle = clonePuzzle(puzzle);
      state.source = source;
      state.moves = 0;
      state.seconds = 0;
      state.gameWon = false;
      state.hintsUsed = 0;
      dom.showErrorsChk.checked = false;

      updateStats();
      renderBoard();
      startTimer();
      setMessage('Puzzle loaded. Click empty squares to cycle through the 3 states.');
    } catch (error) {
      setMessage(`Could not load the puzzle. ${error.message}`);
      dom.boardWrap.innerHTML = '';
    }
  }

  function renderBoard() {
    if (!state.puzzle) {
      return;
    }

    const table = document.createElement('table');
    table.className = 'game-board';
    table.setAttribute('aria-label', 'Three in a row puzzle grid');

    state.puzzle.rows.forEach((row, rowIndex) => {
      const tr = document.createElement('tr');

      row.forEach((cell, colIndex) => {
        const td = document.createElement('td');
        td.dataset.row = String(rowIndex);
        td.dataset.col = String(colIndex);
        td.classList.add(`state-${cell.currentState}`);

        if (cell.canToggle) {
          td.classList.add('toggleable');
          td.title = 'Click to change state';
        } else {
          td.classList.add('fixed-cell');
          td.title = 'Original square';
        }

        if (dom.showErrorsChk.checked && isIncorrect(cell)) {
          td.classList.add('error-cell');
        }

        tr.appendChild(td);
      });

      table.appendChild(tr);
    });

    dom.boardWrap.innerHTML = '';
    dom.boardWrap.appendChild(table);
  }

  function handleBoardClick(event) {
    const cellElement = event.target.closest('td');
    if (!cellElement || !state.puzzle || state.gameWon) {
      return;
    }

    const row = Number(cellElement.dataset.row);
    const col = Number(cellElement.dataset.col);
    const cell = state.puzzle.rows[row][col];

    if (!cell.canToggle) {
      return;
    }

    cell.currentState = (cell.currentState + 1) % 3;
    state.moves += 1;
    updateStats();
    renderBoard();
  }

  function checkPuzzle() {
    if (!state.puzzle) {
      return;
    }

    const incorrectCount = countIncorrectCells();
    const isComplete = isPuzzleComplete();

    if (incorrectCount > 0) {
      setMessage('Something is wrong');
    } else if (!isComplete) {
      setMessage('So far so good');
    } else {
      setMessage('You did it!!');
      state.gameWon = true;
      stopTimer();
      recordBestScore();
      renderBestScore();
    }

    if (dom.showErrorsChk.checked) {
      renderBoard();
    }
  }

  function countIncorrectCells() {
    let count = 0;

    state.puzzle.rows.forEach((row) => {
      row.forEach((cell) => {
        if (isIncorrect(cell)) {
          count += 1;
        }
      });
    });

    return count;
  }

  function isPuzzleComplete() {
    return state.puzzle.rows.every((row) => row.every((cell) => cell.currentState !== 0 && cell.currentState === cell.correctState));
  }

  function isIncorrect(cell) {
    return cell.currentState !== 0 && cell.currentState !== cell.correctState;
  }

  function giveHint() {
    if (!state.puzzle || state.gameWon) {
      return;
    }

    for (let rowIndex = 0; rowIndex < state.puzzle.rows.length; rowIndex += 1) {
      for (let colIndex = 0; colIndex < state.puzzle.rows[rowIndex].length; colIndex += 1) {
        const cell = state.puzzle.rows[rowIndex][colIndex];
        if (cell.canToggle && cell.currentState !== cell.correctState) {
          cell.currentState = cell.correctState;
          state.moves += 1;
          state.hintsUsed += 1;
          updateStats();
          renderBoard();
          setMessage(`Hint used: row ${rowIndex + 1}, column ${colIndex + 1} has been corrected.`);
          return;
        }
      }
    }

    setMessage('No hint available. The puzzle is already solved or no changeable cells need help.');
  }

  function saveGame() {
    if (!state.puzzle) {
      return;
    }

    const payload = {
      puzzle: state.puzzle,
      originalPuzzle: state.originalPuzzle,
      source: state.source,
      moves: state.moves,
      seconds: state.seconds,
      hintsUsed: state.hintsUsed,
      theme: dom.themePicker.value,
      showErrors: dom.showErrorsChk.checked
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    setMessage('Game saved successfully.');
  }

  function resumeGame() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setMessage('No saved game was found.');
      return;
    }

    const saved = JSON.parse(raw);
    stopTimer();
    state.puzzle = saved.puzzle;
    state.originalPuzzle = saved.originalPuzzle;
    state.source = saved.source;
    state.moves = saved.moves;
    state.seconds = saved.seconds;
    state.hintsUsed = saved.hintsUsed || 0;
    state.gameWon = false;

    dom.puzzleSource.value = saved.source;
    dom.showErrorsChk.checked = Boolean(saved.showErrors);
    dom.themePicker.value = saved.theme || 'classic';
    applyTheme(dom.themePicker.value);
    updateStats();
    renderBoard();
    startTimer();
    setMessage('Saved game resumed.');
  }

  function resetPuzzle() {
    if (!state.originalPuzzle) {
      return;
    }

    state.puzzle = clonePuzzle(state.originalPuzzle);
    state.moves = 0;
    state.seconds = 0;
    state.gameWon = false;
    state.hintsUsed = 0;
    dom.showErrorsChk.checked = false;
    updateStats();
    renderBoard();
    stopTimer();
    startTimer();
    setMessage('Puzzle reset to its original state.');
  }

  function updateStats() {
    dom.moveCount.textContent = String(state.moves);
    dom.timer.textContent = formatTime(state.seconds);
  }

  function startTimer() {
    stopTimer();
    state.timerId = window.setInterval(() => {
      state.seconds += 1;
      dom.timer.textContent = formatTime(state.seconds);
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function recordBestScore() {
    const scores = JSON.parse(localStorage.getItem(BEST_SCORE_KEY) || '{}');
    const sizeKey = getSizeKey();
    const currentScore = {
      moves: state.moves,
      seconds: state.seconds,
      hintsUsed: state.hintsUsed
    };

    const previous = scores[sizeKey];
    const currentValue = scoreValue(currentScore);
    const previousValue = previous ? scoreValue(previous) : Number.POSITIVE_INFINITY;

    if (currentValue < previousValue) {
      scores[sizeKey] = currentScore;
      localStorage.setItem(BEST_SCORE_KEY, JSON.stringify(scores));
    }
  }

  function renderBestScore() {
    const scores = JSON.parse(localStorage.getItem(BEST_SCORE_KEY) || '{}');
    const best = scores[getSizeKeyFromSource(dom.puzzleSource.value)];

    if (!best) {
      dom.bestScore.textContent = '--';
      return;
    }

    dom.bestScore.textContent = `${best.moves} moves / ${formatTime(best.seconds)}`;
  }

  function applyTheme(theme) {
    document.body.classList.remove('theme-ocean', 'theme-forest', 'theme-sunset');

    if (theme !== 'classic') {
      document.body.classList.add(`theme-${theme}`);
    }

    renderBoard();
    renderBestScore();
  }

  function setMessage(message) {
    dom.message.textContent = message;
  }

  function clonePuzzle(puzzle) {
    return JSON.parse(JSON.stringify(puzzle));
  }

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function getSizeKey() {
    if (!state.puzzle) {
      return getSizeKeyFromSource(state.source);
    }
    return `${state.puzzle.rows.length}x${state.puzzle.rows[0].length}`;
  }

  function getSizeKeyFromSource(source) {
    if (/^\d+x\d+$/.test(source)) {
      return source;
    }
    if (source === 'sample') {
      return '6x6';
    }
    return source;
  }

  function scoreValue(score) {
    return score.moves + score.seconds + (score.hintsUsed * 25);
  }
})();

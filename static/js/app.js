const boardEl = document.getElementById("board");
const minesEl = document.getElementById("mines");
const flagsEl = document.getElementById("flags");
const remainingEl = document.getElementById("remaining");
const progressEl = document.getElementById("progress");
const statusEl = document.getElementById("status");
const timerEl = document.getElementById("timer");
const bestEl = document.getElementById("best");
const difficultyEl = document.getElementById("difficulty");
const btnNew = document.getElementById("btnNew");
const btnStartGame = document.getElementById("btnStartGame");
const btnCancelNew = document.getElementById("btnCancelNew");
const newGameModal = document.getElementById("newGameModal");
const newGameMessage = document.getElementById("newGameMessage");
const pauseModal = document.getElementById("pauseModal");
const btnResume = document.getElementById("btnResume");
const btnRestart = document.getElementById("btnRestart");
const btnHint = document.getElementById("btnHint");
const btnPause = document.getElementById("btnPause");
const btnTheme = document.getElementById("btnTheme");
const btnSound = document.getElementById("btnSound");
const menuToggle = document.getElementById("menuToggle");
const navActions = document.getElementById("navActions");

let currentState = null;
let timer = null;
let elapsedSeconds = 0;
let hintCell = null;
let loadingGame = false;
let paused = false;
let audioContext = null;
let soundEnabled = localStorage.getItem("sound_enabled") !== "false";

function unlockAudio(){
  if(!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if(!AudioContextClass) return;
  if(!audioContext) audioContext = new AudioContextClass();
  if(audioContext.state === "suspended") audioContext.resume().catch(() => {});
}

function playTone(frequency, endFrequency, duration, waveform = "sine", volume = 0.045, delay = 0){
  if(!audioContext || audioContext.state !== "running") return;
  const start = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, start);
  if(endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.012, duration / 3));
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope);
  envelope.connect(audioContext.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playSound(name){
  if(!soundEnabled) return;
  unlockAudio();
  if(!audioContext || audioContext.state !== "running") return;
  switch(name){
    case "start":
      playTone(440, 550, 0.12, "sine", 0.035, 0);
      playTone(660, 780, 0.16, "sine", 0.04, 0.11);
      break;
    case "reveal":
      playTone(560, 430, 0.075, "sine", 0.025);
      break;
    case "flag":
      playTone(720, 900, 0.09, "triangle", 0.035);
      break;
    case "unflag":
      playTone(520, 350, 0.09, "triangle", 0.03);
      break;
    case "mine":
      playTone(190, 58, 0.42, "sawtooth", 0.07);
      playTone(105, 48, 0.28, "square", 0.025, 0.08);
      break;
    case "win":
      playTone(523, 659, 0.16, "triangle", 0.04, 0);
      playTone(659, 784, 0.16, "triangle", 0.04, 0.14);
      playTone(784, 1047, 0.28, "triangle", 0.045, 0.28);
      break;
    case "hint":
      playTone(880, 1175, 0.12, "sine", 0.035);
      break;
    case "pause":
      playTone(420, 300, 0.11, "sine", 0.03);
      break;
    case "resume":
      playTone(440, 660, 0.12, "sine", 0.03);
      break;
    case "toggle":
      playTone(620, 820, 0.1, "sine", 0.03);
      break;
    default:
      break;
  }
}

function updateSoundButton(){
  btnSound.textContent = soundEnabled ? "Sonido: Sí" : "Sonido: No";
  btnSound.setAttribute("aria-label", soundEnabled ? "Desactivar sonido" : "Activar sonido");
  btnSound.setAttribute("aria-pressed", String(soundEnabled));
}

function toggleSound(){
  soundEnabled = !soundEnabled;
  localStorage.setItem("sound_enabled", String(soundEnabled));
  updateSoundButton();
  if(soundEnabled) playSound("toggle");
}

function closeMenu(){
  navActions.classList.remove("is-open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Abrir menú");
}

function setStatus(text){
  statusEl.textContent = text;
}

function formatTime(seconds){
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function bestKey(){
  return `best_time_${difficultyEl.value}`;
}

function renderBestTime(){
  const best = Number(localStorage.getItem(bestKey()) || 0);
  bestEl.textContent = best ? formatTime(best) : "—";
}

function startTimer(){
  clearInterval(timer);
  timer = setInterval(() => {
    if(paused) return;
    elapsedSeconds += 1;
    timerEl.textContent = formatTime(elapsedSeconds);
  }, 1000);
}

function stopTimerAndPersistIfNeeded(){
  clearInterval(timer);
  if(currentState?.win){
    const key = bestKey();
    const currentBest = Number(localStorage.getItem(key) || 0);
    if(!currentBest || elapsedSeconds < currentBest){
      localStorage.setItem(key, String(elapsedSeconds));
      renderBestTime();
    }
  }
}

function fitBoardToViewport(state){
  const wrapper = boardEl.parentElement;
  if(!wrapper || !state?.rows || !state?.cols) return;

  const wrapperRect = wrapper.getBoundingClientRect();
  const wrapperStyle = window.getComputedStyle(wrapper);
  const horizontalPadding = parseFloat(wrapperStyle.paddingLeft) + parseFloat(wrapperStyle.paddingRight);
  const verticalPadding = parseFloat(wrapperStyle.paddingTop) + parseFloat(wrapperStyle.paddingBottom);
  const availableWidth = Math.max(0, wrapperRect.width - horizontalPadding);
  const availableHeight = Math.max(0, wrapperRect.height - verticalPadding);

  const gap = window.innerWidth <= 420 ? 2 : window.innerWidth <= 720 ? 3 : 4;
  const boardChrome = 14; // 6px inner padding on each side + 2px border
  const maxByWidth = Math.floor((availableWidth - boardChrome - (state.cols - 1) * gap) / state.cols);
  const maxByHeight = Math.floor((availableHeight - boardChrome - (state.rows - 1) * gap) / state.rows);
  const cellSize = Math.max(6, Math.min(maxByWidth, maxByHeight));

  document.documentElement.style.setProperty("--cell-size", `${cellSize}px`);
  document.documentElement.style.setProperty("--cell-gap", `${gap}px`);
}

async function apiPost(url, data){
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try{
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": CSRF_TOKEN,
      },
      body: JSON.stringify(data ?? {}),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if(!res.ok) throw new Error(json?.error || `Error ${res.status}`);
    return json;
  }catch(err){
    if(err?.name === "AbortError"){
      throw new Error("Tiempo de espera agotado. Reintentá en unos segundos.");
    }
    throw err;
  }finally{
    clearTimeout(timeoutId);
  }
}

function setLoadingUi(isLoading){
  loadingGame = isLoading;
  btnNew.disabled = isLoading;
  btnStartGame.disabled = isLoading;
  difficultyEl.disabled = isLoading;
  btnHint.disabled = isLoading || !currentState || currentState.over;
  btnPause.disabled = isLoading || !currentState || currentState.over;
}

function neighbors(r, c, rows, cols){
  const out = [];
  for(let dr = -1; dr <= 1; dr += 1){
    for(let dc = -1; dc <= 1; dc += 1){
      if(dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if(nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push([nr, nc]);
    }
  }
  return out;
}

function getAiHint(state){
  const safeMoves = [];
  const grid = state.grid;
  for(const row of grid){
    for(const cell of row){
      if(!cell.revealed || !cell.count) continue;
      const around = neighbors(cell.r, cell.c, state.rows, state.cols);
      const hidden = [];
      let flagged = 0;
      for(const [nr, nc] of around){
        const n = grid[nr][nc];
        if(n.flagged) flagged += 1;
        if(!n.revealed && !n.flagged) hidden.push(n);
      }
      if(hidden.length && flagged === cell.count) safeMoves.push(...hidden);
    }
  }
  if(safeMoves.length) return safeMoves[Math.floor(Math.random() * safeMoves.length)];

  const fallback = [];
  for(const row of grid){
    for(const cell of row){
      if(!cell.revealed && !cell.flagged) fallback.push(cell);
    }
  }
  return fallback.length ? fallback[Math.floor(Math.random() * fallback.length)] : null;
}

function render(state){
  currentState = state;
  boardEl.classList.remove("is-idle");
  minesEl.textContent = state.mines;
  flagsEl.textContent = state.flaggedCount;
  remainingEl.textContent = state.remainingMines ?? Math.max(0, state.mines - state.flaggedCount);
  const safeCells = state.rows * state.cols - state.mines;
  const progress = safeCells ? Math.round((state.revealedCount / safeCells) * 100) : 0;
  progressEl.textContent = `${progress}%`;
  boardEl.classList.toggle("paused", paused);

  if(state.over){
    setStatus(state.win ? "Ganaste 🏁" : "Boom 💥");
    stopTimerAndPersistIfNeeded();
  }else if(paused){
    setStatus("Pausa activa");
  }else{
    setStatus("En juego");
  }

  fitBoardToViewport(state);
  boardEl.style.gridTemplateColumns = `repeat(${state.cols}, var(--cell-size))`;
  boardEl.style.gridTemplateRows = `repeat(${state.rows}, var(--cell-size))`;

  boardEl.innerHTML = "";
  for(const row of state.grid){
    for(const cell of row){
      const el = document.createElement("div");
      el.className = "cell";
      el.setAttribute("role", "gridcell");
      el.setAttribute("aria-label", describeCell(cell));
      el.dataset.r = String(cell.r);
      el.dataset.c = String(cell.c);

      if(hintCell && cell.r === hintCell.r && cell.c === hintCell.c) el.classList.add("hint-cell");

      if(cell.revealed){
        el.classList.add("revealed");
        if(cell.mine){
          el.classList.add("mine");
          el.innerHTML = '<span class="tiny">✹</span>';
        }else{
          el.textContent = cell.count ? String(cell.count) : "";
        }
      }else if(cell.flagged){
        el.classList.add("flagged");
        el.innerHTML = '<span class="tiny">⚑</span>';
      }

      let suppressNextClick = false;
      el.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if(suppressNextClick){
          suppressNextClick = false;
          return;
        }
        if(currentState?.over || paused) return;
        hintCell = null;
        await onReveal(cell.r, cell.c);
      });

      el.addEventListener("contextmenu", async (ev) => {
        ev.preventDefault();
        if(currentState?.over || paused) return;
        hintCell = null;
        await onToggleFlag(cell.r, cell.c);
      });

      let longPressTimer = null;
      el.addEventListener("pointerdown", (ev) => {
        if(ev.pointerType === "mouse" || currentState?.over || paused) return;
        longPressTimer = setTimeout(async () => {
          hintCell = null;
          suppressNextClick = true;
          await onToggleFlag(cell.r, cell.c);
          longPressTimer = null;
        }, 520);
      });
      el.addEventListener("pointerup", () => clearTimeout(longPressTimer));
      el.addEventListener("pointercancel", () => clearTimeout(longPressTimer));
      el.addEventListener("pointerleave", () => clearTimeout(longPressTimer));

      el.addEventListener("dblclick", async (ev) => {
        ev.preventDefault();
        if(currentState?.over || paused || !cell.revealed || cell.mine) return;
        hintCell = null;
        await onReveal(cell.r, cell.c);
      });

      boardEl.appendChild(el);
    }
  }
  setLoadingUi(loadingGame);
}

function openNewGameModal(){
  if(loadingGame || newGameModal.open) return;
  newGameMessage.textContent = "";
  newGameMessage.classList.remove("is-visible");
  newGameModal.showModal();
}

function openPauseModal(){
  if(!currentState || currentState.over || loadingGame) return;
  if(paused){
    if(!pauseModal.open) pauseModal.showModal();
    return;
  }
  paused = true;
  boardEl.classList.add("paused");
  setStatus("Pausa activa");
  playSound("pause");
  pauseModal.showModal();
}

function resumeGame(){
  if(!currentState || currentState.over) return;
  paused = false;
  if(pauseModal.open) pauseModal.close();
  boardEl.classList.remove("paused");
  setStatus("En juego");
  playSound("resume");
  btnPause.focus();
}

async function restartFromPause(){
  if(pauseModal.open) pauseModal.close();
  paused = false;
  await newGame();
}

async function newGame(){
  if(loadingGame) return;
  newGameMessage.textContent = "";
  newGameMessage.classList.remove("is-visible");
  setStatus("Creando partida…");
  setLoadingUi(true);
  elapsedSeconds = 0;
  timerEl.textContent = "00:00";
  clearInterval(timer);
  hintCell = null;
  paused = false;
  btnPause.textContent = "Pausar";
  renderBestTime();
  try{
    const json = await apiPost("/api/new", { difficulty: difficultyEl.value });
    render(json.state);
    if(newGameModal.open) newGameModal.close();
    if(pauseModal.open) pauseModal.close();
    btnNew.textContent = "Nueva partida";
    closeMenu();
    playSound("start");
    startTimer();
  }catch(err){
    const message = `No se pudo iniciar: ${err.message}`;
    newGameMessage.textContent = message;
    newGameMessage.classList.add("is-visible");
    setStatus(message);
  }finally{
    setLoadingUi(false);
  }
}

async function onReveal(r, c){
  try{
    const previousState = currentState;
    const json = await apiPost("/api/reveal", { r, c });
    const nextState = json.state;
    if(nextState.over){
      playSound(nextState.win ? "win" : "mine");
    }else if(nextState.revealedCount > (previousState?.revealedCount ?? 0)){
      playSound("reveal");
    }
    render(nextState);
  }catch(err){
    setStatus(err.message);
  }
}

async function onToggleFlag(r, c){
  try{
    const wasFlagged = Boolean(currentState?.grid?.[r]?.[c]?.flagged);
    const json = await apiPost("/api/toggle-flag", { r, c });
    const isFlagged = Boolean(json.state.grid?.[r]?.[c]?.flagged);
    if(wasFlagged !== isFlagged) playSound(isFlagged ? "flag" : "unflag");
    render(json.state);
  }catch(err){
    setStatus(err.message);
  }
}

function toggleTheme(){
  const next = document.body.dataset.theme === "light" ? "dark" : "light";
  document.body.dataset.theme = next;
  localStorage.setItem("theme", next);
}

function describeCell(cell){
  const row = cell.r + 1;
  const col = cell.c + 1;
  if(cell.revealed && cell.mine) return `Mina en fila ${row}, columna ${col}`;
  if(cell.revealed) return cell.count ? `Celda revelada con ${cell.count} minas cerca en fila ${row}, columna ${col}` : `Celda vacía revelada en fila ${row}, columna ${col}`;
  if(cell.flagged) return `Bandera en fila ${row}, columna ${col}`;
  return `Celda oculta en fila ${row}, columna ${col}`;
}

function togglePause(){
  openPauseModal();
}

function askHint(){
  if(paused){
    setStatus("Reanudá la partida para pedir una pista.");
    return;
  }
  if(!currentState){
    setStatus("La pista IA necesita una partida activa.");
    return;
  }
  if(currentState.over){
    setStatus("La partida terminó. Iniciá una nueva para usar Pista IA.");
    return;
  }
  hintCell = getAiHint(currentState);
  if(hintCell){
    setStatus(`Pista IA: probá en fila ${hintCell.r + 1}, columna ${hintCell.c + 1}`);
    playSound("hint");
    render(currentState);
  }
}

btnNew.addEventListener("click", () => openNewGameModal());
btnStartGame.addEventListener("click", () => { newGame().catch((err) => setStatus(err.message)); });
btnCancelNew.addEventListener("click", () => newGameModal.close());
btnPause.addEventListener("click", () => openPauseModal());
btnResume.addEventListener("click", () => resumeGame());
btnRestart.addEventListener("click", () => { restartFromPause().catch((err) => setStatus(err.message)); });
pauseModal.addEventListener("cancel", (event) => {
  event.preventDefault();
  resumeGame();
});
menuToggle.addEventListener("click", () => {
  const isOpen = navActions.classList.toggle("is-open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
});
navActions.addEventListener("click", (event) => {
  if(event.target.closest("button")) closeMenu();
});
btnHint.addEventListener("click", () => askHint());
btnSound.addEventListener("click", () => toggleSound());
btnTheme.addEventListener("click", () => toggleTheme());
document.addEventListener("pointerdown", unlockAudio, { capture: true });
document.addEventListener("keydown", unlockAudio, { capture: true });
difficultyEl.addEventListener("change", () => {
  renderBestTime();
  setStatus(currentState ? "Dificultad seleccionada. Iniciá una nueva partida para aplicarla." : "Listo para comenzar");
});

window.addEventListener("resize", () => {
  if(currentState) fitBoardToViewport(currentState);
});

if(typeof ResizeObserver !== "undefined"){
  const boardResizeObserver = new ResizeObserver(() => {
    if(currentState) fitBoardToViewport(currentState);
  });
  boardResizeObserver.observe(boardEl.parentElement);
}

window.addEventListener("keydown", (ev) => {
  if(ev.key === "Escape") closeMenu();
  if(ev.key.toLowerCase() === "h") askHint();
  if(ev.key.toLowerCase() === "n") openNewGameModal();
  if(ev.key.toLowerCase() === "p") openPauseModal();
  if(ev.key.toLowerCase() === "t") toggleTheme();
});

const savedTheme = localStorage.getItem("theme");
if(savedTheme) document.body.dataset.theme = savedTheme;
renderBestTime();
updateSoundButton();
setStatus("Listo");
setLoadingUi(false);

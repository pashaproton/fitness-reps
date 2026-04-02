import {
  addSet,
  createExercise,
  deleteSet,
  getExerciseById,
  getExerciseHistory,
  getExercises,
  getTodayDate,
} from "./db.js";

const state = {
  currentExerciseId: null,
};

const elements = {
  homeScreen: document.getElementById("homeScreen"),
  exerciseScreen: document.getElementById("exerciseScreen"),
  screenTitle: document.getElementById("screenTitle"),
  screenSubtitle: document.getElementById("screenSubtitle"),
  backButton: document.getElementById("backButton"),
  exerciseForm: document.getElementById("exerciseForm"),
  exerciseName: document.getElementById("exerciseName"),
  exerciseList: document.getElementById("exerciseList"),
  emptyExercises: document.getElementById("emptyExercises"),
  exerciseCount: document.getElementById("exerciseCount"),
  exerciseTitle: document.getElementById("exerciseTitle"),
  todayLabel: document.getElementById("todayLabel"),
  setForm: document.getElementById("setForm"),
  repsInput: document.getElementById("repsInput"),
  todaySets: document.getElementById("todaySets"),
  emptyTodaySets: document.getElementById("emptyTodaySets"),
  todayTotal: document.getElementById("todayTotal"),
  todaySetCount: document.getElementById("todaySetCount"),
  historyList: document.getElementById("historyList"),
  emptyHistory: document.getElementById("emptyHistory"),
  quickAddContainer: document.getElementById("quickAddContainer"),
};

function showHomeScreen() {
  elements.homeScreen.classList.add("active");
  elements.exerciseScreen.classList.remove("active");
  elements.backButton.classList.add("hidden");
  elements.screenTitle.textContent = "Fitness Reps";
  elements.screenSubtitle.textContent = "Track sets without the nonsense";
  state.currentExerciseId = null;
}

function showExerciseScreen() {
  elements.homeScreen.classList.remove("active");
  elements.exerciseScreen.classList.add("active");
  elements.backButton.classList.remove("hidden");
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function createExerciseCard(exercise) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "exercise-card";
  button.innerHTML = `
    <div>
      <h3>${escapeHtml(exercise.name)}</h3>
      <p>Tap to track reps</p>
    </div>
    <span class="pill">Open</span>
  `;

  button.addEventListener("click", () => openExercise(exercise.id));
  return button;
}

function createSetChip(setRecord) {
  const chip = document.createElement("div");
  chip.className = "chip";

  const repsLabel = document.createElement("span");
  repsLabel.textContent = `${setRecord.reps} reps`;

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "chip-delete";
  deleteButton.setAttribute("aria-label", `Delete set of ${setRecord.reps} reps`);
  deleteButton.textContent = "✕";
  deleteButton.addEventListener("click", async () => {
    await deleteSet(setRecord.id);
    await refreshCurrentExercise();
  });

  chip.append(repsLabel, deleteButton);
  return chip;
}

function createQuickAddButton(reps) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "quick-chip";
  button.textContent = `+${reps}`;
  button.addEventListener("click", async () => {
    if (!state.currentExerciseId) {
      return;
    }

    await addSet(state.currentExerciseId, reps);
    await refreshCurrentExercise();
  });
  return button;
}

function renderExercises(exercises) {
  elements.exerciseList.innerHTML = "";
  elements.exerciseCount.textContent = String(exercises.length);
  elements.emptyExercises.classList.toggle("hidden", exercises.length > 0);

  for (const exercise of exercises) {
    elements.exerciseList.appendChild(createExerciseCard(exercise));
  }
}

function renderTodaySets(todaySets) {
  elements.todaySets.innerHTML = "";
  elements.quickAddContainer.innerHTML = "";

  const total = todaySets.reduce((sum, setRecord) => sum + setRecord.reps, 0);
  elements.todayTotal.textContent = String(total);
  elements.todaySetCount.textContent = String(todaySets.length);
  elements.emptyTodaySets.classList.toggle("hidden", todaySets.length > 0);

  for (const setRecord of todaySets) {
    elements.todaySets.appendChild(createSetChip(setRecord));
  }

  const uniqueRecentReps = [...new Set(todaySets.map((setRecord) => setRecord.reps).reverse())].slice(0, 4);
  for (const reps of uniqueRecentReps) {
    elements.quickAddContainer.appendChild(createQuickAddButton(reps));
  }
}

function renderHistory(history) {
  elements.historyList.innerHTML = "";

  const nonEmptyHistory = history.filter((item) => item.sets.length > 0);
  elements.emptyHistory.classList.toggle("hidden", nonEmptyHistory.length > 0);

  for (const item of nonEmptyHistory) {
    const total = item.sets.reduce((sum, setRecord) => sum + setRecord.reps, 0);
    const dayCard = document.createElement("article");
    dayCard.className = "history-day";

    const setsMarkup = item.sets
      .map((setRecord) => `<span class="history-set">${setRecord.reps}</span>`)
      .join("");

    dayCard.innerHTML = `
      <div class="section-header">
        <div>
          <h3>${escapeHtml(formatDate(item.session.date))}</h3>
          <p>${item.sets.length} sets</p>
        </div>
        <strong>${total} reps</strong>
      </div>
      <div class="history-day-sets">${setsMarkup}</div>
    `;

    elements.historyList.appendChild(dayCard);
  }
}

async function refreshExerciseList() {
  const exercises = await getExercises();
  renderExercises(exercises);
}

async function openExercise(exerciseId) {
  state.currentExerciseId = exerciseId;
  await refreshCurrentExercise();
  showExerciseScreen();
  elements.repsInput.focus();
}

async function refreshCurrentExercise() {
  if (!state.currentExerciseId) {
    return;
  }

  const exercise = await getExerciseById(state.currentExerciseId);
  if (!exercise) {
    showHomeScreen();
    await refreshExerciseList();
    return;
  }

  const history = await getExerciseHistory(exercise.id);
  const today = getTodayDate();
  const todayEntry = history.find((item) => item.session.date === today);
  const todaySets = todayEntry?.sets ?? [];

  elements.screenTitle.textContent = exercise.name;
  elements.screenSubtitle.textContent = "Exercise details";
  elements.exerciseTitle.textContent = exercise.name;
  elements.todayLabel.textContent = formatDate(today);

  renderTodaySets(todaySets);
  renderHistory(history);
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function handleExerciseSubmit(event) {
  event.preventDefault();

  const name = elements.exerciseName.value.trim();
  if (!name) {
    return;
  }

  await createExercise(name);
  elements.exerciseName.value = "";
  await refreshExerciseList();
}

async function handleSetSubmit(event) {
  event.preventDefault();

  if (!state.currentExerciseId) {
    return;
  }

  const reps = Number(elements.repsInput.value);
  if (!Number.isInteger(reps) || reps <= 0) {
    return;
  }

  await addSet(state.currentExerciseId, reps);
  elements.repsInput.value = "";
  await refreshCurrentExercise();
  elements.repsInput.focus();
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.error("Service worker registration failed:", error);
      });
    });
  }
}

function bindEvents() {
  elements.exerciseForm.addEventListener("submit", handleExerciseSubmit);
  elements.setForm.addEventListener("submit", handleSetSubmit);
  elements.backButton.addEventListener("click", async () => {
    showHomeScreen();
    await refreshExerciseList();
  });
}

async function init() {
  bindEvents();
  registerServiceWorker();
  showHomeScreen();
  await refreshExerciseList();
}

init().catch((error) => {
  console.error(error);
  alert("Something went wrong while starting the app.");
});

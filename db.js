const DB_NAME = "fitness_reps_db";
const DB_VERSION = 1;

const EXERCISES_STORE = "exercises";
const SESSIONS_STORE = "sessions";
const SETS_STORE = "sets";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(EXERCISES_STORE)) {
        const exercisesStore = db.createObjectStore(EXERCISES_STORE, { keyPath: "id" });
        exercisesStore.createIndex("name", "name", { unique: true });
        exercisesStore.createIndex("createdAt", "createdAt", { unique: false });
      }

      if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
        const sessionsStore = db.createObjectStore(SESSIONS_STORE, { keyPath: "id" });
        sessionsStore.createIndex("exerciseId", "exerciseId", { unique: false });
        sessionsStore.createIndex("date", "date", { unique: false });
        sessionsStore.createIndex("exerciseId_date", ["exerciseId", "date"], { unique: true });
      }

      if (!db.objectStoreNames.contains(SETS_STORE)) {
        const setsStore = db.createObjectStore(SETS_STORE, { keyPath: "id" });
        setsStore.createIndex("sessionId", "sessionId", { unique: false });
        setsStore.createIndex("createdAt", "createdAt", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function promisifyRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function todayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function getExercises() {
  const db = await openDb();
  const tx = db.transaction(EXERCISES_STORE, "readonly");
  const store = tx.objectStore(EXERCISES_STORE);
  const result = await promisifyRequest(store.getAll());
  db.close();

  return result.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createExercise(name) {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error("Exercise name is required.");
  }

  const existing = await findExerciseByName(normalizedName);
  if (existing) {
    return existing;
  }

  const db = await openDb();
  const tx = db.transaction(EXERCISES_STORE, "readwrite");
  const store = tx.objectStore(EXERCISES_STORE);

  const exercise = {
    id: createId(),
    name: normalizedName,
    createdAt: new Date().toISOString(),
  };

  await promisifyRequest(store.add(exercise));
  db.close();
  return exercise;
}

export async function findExerciseByName(name) {
  const db = await openDb();
  const tx = db.transaction(EXERCISES_STORE, "readonly");
  const index = tx.objectStore(EXERCISES_STORE).index("name");
  const result = await promisifyRequest(index.get(name.trim()));
  db.close();
  return result ?? null;
}

export async function getExerciseById(id) {
  const db = await openDb();
  const tx = db.transaction(EXERCISES_STORE, "readonly");
  const store = tx.objectStore(EXERCISES_STORE);
  const result = await promisifyRequest(store.get(id));
  db.close();
  return result ?? null;
}

export async function getOrCreateSession(exerciseId, date = todayDate()) {
  const db = await openDb();
  const tx = db.transaction(SESSIONS_STORE, "readwrite");
  const store = tx.objectStore(SESSIONS_STORE);
  const index = store.index("exerciseId_date");

  const existing = await promisifyRequest(index.get([exerciseId, date]));
  if (existing) {
    db.close();
    return existing;
  }

  const session = {
    id: createId(),
    exerciseId,
    date,
    createdAt: new Date().toISOString(),
  };

  await promisifyRequest(store.add(session));
  db.close();
  return session;
}

export async function addSet(exerciseId, reps, date = todayDate()) {
  const parsedReps = Number(reps);
  if (!Number.isInteger(parsedReps) || parsedReps <= 0) {
    throw new Error("Reps must be a positive integer.");
  }

  const session = await getOrCreateSession(exerciseId, date);

  const db = await openDb();
  const tx = db.transaction(SETS_STORE, "readwrite");
  const store = tx.objectStore(SETS_STORE);

  const newSet = {
    id: createId(),
    sessionId: session.id,
    reps: parsedReps,
    createdAt: new Date().toISOString(),
  };

  await promisifyRequest(store.add(newSet));
  db.close();

  return newSet;
}

export async function deleteSet(setId) {
  const db = await openDb();
  const tx = db.transaction(SETS_STORE, "readwrite");
  const store = tx.objectStore(SETS_STORE);
  await promisifyRequest(store.delete(setId));
  db.close();
}

export async function getSetsForSession(sessionId) {
  const db = await openDb();
  const tx = db.transaction(SETS_STORE, "readonly");
  const index = tx.objectStore(SETS_STORE).index("sessionId");
  const result = await promisifyRequest(index.getAll(sessionId));
  db.close();

  return result.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

export async function getExerciseHistory(exerciseId) {
  const db = await openDb();
  const tx = db.transaction([SESSIONS_STORE, SETS_STORE], "readonly");
  const sessionsStore = tx.objectStore(SESSIONS_STORE);
  const sessionsIndex = sessionsStore.index("exerciseId");
  const sessions = await promisifyRequest(sessionsIndex.getAll(exerciseId));

  const setsStore = tx.objectStore(SETS_STORE);
  const history = [];

  for (const session of sessions) {
    const sets = await promisifyRequest(setsStore.index("sessionId").getAll(session.id));
    history.push({
      session,
      sets: sets.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
    });
  }

  db.close();

  return history.sort((a, b) => b.session.date.localeCompare(a.session.date));
}

export function getTodayDate() {
  return todayDate();
}

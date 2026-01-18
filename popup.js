const STORAGE_KEYS = {
  keywords: "xMuteKeywords",
  synced: "xMuteSyncedKeywords",
  syncState: "xMuteSyncState",
};

const pendingCountEl = document.getElementById("pendingCount");
const syncedCountEl = document.getElementById("syncedCount");
const statusEl = document.getElementById("status");
const startSyncBtn = document.getElementById("startSync");
const openOptionsBtn = document.getElementById("openOptions");

async function loadState() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.keywords,
    STORAGE_KEYS.synced,
    STORAGE_KEYS.syncState,
  ]);

  const keywords = data[STORAGE_KEYS.keywords] || [];
  const synced = data[STORAGE_KEYS.synced] || [];
  const syncState = data[STORAGE_KEYS.syncState] || {};
  const syncedSet = new Set(synced);

  const pending = keywords.filter((k) => !syncedSet.has(k));

  pendingCountEl.textContent = pending.length;
  syncedCountEl.textContent = syncedSet.size;

  if (keywords.length === 0) {
    statusEl.textContent = "No keywords imported. Open settings to import a CSV.";
    statusEl.className = "status";
    startSyncBtn.disabled = true;
  } else if (syncState.running) {
    statusEl.textContent = `Syncing... ${syncedSet.size}/${keywords.length}`;
    statusEl.className = "status running";
    startSyncBtn.disabled = true;
  } else if (syncState.lastError) {
    statusEl.textContent = `Error: ${syncState.lastError}`;
    statusEl.className = "status error";
    startSyncBtn.disabled = pending.length === 0;
  } else if (pending.length === 0) {
    statusEl.textContent = "All keywords synced!";
    statusEl.className = "status complete";
    startSyncBtn.disabled = true;
  } else {
    statusEl.textContent = `${pending.length} keywords ready to sync`;
    statusEl.className = "status";
    startSyncBtn.disabled = false;
  }
}

startSyncBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "startSync" });
  window.close();
});

openOptionsBtn.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
  window.close();
});

// Listen for changes
chrome.storage.onChanged.addListener(() => {
  loadState();
});

loadState();

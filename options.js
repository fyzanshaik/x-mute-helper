const STORAGE_KEYS = {
  keywords: "xMuteKeywords",
  synced: "xMuteSyncedKeywords",
  syncState: "xMuteSyncState",
};

const csvFileInput = document.getElementById("csvFile");
const importButton = document.getElementById("importCsv");
const resetOnImportCheckbox = document.getElementById("resetOnImport");
const resetSyncedButton = document.getElementById("resetSynced");
const startSyncButton = document.getElementById("startSync");
const stopSyncButton = document.getElementById("stopSync");
const csvStatus = document.getElementById("csvStatus");
const totalCountEl = document.getElementById("totalCount");
const pendingCountEl = document.getElementById("pendingCount");
const syncedCountEl = document.getElementById("syncedCount");
const pendingListEl = document.getElementById("pendingList");
const syncedListEl = document.getElementById("syncedList");
const syncStatusText = document.getElementById("syncStatusText");
const progressBar = document.getElementById("progressBar");
const syncDetails = document.getElementById("syncDetails");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && (char === "," || char === "\n")) {
      row.push(current);
      current = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
      continue;
    }
    if (char === "\r") {
      continue;
    }
    current += char;
  }
  row.push(current);
  rows.push(row);
  return rows;
}

function normalizeKeyword(value) {
  return value.trim().toLowerCase();
}

function renderKeywordLists(keywords, syncedSet) {
  const pending = keywords.filter((k) => !syncedSet.has(k));
  const synced = keywords.filter((k) => syncedSet.has(k));

  totalCountEl.textContent = keywords.length;
  pendingCountEl.textContent = pending.length;
  syncedCountEl.textContent = synced.length;

  pendingListEl.innerHTML = "";
  if (pending.length === 0) {
    pendingListEl.innerHTML = '<li class="empty-state">No pending keywords</li>';
  } else {
    pending.slice(0, 50).forEach((word) => {
      const li = document.createElement("li");
      li.textContent = word;
      pendingListEl.appendChild(li);
    });
    if (pending.length > 50) {
      const li = document.createElement("li");
      li.textContent = `... and ${pending.length - 50} more`;
      li.className = "empty-state";
      pendingListEl.appendChild(li);
    }
  }

  syncedListEl.innerHTML = "";
  if (synced.length === 0) {
    syncedListEl.innerHTML = '<li class="empty-state">No synced keywords yet</li>';
  } else {
    synced.slice(0, 50).forEach((word) => {
      const li = document.createElement("li");
      li.textContent = word;
      syncedListEl.appendChild(li);
    });
    if (synced.length > 50) {
      const li = document.createElement("li");
      li.textContent = `... and ${synced.length - 50} more`;
      li.className = "empty-state";
      syncedListEl.appendChild(li);
    }
  }

  startSyncButton.disabled = pending.length === 0;
}

function renderSyncState(syncState, keywords, syncedSet) {
  const pending = keywords.filter((k) => !syncedSet.has(k));
  const total = keywords.length;
  const syncedCount = syncedSet.size;

  if (!syncState) {
    syncStatusText.textContent = "Ready to sync";
    syncStatusText.className = "sync-status idle";
    progressBar.style.width = "0%";
    syncDetails.textContent = "";
    return;
  }

  if (syncState.running) {
    syncStatusText.textContent = "Syncing...";
    syncStatusText.className = "sync-status running";
    const progress = total > 0 ? (syncedCount / total) * 100 : 0;
    progressBar.style.width = `${progress}%`;
  } else if (syncState.lastError) {
    syncStatusText.textContent = "Error occurred";
    syncStatusText.className = "sync-status error";
  } else if (syncState.stopped) {
    syncStatusText.textContent = "Stopped by user";
    syncStatusText.className = "sync-status idle";
  } else if (pending.length === 0 && total > 0) {
    syncStatusText.textContent = "All keywords synced!";
    syncStatusText.className = "sync-status complete";
    progressBar.style.width = "100%";
  } else {
    syncStatusText.textContent = "Ready to sync";
    syncStatusText.className = "sync-status idle";
  }

  const details = [];
  if (syncState.running || syncState.lastKeyword) {
    details.push(`Progress: ${syncedCount}/${total}`);
  }
  if (syncState.lastKeyword) {
    details.push(`Last synced: "${syncState.lastKeyword}"`);
  }
  if (syncState.lastError) {
    details.push(`Error: ${syncState.lastError}`);
  }
  if (syncState.stopped) {
    details.push("You can resume by clicking Start Sync again.");
  }
  syncDetails.textContent = details.join(" · ");
}

async function loadState() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.keywords,
    STORAGE_KEYS.synced,
    STORAGE_KEYS.syncState,
  ]);
  const keywords = data[STORAGE_KEYS.keywords] || [];
  const synced = data[STORAGE_KEYS.synced] || [];
  const syncState = data[STORAGE_KEYS.syncState] || null;
  const syncedSet = new Set(synced);

  renderKeywordLists(keywords, syncedSet);
  renderSyncState(syncState, keywords, syncedSet);

  if (keywords.length === 0) {
    csvStatus.textContent = "No keywords imported. Select a CSV file to get started.";
  } else {
    const pending = keywords.filter((k) => !syncedSet.has(k));
    csvStatus.textContent = `${keywords.length} keywords loaded. ${pending.length} pending, ${syncedSet.size} already synced.`;
    csvStatus.className = "status";
  }
}

importButton.addEventListener("click", async () => {
  const file = csvFileInput.files && csvFileInput.files[0];
  if (!file) {
    csvStatus.textContent = "Please choose a CSV file first.";
    csvStatus.className = "status error";
    return;
  }

  csvStatus.textContent = `Importing ${file.name}...`;
  csvStatus.className = "status";

  const text = await file.text();
  const rows = parseCsv(text);
  const rawKeywords = rows
    .map((row) => (row[0] ?? "").toString())
    .filter((value) => value.trim().length > 0);

  const normalized = [];
  const seen = new Set();
  rawKeywords.forEach((value) => {
    const norm = normalizeKeyword(value);
    if (!norm || seen.has(norm)) {
      return;
    }
    seen.add(norm);
    normalized.push(norm);
  });

  if (normalized.length === 0) {
    csvStatus.textContent = "No valid keywords found in the CSV file.";
    csvStatus.className = "status error";
    return;
  }

  let nextSynced = [];
  if (!resetOnImportCheckbox.checked) {
    const existing = await chrome.storage.local.get([STORAGE_KEYS.synced]);
    const prevSynced = new Set(existing[STORAGE_KEYS.synced] || []);
    nextSynced = normalized.filter((word) => prevSynced.has(word));
  }

  await chrome.storage.local.set({
    [STORAGE_KEYS.keywords]: normalized,
    [STORAGE_KEYS.synced]: nextSynced,
    [STORAGE_KEYS.syncState]: {
      running: false,
      total: normalized.length,
      currentIndex: nextSynced.length,
      lastKeyword: "",
      lastError: "",
      stopped: false,
    },
  });

  const pending = normalized.length - nextSynced.length;
  csvStatus.textContent = `Imported ${normalized.length} keywords from ${file.name}. ${pending} pending, ${nextSynced.length} already synced.`;
  csvStatus.className = "status success";

  await loadState();
});

csvFileInput.addEventListener("change", () => {
  const file = csvFileInput.files && csvFileInput.files[0];
  if (!file) {
    csvStatus.textContent = "Please choose a CSV file.";
    return;
  }
  csvStatus.textContent = `Selected: ${file.name}. Click Import to load keywords.`;
  csvStatus.className = "status";
});

resetSyncedButton.addEventListener("click", async () => {
  if (!confirm("This will clear the synced cache. All keywords will be marked as pending. Continue?")) {
    return;
  }

  await chrome.storage.local.set({
    [STORAGE_KEYS.synced]: [],
    [STORAGE_KEYS.syncState]: {
      running: false,
      total: 0,
      currentIndex: 0,
      lastKeyword: "",
      lastError: "",
      stopped: false,
    },
  });

  csvStatus.textContent = "Synced cache cleared. All keywords are now pending.";
  csvStatus.className = "status success";
  await loadState();
});

startSyncButton.addEventListener("click", async () => {
  csvStatus.textContent = "Starting sync...";
  csvStatus.className = "status";
  await chrome.runtime.sendMessage({ type: "startSync" });
});

stopSyncButton.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "stopSync" });
  csvStatus.textContent = "Sync stopped. You can resume later.";
  csvStatus.className = "status";
});

chrome.storage.onChanged.addListener(async (changes) => {
  if (
    changes[STORAGE_KEYS.keywords] ||
    changes[STORAGE_KEYS.synced] ||
    changes[STORAGE_KEYS.syncState]
  ) {
    await loadState();
  }
});

loadState();

const STORAGE_KEYS = {
  keywords: "xMuteKeywords",
  synced: "xMuteSyncedKeywords",
  syncState: "xMuteSyncState",
};

const MUTED_KEYWORDS_URL = "https://x.com/settings/muted_keywords";
const ADD_MUTED_KEYWORD_URL = "https://x.com/settings/add_muted_keyword";

async function getSyncState() {
  const data = await chrome.storage.local.get([STORAGE_KEYS.syncState]);
  return data[STORAGE_KEYS.syncState] || { running: false };
}

async function updateSyncState(patch) {
  const current = await getSyncState();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [STORAGE_KEYS.syncState]: next });
  return next;
}

async function getKeywordsAndSynced() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.keywords,
    STORAGE_KEYS.synced,
  ]);
  return {
    keywords: data[STORAGE_KEYS.keywords] || [],
    synced: data[STORAGE_KEYS.synced] || [],
  };
}

async function saveSynced(syncedArray) {
  await chrome.storage.local.set({ [STORAGE_KEYS.synced]: syncedArray });
}

async function startSync() {
  const { keywords, synced } = await getKeywordsAndSynced();
  if (keywords.length === 0) {
    await updateSyncState({
      running: false,
      lastError: "No keywords imported. Import CSV first.",
      stopped: false,
    });
    return { ok: false, error: "No keywords imported." };
  }

  const syncedSet = new Set(synced);
  const pending = keywords.filter((k) => !syncedSet.has(k));

  if (pending.length === 0) {
    await updateSyncState({
      running: false,
      lastError: "All keywords already synced.",
      stopped: false,
    });
    return { ok: true, message: "All keywords already synced." };
  }

  await updateSyncState({
    running: true,
    total: keywords.length,
    currentIndex: keywords.length - pending.length,
    lastKeyword: "",
    lastError: "",
    stopped: false,
  });

  await chrome.tabs.create({ url: ADD_MUTED_KEYWORD_URL, active: true });
  return { ok: true };
}

async function stopSync() {
  await updateSyncState({ running: false, stopped: true });
  return { ok: true };
}

async function markKeywordSynced(keyword) {
  const { synced } = await getKeywordsAndSynced();
  const syncedSet = new Set(synced);
  syncedSet.add(keyword);
  await saveSynced(Array.from(syncedSet));
}

async function getNextKeyword() {
  const { keywords, synced } = await getKeywordsAndSynced();
  const syncedSet = new Set(synced);
  const pending = keywords.filter((k) => !syncedSet.has(k));
  if (pending.length === 0) return null;
  return pending[0];
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handle = async () => {
    try {
      switch (message.type) {
        case "startSync":
          return await startSync();

        case "stopSync":
          return await stopSync();

        case "getSyncState":
          const state = await getSyncState();
          const { keywords, synced } = await getKeywordsAndSynced();
          const nextKeyword = await getNextKeyword();
          return {
            ok: true,
            state,
            total: keywords.length,
            syncedCount: synced.length,
            nextKeyword,
          };

        case "markSynced":
          await markKeywordSynced(message.keyword);
          const { keywords: kw, synced: sy } = await getKeywordsAndSynced();
          const remaining = kw.filter((k) => !new Set(sy).has(k)).length;
          await updateSyncState({
            currentIndex: sy.length,
            lastKeyword: message.keyword,
            lastError: "",
          });
          if (remaining === 0) {
            await updateSyncState({ running: false });
          }
          return { ok: true, remaining };

        case "syncError":
          await updateSyncState({
            running: false,
            lastError: message.error || "Unknown error",
          });
          return { ok: true };

        default:
          return { ok: false, error: "Unknown message type" };
      }
    } catch (error) {
      return { ok: false, error: error.message || "Unknown error" };
    }
  };

  handle().then(sendResponse);
  return true;
});

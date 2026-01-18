(async function () {
  const ADD_URL = "https://x.com/settings/add_muted_keyword";
  const LIST_URL = "https://x.com/settings/muted_keywords";

  let isProcessing = false;
  let lastUrl = window.location.href;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function sendMessage(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(response);
        }
      });
    });
  }

  async function waitFor(fn, timeoutMs = 10000, interval = 200) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const result = fn();
      if (result) return result;
      await sleep(interval);
    }
    return null;
  }

  function isOnAddPage() {
    return window.location.href.includes("add_muted_keyword");
  }

  function isOnListPage() {
    return (
      window.location.href.includes("muted_keywords") &&
      !window.location.href.includes("add_muted_keyword")
    );
  }

  function findInput() {
    const selectors = ['input[name="keyword"]', 'input[type="text"]'];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function findSaveButton() {
    return document.querySelector('[data-testid="settingsDetailSave"]');
  }

  function findAddButton() {
    const links = document.querySelectorAll('a[href*="add_muted_keyword"]');
    if (links.length > 0) return links[0];

    const buttons = document.querySelectorAll('div[role="button"], button, a');
    for (const btn of buttons) {
      const ariaLabel = btn.getAttribute("aria-label") || "";
      if (ariaLabel.toLowerCase().includes("add")) {
        return btn;
      }
    }
    return null;
  }

  function setInputValue(input, value) {
    input.focus();
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a" }));
    input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "a" }));
  }

  function checkForErrors() {
    const text = document.body.textContent || "";
    if (text.toLowerCase().includes("something went wrong")) {
      return "X showed an error. Please refresh and try again.";
    }
    if (window.location.href.includes("/login")) {
      return "You need to log in to X first.";
    }
    return null;
  }

  async function addKeywordOnPage(keyword) {
    const input = await waitFor(findInput, 10000);
    if (!input) {
      throw new Error("Could not find keyword input field.");
    }

    setInputValue(input, keyword);
    await sleep(800);

    const saveButton = await waitFor(() => {
      const btn = findSaveButton();
      if (!btn) return null;
      const isDisabled =
        btn.disabled ||
        btn.getAttribute("aria-disabled") === "true" ||
        btn.getAttribute("tabindex") === "-1";
      return isDisabled ? null : btn;
    }, 5000);

    if (!saveButton) {
      throw new Error("Save button not found or still disabled.");
    }

    saveButton.click();
    await sleep(500);
  }

  async function processSync() {
    if (isProcessing) {
      return;
    }
    isProcessing = true;

    try {
      await sleep(1500);

      const pageError = checkForErrors();
      if (pageError) {
        await sendMessage({ type: "syncError", error: pageError });
        isProcessing = false;
        return;
      }

      const response = await sendMessage({ type: "getSyncState" });
      if (!response || !response.ok) {
        isProcessing = false;
        return;
      }

      const { state, nextKeyword } = response;

      if (!state.running) {
        isProcessing = false;
        return;
      }

      if (!nextKeyword) {
        isProcessing = false;
        return;
      }

      if (isOnAddPage()) {
        try {
          await addKeywordOnPage(nextKeyword);

          await sendMessage({
            type: "markSynced",
            keyword: nextKeyword,
          });
        } catch (error) {
          await sendMessage({ type: "syncError", error: error.message });
        }
      } else if (isOnListPage()) {
        const addBtn = findAddButton();
        if (addBtn) {
          addBtn.click();
        } else {
          window.location.href = ADD_URL;
        }
      } else {
        window.location.href = ADD_URL;
      }
    } catch (err) {
      await sendMessage({ type: "syncError", error: err.message });
    }

    isProcessing = false;
  }

  function startUrlWatcher() {
    const checkUrl = async () => {
      const currentUrl = window.location.href;
      if (currentUrl !== lastUrl) {
        lastUrl = currentUrl;
        await sleep(1000);
        await processSync();
      }
    };

    setInterval(checkUrl, 500);

    window.addEventListener("popstate", async () => {
      await sleep(500);
      await processSync();
    });
  }

  startUrlWatcher();
  await processSync();
})();

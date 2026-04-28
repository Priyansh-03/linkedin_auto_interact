const intensityEl = document.getElementById("intensity");
const intensityVal = document.getElementById("intensityVal");
const likeProbEl = document.getElementById("likeProbability");
const likeVal = document.getElementById("likeVal");
const enableLikeEl = document.getElementById("enableLike");
const startBtn = document.getElementById("start");
const stopBtn = document.getElementById("stop");
const statusEl = document.getElementById("status");

/** Same order as manifest content_scripts — inject when SPA navigated without reload. */
const CONTENT_SCRIPT_FILES = [
  "lib/humanTiming.js",
  "lib/extensionLogger.js",
  "content/linkedin-feed.js",
];

function intensityNumber() {
  return Number(intensityEl.value) / 100;
}

function likeProbabilityNumber() {
  return Number(likeProbEl.value) / 100;
}

function syncLabels() {
  intensityVal.textContent = intensityNumber().toFixed(2);
  likeVal.textContent = `${likeProbEl.value}%`;
}

[intensityEl, likeProbEl].forEach((el) => el.addEventListener("input", syncLabels));
syncLabels();

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/**
 * LinkedIn often reaches /feed without a full page load, so manifest content_scripts never run.
 * Inject the bundle manually; safe to call repeatedly (feed script ignores duplicate init).
 */
async function ensureContentScripts(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const url = tab.url || "";
  if (!url.startsWith("https://www.linkedin.com")) {
    return { ok: false, reason: "not_linkedin" };
  }

  try {
    await chrome.tabs.sendMessage(tabId, { type: "LIA_CMD", action: "GET_STATE" });
    return { ok: true };
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: false },
        files: CONTENT_SCRIPT_FILES,
      });
      await new Promise((r) => setTimeout(r, 100));
      await chrome.tabs.sendMessage(tabId, { type: "LIA_CMD", action: "GET_STATE" });
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  }
}

async function send(cmd) {
  const tab = await activeTab();
  if (!tab?.id) {
    statusEl.textContent = "No active tab.";
    return null;
  }

  const injected = await ensureContentScripts(tab.id);
  if (!injected.ok) {
    if (injected.reason === "not_linkedin") {
      statusEl.textContent = "Switch to https://www.linkedin.com/feed first.";
    } else {
      statusEl.textContent = `Could not inject script: ${injected.reason}`;
    }
    return null;
  }

  try {
    return await chrome.tabs.sendMessage(tab.id, cmd);
  } catch (e) {
    statusEl.textContent =
      `Message failed: ${e?.message || e}. Reload the tab, then try Start again.`;
    return null;
  }
}

startBtn.addEventListener("click", async () => {
  const settings = {
    intensity: intensityNumber(),
    enableLike: enableLikeEl.checked,
    likeProbability: likeProbabilityNumber(),
  };
  const r = await send({
    type: "LIA_CMD",
    action: "START",
    settings,
  });
  if (r?.error) statusEl.textContent = r.error;
  else if (r?.running) statusEl.textContent = "Running.";
  else if (r) statusEl.textContent = "Could not start.";
  else statusEl.textContent = "Could not start — see message above.";
});

stopBtn.addEventListener("click", async () => {
  const r = await send({ type: "LIA_CMD", action: "STOP" });
  if (r && !r.running) statusEl.textContent = "Stopped.";
});

(async () => {
  const tab = await activeTab();
  if (!tab?.url?.includes("linkedin.com")) {
    statusEl.textContent = "Open LinkedIn (feed) in this tab.";
    return;
  }
  const injected = await ensureContentScripts(tab.id);
  if (!injected.ok) {
    statusEl.textContent = "On LinkedIn? Reload the page once, then open this popup again.";
    return;
  }
  const r = await send({ type: "LIA_CMD", action: "GET_STATE" });
  if (!r) return;
  if (r.running) statusEl.textContent = "Running.";
  else statusEl.textContent = "Ready — use Start on the feed.";
})();

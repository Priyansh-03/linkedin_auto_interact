const DEFAULT_LOG_URL = "http://127.0.0.1:3948";

async function getLogBaseUrl() {
  const { liaLogUrl } = await chrome.storage.local.get("liaLogUrl");
  return (typeof liaLogUrl === "string" && liaLogUrl.startsWith("http")) ? liaLogUrl : DEFAULT_LOG_URL;
}

async function forwardLog(payload) {
  const base = await getLogBaseUrl();
  const url = `${base.replace(/\/$/, "")}/log`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`log_http_${res.status}`);
}

chrome.runtime.onInstalled.addListener(() => {});

chrome.runtime.onMessage.addListener((msg, _sender, _sendResponse) => {
  if (msg?.type !== "LIA_LOG") return;
  forwardLog(msg.payload).catch((err) => {
    console.warn("[LIA] log forward failed", err?.message || err);
  });
  return false;
});

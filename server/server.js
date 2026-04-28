#!/usr/bin/env node
/**
 * Local log sink for the Feed Assist LinkedIn extension.
 * Prints plain-English lines for each action.
 */
const http = require("http");

const PORT = Number(process.env.PORT) || 3948;

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(data);
}

function timeStr(ts) {
  return new Date(ts || Date.now()).toISOString();
}

/** One readable line describing what happened (plus optional detail). */
function humanLine(payload) {
  const event = payload.event || "unknown";
  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const ts = timeStr(payload.ts);
  const pct = (x) => `${Math.round(Number(x) * 100)}%`;

  switch (event) {
    case "session_start": {
      const likes = data.enableLike ? `likes ON (${pct(data.likeProbability || 0)} chance)` : "likes OFF";
      return `[${ts}] START — session began | intensity ${Number(data.intensity).toFixed(2)} | ${likes}\n         URL: ${data.url || "(unknown)"}`;
    }
    case "session_stop":
      return `[${ts}] STOP — session ended${data.url ? `\n         URL: ${data.url}` : ""}`;
    case "post_read": {
      const sec = ((data.dwellMs || 0) / 1000).toFixed(1);
      const prev = (data.preview || "").slice(0, 120);
      return `[${ts}] READ — dwelled ~${sec}s on a post\n         preview: ${prev}${(data.preview || "").length > 120 ? "…" : ""}`;
    }
    case "like":
      return `[${ts}] LIKE — clicked Like on a post\n         preview: ${(data.preview || "").slice(0, 120)}`;
    case "like_skipped":
      return `[${ts}] SKIP LIKE — ${data.reason || "unknown"} | ${(data.preview || "").slice(0, 80)}`;
    case "scroll": {
      const via = data.target ? ` via ${data.target}` : "";
      const dir = data.direction ? ` ${data.direction}` : "";
      const mode = data.mode ? ` [${data.mode}]` : "";
      if (data.step != null && data.of != null) {
        return `[${ts}] SCROLL — ~${data.deltaPx}px${dir}${via} (step ${data.step}/${data.of})`;
      }
      return `[${ts}] SCROLL — ~${data.deltaPx}px${dir}${via}${mode}`;
    }
    case "scroll_burst":
      return `[${ts}] BURST — step ${data.step}/${data.of} ~${data.deltaPx}px ${data.direction || ""}${data.target ? ` via ${data.target}` : ""}`;
    case "see_more":
      return `[${ts}] SEE MORE — ${data.context || "click"}${data.preview ? `\n         ${String(data.preview).slice(0, 100)}` : ""}`;
    case "idle_pause":
      return `[${ts}] PAUSE — extra idle ~${data.ms}ms (human-like gap)`;
    case "session_error":
      return `[${ts}] ERROR — ${data.message || "unknown"}`;
    default:
      return `[${ts}] ${String(event).toUpperCase()} — ${JSON.stringify(data)}`;
  }
}

function printIncomingLog(payload) {
  console.log(humanLine(payload));
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/health") {
    json(res, 200, { ok: true, service: "feed-assist-linkedin-log" });
    return;
  }

  if (req.method === "POST" && req.url === "/log") {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 2_000_000) req.destroy();
    });
    req.on("end", () => {
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        console.log(`[${timeStr()}] BAD REQUEST — invalid JSON body`);
        json(res, 400, { ok: false, error: "invalid_json" });
        return;
      }
      printIncomingLog(body);
      json(res, 200, { ok: true });
    });
    return;
  }

  console.log(`[${timeStr()}] ${req.method} ${req.url} — 404 (only /log and /health exist)`);
  json(res, 404, { ok: false, error: "not_found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("");
  console.log("============================================================");
  console.log("  Feed Assist LinkedIn — log backend");
  console.log("============================================================");
  console.log(`  Listening:  http://127.0.0.1:${PORT}`);
  console.log("  Endpoints:  POST /log   (extension sends each action here)");
  console.log("              GET  /health");
  console.log("");
  console.log("  Start this first, then use the extension on linkedin.com/feed.");
  console.log("  Stop with Ctrl+C.");
  console.log("============================================================");
  console.log("");
});

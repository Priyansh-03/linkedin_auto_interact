(function () {
  if (globalThis.__liaFeedAssistRegistered) {
    return;
  }
  globalThis.__liaFeedAssistRegistered = true;

  const HT = globalThis.humanTiming;
  const log = globalThis.liaLog || function () {};
  if (!HT) return;

  const STATE = {
    running: false,
    settings: null,
    abort: false,
  };

  /** Each wait picks a fresh uniform random duration (integer ms) — no repeating rhythm. */
  function scaledWaitMs(rawMs) {
    const raw = Number(rawMs) || 0;
    const cap = Math.min(raw, HT.randomInt(16000, 29000));
    const lo = Math.max(80, Math.floor(cap * HT.randomFloat(0.32, 0.94)));
    const hi = Math.max(lo + 1, Math.floor(cap * HT.randomFloat(0.58, 1.62)));
    return HT.randomInt(lo, hi);
  }

  let hudEl = null;
  let hudTimer = null;

  function removeHud() {
    if (hudTimer) {
      clearInterval(hudTimer);
      hudTimer = null;
    }
    if (hudEl) {
      hudEl.remove();
      hudEl = null;
    }
  }

  function ensureHud() {
    if (hudEl) return hudEl;
    hudEl = document.createElement("div");
    hudEl.id = "lia-feed-assist-hud";
    Object.assign(hudEl.style, {
      position: "fixed",
      top: "12px",
      right: "12px",
      zIndex: "2147483646",
      font: "13px/1.35 system-ui, -apple-system, Segoe UI, sans-serif",
      color: "#fff",
      background: "rgba(10, 102, 194, 0.94)",
      padding: "10px 14px",
      borderRadius: "8px",
      boxShadow: "0 2px 12px rgba(0,0,0,0.28)",
      maxWidth: "280px",
      pointerEvents: "none",
    });
    document.body.appendChild(hudEl);
    return hudEl;
  }

  function setHudPhase(phaseLabel, adjustedMs, waitRef) {
    const hud = ensureHud();
    const top = document.createElement("div");
    top.style.fontWeight = "600";
    top.style.marginBottom = "4px";
    top.textContent = phaseLabel;
    const mid = document.createElement("div");
    mid.style.opacity = "0.95";
    mid.id = "lia-hud-countdown";
    mid.textContent = "Next action in —";
    const paceRow = document.createElement("div");
    paceRow.id = "lia-hud-pace";
    paceRow.style.fontSize = "11px";
    paceRow.style.opacity = "0.88";
    paceRow.style.marginTop = "6px";
    paceRow.style.lineHeight = "1.3";
    paceRow.textContent = paceHudLine(adjustedMs, waitRef);
    hud.replaceChildren(top, mid, paceRow);
  }

  function paceHudLine(adjustedMs, waitRef) {
    const ms = Number(adjustedMs) || 0;
    const waitBit = ms > 80 ? ` · this wait ${(ms / 1000).toFixed(1)}s` : "";
    return `Ref ${waitRef}${waitBit} · random ms (no fixed pattern)`;
  }

  function setHudCountdownText(secondsStr) {
    const mid = hudEl && hudEl.querySelector("#lia-hud-countdown");
    if (mid) mid.textContent = `Next action in ${secondsStr}s`;
  }

  async function sleepWithCountdown(ms, phaseLabel) {
    const adjusted = scaledWaitMs(ms);
    if (adjusted <= 0) return;
    const waitRef = HT.randomInt(10000, 99999);
    setHudPhase(phaseLabel, adjusted, waitRef);
    const start = Date.now();
    if (hudTimer) clearInterval(hudTimer);
    await new Promise((resolve) => {
      function tick() {
        if (!STATE.running || STATE.abort) {
          if (hudTimer) clearInterval(hudTimer);
          hudTimer = null;
          resolve();
          return;
        }
        const left = Math.max(0, adjusted - (Date.now() - start));
        setHudCountdownText((left / 1000).toFixed(1));
        if (left <= 0) {
          if (hudTimer) clearInterval(hudTimer);
          hudTimer = null;
          resolve();
        }
      }
      tick();
      hudTimer = setInterval(tick, HT.randomInt(90, 160));
    });
  }

  function postRoots() {
    const selectors = [
      ".feed-shared-update-v2",
      "div[data-urn*='activity']",
      "article[data-id]",
    ];
    const seen = new Set();
    const out = [];
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        if (!seen.has(el)) {
          seen.add(el);
          out.push(el);
        }
      });
    }
    return out;
  }

  function visiblePostRoots() {
    const vh = window.innerHeight;
    return postRoots().filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 80 && r.top < vh - 80 && r.height > 40;
    });
  }

  /** Prefer posts lower on the screen (closer to next feed chunk) — reduces repeating the same card. */
  function pickVisiblePostPreferLower(visible) {
    if (!visible.length) return null;
    if (visible.length === 1) return visible[0];
    const start = Math.min(visible.length - 1, Math.max(0, Math.floor(visible.length * 0.42)));
    return visible[HT.randomInt(start, visible.length - 1)];
  }

  function textSample(el) {
    const main = el.querySelector(".feed-shared-update-v2__description") ||
      el.querySelector(".update-components-text") ||
      el;
    return (main.innerText || "").slice(0, 4000);
  }

  function findScrollTarget() {
    const html = document.documentElement;
    const winH = window.innerHeight || 600;

    if (html && html.scrollHeight > winH + 30) {
      return { kind: "window", label: "window" };
    }
    if (document.body && document.body.scrollHeight > winH + 30) {
      return { kind: "window", label: "window" };
    }

    const selectors = [
      ".scaffold-finite-scroll__content",
      ".scaffold-layout__list-container",
      ".scaffold-layout__main",
      "[class*='scaffold-finite-scroll']",
      "main .feed-container",
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.scrollHeight > el.clientHeight + 40) {
        return { kind: "element", el, label: sel };
      }
    }

    const main = document.querySelector("main");
    if (main) {
      const walk = [main];
      for (let i = 0; i < walk.length && i < 80; i++) {
        const node = walk[i];
        const sh = node.scrollHeight;
        const ch = node.clientHeight;
        if (sh > ch + 40 && ch > 150) {
          const oy = getComputedStyle(node).overflowY;
          if (oy === "auto" || oy === "scroll" || oy === "overlay") {
            return { kind: "element", el: node, label: "main-overflow" };
          }
        }
        for (const c of node.children) walk.push(c);
      }
    }

    return { kind: "window", label: "fallback-window" };
  }

  function clampSignedDelta(target, signedDelta) {
    let d = signedDelta;
    if (target.kind === "window") {
      const y = window.scrollY || document.documentElement.scrollTop;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const maxDown = maxY - y;
      if (d > 0) d = Math.min(d, maxDown);
      if (d < 0) d = Math.max(d, -y);
      return Math.round(d);
    }
    const el = target.el;
    const st = el.scrollTop;
    const maxDown = el.scrollHeight - el.clientHeight - st;
    if (d > 0) d = Math.min(d, maxDown);
    if (d < 0) d = Math.max(d, -st);
    return Math.round(d);
  }

  /** Smooth scroll (falls back if scrollBy unsupported). */
  function applySmoothScroll(target, signedDelta) {
    const d = clampSignedDelta(target, signedDelta);
    if (Math.abs(d) < 10) {
      return { deltaPx: 0, direction: "none", applied: false, target: target.label };
    }
    if (target.kind === "window") {
      window.scrollBy({ top: d, behavior: "smooth" });
    } else if (target.el) {
      try {
        target.el.scrollBy({ top: d, behavior: "smooth" });
      } catch {
        target.el.scrollTop += d;
      }
    }
    const dir = d > 0 ? "down" : "up";
    return { deltaPx: Math.abs(d), direction: dir, applied: true, target: target.label };
  }

  /** Rough time for smooth animation to finish (Chrome smooth scroll is async). */
  function settleAfterScrollMs(absPx) {
    const px = Math.max(0, absPx || 0);
    const inner = Math.max(400, Math.round(420 + px * HT.randomFloat(0.65, 1.42)));
    const hi = Math.min(3400, HT.randomInt(360, Math.max(401, inner)));
    return HT.randomInt(240, Math.max(241, hi));
  }

  function pickDirection(_settings, opts) {
    if (opts && opts.forceDown) return 1;
    if (opts && opts.preferUp) return HT.randomInt(1, 100) <= 35 ? -1 : 1;
    return HT.randomScrollDirectionBiasDown();
  }

  async function scrollOnceRandom(settings, opts) {
    opts = opts || {};
    const target = findScrollTarget();
    const vh = window.innerHeight || 600;
    const mag = HT.randomScrollMagnitudePx(vh, settings.intensity);
    const dir = pickDirection(settings, opts);
    let signed = dir * mag;
    let scr = applySmoothScroll(target, signed);
    if (!scr.applied && signed !== 0) {
      scr = applySmoothScroll(target, Math.max(mag, Math.floor(vh * 0.45)));
    }
    if (scr.applied && scr.direction === "down" && HT.randomInt(1, 100) <= 42) {
      const extra = HT.randomInt(Math.round(vh * 0.18), Math.round(vh * 0.42));
      applySmoothScroll(target, extra);
      scr = { deltaPx: scr.deltaPx + extra, direction: "down", applied: true, target: scr.target };
    }
    log("scroll", {
      deltaPx: scr.deltaPx,
      direction: scr.direction,
      target: scr.target,
      mode: "smooth_single",
    });
    await sleepWithCountdown(settleAfterScrollMs(scr.deltaPx || mag), `Smooth scroll (${scr.direction})`);
    return scr;
  }

  async function scrollBurst(settings) {
    const target = findScrollTarget();
    const vh = window.innerHeight || 600;
    const n = HT.scrollBurstCount(settings.intensity);
    for (let i = 0; i < n && STATE.running && !STATE.abort; i++) {
      const lo = Math.round(vh * HT.randomFloat(0.14, 0.28));
      const hi = Math.round(vh * HT.randomFloat(0.32, 0.52) * (0.82 + settings.intensity * 0.18));
      const small = HT.randomInt(Math.min(lo, hi), Math.max(lo, hi));
      const dir = HT.randomInt(1, 100) <= 92 ? 1 : -1;
      const scr = applySmoothScroll(target, dir * small);
      log("scroll_burst", {
        step: i + 1,
        of: n,
        deltaPx: scr.deltaPx,
        direction: scr.direction,
        target: scr.target,
      });
      const baseSettle = settleAfterScrollMs(scr.deltaPx || small);
      const cap = Math.min(1100, Math.round(baseSettle * HT.randomFloat(0.22, 0.88)));
      const gap = HT.randomInt(90, Math.max(91, cap));
      await sleepWithCountdown(gap, `Scroll burst ${i + 1}/${n}`);
    }
  }

  function findSeeMoreIn(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll) return [];
    const sel = [
      "button.feed-shared-inline-show-more-text__see-more",
      "button[class*='inline-show-more']",
      "button.feed-shared-see-more",
    ];
    const out = [];
    sel.forEach((s) => {
      rootEl.querySelectorAll(s).forEach((node) => {
        const btn = node.tagName === "BUTTON" ? node : node.closest("button");
        const el = btn || node;
        if (!el || el.disabled) return;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return;
        if (r.bottom < 72 || r.top > window.innerHeight - 32) return;
        out.push(el);
      });
    });
    return [...new Set(out)];
  }

  function visibleSeeMoreFeedWide() {
    const posts = document.querySelectorAll(".feed-shared-update-v2");
    const out = [];
    posts.forEach((post) => {
      findSeeMoreIn(post).forEach((b) => out.push(b));
    });
    return out;
  }

  async function maybeExpandInPost(postEl, settings) {
    const btns = findSeeMoreIn(postEl);
    if (!btns.length) return;
    const cutoff = Math.min(94, Math.round(18 + settings.intensity * 52));
    if (HT.randomInt(1, 100) > cutoff) return;
    const btn = btns[HT.randomInt(0, btns.length - 1)];
    await sleepWithCountdown(HT.actionHesitation(), "Tap — See more (post)");
    btn.click();
    log("see_more", { context: "during_read", preview: previewText(textSample(postEl), 80) });
    await sleepWithCountdown(HT.skewedPause(450, 0.65), "After expand");
  }

  async function actionClickSeeMore(settings) {
    const btns = visibleSeeMoreFeedWide();
    if (!btns.length) {
      await scrollOnceRandom(settings, {});
      return;
    }
    const btn = btns[HT.randomInt(0, btns.length - 1)];
    await sleepWithCountdown(HT.randomInt(220, 980), "Random — See more");
    btn.click();
    log("see_more", { context: "feed_random" });
    await sleepWithCountdown(HT.postActionCooldown(settings.intensity), "After See more");
  }

  function findLikeButton(postEl) {
    const candidates = postEl.querySelectorAll(
      'button[aria-label*="Like"], button.react-button__trigger, button[data-control-name*="like"]'
    );
    for (const btn of candidates) {
      const label = (btn.getAttribute("aria-label") || "").toLowerCase();
      if (label.includes("unlike")) continue;
      if (label.includes("like") || btn.classList.contains("react-button__trigger")) return btn;
    }
    return postEl.querySelector("button.react-button__trigger");
  }

  function isLiked(postEl) {
    const btn = findLikeButton(postEl);
    if (!btn) return false;
    const pressed = btn.getAttribute("aria-pressed") === "true";
    const label = (btn.getAttribute("aria-label") || "").toLowerCase();
    return pressed || label.includes("unlike");
  }

  async function maybeLike(postEl, settings) {
    if (!settings.enableLike) return { liked: false, reason: "likes_disabled" };
    const likeCut = Math.min(10000, Math.round(settings.likeProbability * settings.intensity * 10000));
    if (HT.randomInt(1, 10000) > likeCut) {
      return { liked: false, reason: "random_skip" };
    }
    if (isLiked(postEl)) return { liked: false, reason: "already_liked" };
    const btn = findLikeButton(postEl);
    if (!btn || btn.disabled) return { liked: false, reason: "no_button" };
    await sleepWithCountdown(HT.actionHesitation(), "About to Like");
    btn.click();
    await sleepWithCountdown(HT.postActionCooldown(settings.intensity), "After Like — cooldown");
    return { liked: true };
  }

  function previewText(text, max) {
    const t = (text || "").replace(/\s+/g, " ").trim().slice(0, max);
    return t || "(no text)";
  }

  async function dwellOnPost(postEl, settings) {
    await maybeExpandInPost(postEl, settings);
    const text = textSample(postEl);
    const low = 220 + settings.intensity * 380;
    const high = 420 + settings.intensity * 520;
    const ms = HT.readingPause(text, low, high);
    await sleepWithCountdown(ms, "Reading post");
    return { dwellMs: ms, preview: previewText(text, 160) };
  }

  async function actionReadPostAndInteract(settings) {
    const visible = visiblePostRoots();
    if (!visible.length) {
      await sleepWithCountdown(HT.randomInt(260, 1100), "No post — scroll soon");
      await scrollOnceRandom(settings, {});
      return;
    }
    const pick = pickVisiblePostPreferLower(visible);
    const dwell = await dwellOnPost(pick, settings);
    log("post_read", { dwellMs: dwell.dwellMs, preview: dwell.preview });
    const likeResult = await maybeLike(pick, settings);
    if (likeResult.liked) log("like", { preview: dwell.preview });
    else if (likeResult.reason && likeResult.reason !== "random_skip") {
      log("like_skipped", { reason: likeResult.reason, preview: dwell.preview });
    }
  }

  async function actionIdleOnly(_settings) {
    void _settings;
    const ms = HT.randomInt(620, 6800);
    log("idle_pause", { ms });
    await sleepWithCountdown(ms, "Idle pause");
  }

  async function runLoop() {
    STATE.abort = false;
    const s = STATE.settings;
    while (STATE.running && !STATE.abort) {
      switch (HT.randomInt(0, 5)) {
        case 0:
          await actionReadPostAndInteract(s);
          break;
        case 1:
          await scrollOnceRandom(s, {});
          break;
        case 2:
          await scrollBurst(s);
          break;
        case 3:
          await actionClickSeeMore(s);
          break;
        case 4:
          await actionIdleOnly(s);
          break;
        default:
          await scrollOnceRandom(s, { forceDown: true });
          break;
      }
    }
    removeHud();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== "LIA_CMD") return;

    (async () => {
      if (msg.action === "GET_STATE") {
        sendResponse({ running: STATE.running, settings: STATE.settings });
        return;
      }
      if (msg.action === "START") {
        const path = window.location.pathname || "";
        if (!path.includes("/feed")) {
          sendResponse({ ok: false, error: "Open linkedin.com/feed first." });
          return;
        }
        const defaults = {
          intensity: 0.55,
          enableLike: true,
          likeProbability: 0.22,
        };
        STATE.settings = { ...defaults, ...(msg.settings || {}) };
        STATE.settings.intensity = Math.min(1, Math.max(0.05, STATE.settings.intensity));
        STATE.settings.likeProbability = Math.min(1, Math.max(0, STATE.settings.likeProbability));
        if (STATE.running) {
          sendResponse({ ok: true, running: true });
          return;
        }
        STATE.running = true;
        log("session_start", {
          intensity: STATE.settings.intensity,
          enableLike: STATE.settings.enableLike,
          likeProbability: STATE.settings.likeProbability,
          url: window.location.href,
        });
        ensureHud();
        setHudPhase("Starting…", 0, HT.randomInt(10000, 99999));
        runLoop().catch((e) => {
          log("session_error", { message: String(e && e.message ? e.message : e) });
          removeHud();
        });
        sendResponse({ ok: true, running: true });
        return;
      }
      if (msg.action === "STOP") {
        STATE.running = false;
        STATE.abort = true;
        removeHud();
        log("session_stop", { url: window.location.href });
        sendResponse({ ok: true, running: false });
        return;
      }
      sendResponse({ ok: false });
    })();

    return true;
  });
})();

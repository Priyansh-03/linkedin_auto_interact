(function () {
  globalThis.liaLog = function liaLog(event, data) {
    try {
      chrome.runtime.sendMessage({
        type: "LIA_LOG",
        payload: {
          event,
          data: data == null ? {} : data,
          ts: Date.now(),
        },
      });
    } catch (_) {}
  };
})();

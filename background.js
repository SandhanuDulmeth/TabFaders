const audioPage = chrome.runtime.getURL("audio.html");
const hasAudioPage = async () => (await chrome.runtime.getContexts({
  contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [audioPage]
})).length > 0;

async function audio(op, details = {}) {
  const reply = await chrome.runtime.sendMessage({ to: "audio", op, ...details });
  if (!reply?.ok) throw new Error(reply?.error || "Audio controls are unavailable.");
  return reply.value;
}

async function closeIfIdle() {
  if (await hasAudioPage() && (await audio("list")).length === 0) {
    await chrome.offscreen.closeDocument();
  }
}

async function handle({ op, tabId, level }) {
  if (op === "list") return await hasAudioPage() ? audio("list") : [];
  if (op === "cleanup") return closeIfIdle();
  if (!Number.isInteger(tabId)) throw new Error("Choose a tab first.");
  if (op === "add") {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active) throw new Error("Open Tab Faders on the tab you want to add.");
    if (!await hasAudioPage()) {
      await chrome.offscreen.createDocument({
        url: "audio.html", reasons: ["USER_MEDIA"],
        justification: "Play each selected tab through its own local volume control."
      });
    }
    try {
      const rows = await audio("list");
      if (rows.some(row => row.tabId === tabId)) return;
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
      await audio("start", { tabId, streamId });
    } catch (error) {
      await closeIfIdle();
      throw error;
    }
    return;
  }
  if (op === "remove") {
    if (await hasAudioPage()) {
      await audio("stop", { tabId });
      await closeIfIdle();
    }
    return;
  }
  if (op === "level" || op === "mute") return audio(op, { tabId, level });
  throw new Error("Unknown mixer control.");
}

// Keep adding, changing, and releasing a tab in the order Chrome delivered them.
let queue = Promise.resolve();
function enqueue(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg?.to !== "worker" || sender.id !== chrome.runtime.id) return;
  enqueue(() => handle(msg)).then(value => respond({ ok: true, value }),
    error => respond({ ok: false, error: error.message }));
  return true;
});
chrome.tabs.onRemoved.addListener(tabId => {
  enqueue(() => handle({ op: "remove", tabId }));
});

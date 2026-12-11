const channels = new Map();
let context;

function state({ tabId, level, muted }) { return { tabId, level, muted }; }

function release(tabId) {
  const row = channels.get(tabId);
  if (!row) return;
  channels.delete(tabId);
  row.source.disconnect();
  row.gain.disconnect();
  row.stream.getTracks().forEach(track => track.stop());
}

async function start(tabId, streamId) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false
  });
  try {
    context ??= new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const gain = context.createGain();
    source.connect(gain).connect(context.destination);
    await context.resume();
    channels.set(tabId, { tabId, level: 100, muted: false, source, gain, stream });
    const ended = () => {
      if (channels.get(tabId)?.stream !== stream) return;
      release(tabId);
      chrome.runtime.sendMessage({ to: "worker", op: "cleanup" }).catch(() => {});
      chrome.runtime.sendMessage({ to: "popup", op: "refresh" }).catch(() => {});
    };
    stream.getAudioTracks()[0].addEventListener("ended", ended);
    if (!stream.active) {
      ended();
      throw new Error("Audio stopped before this tab could be added.");
    }
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}

async function handle({ op, tabId, streamId, level }) {
  if (op === "list") return [...channels.values()].map(state);
  if (op === "start") return start(tabId, streamId);
  if (op === "stop") return release(tabId);
  const row = channels.get(tabId);
  if (!row) throw new Error("Open the extension on this tab to add it again.");
  if (op === "mute") row.muted = !row.muted;
  else if (op === "level" && Number.isInteger(level) && level >= 0 && level <= 600) {
    row.level = level;
    row.muted = false;
  } else throw new Error("Enter a whole number from 0 to 600.");
  row.gain.gain.setTargetAtTime(row.muted ? 0 : row.level / 100, context.currentTime, 0.008);
  return state(row);
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg?.to !== "audio" || sender.id !== chrome.runtime.id) return;
  handle(msg).then(value => respond({ ok: true, value }),
    error => respond({ ok: false, error: error.message }));
  return true;
});

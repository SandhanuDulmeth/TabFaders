const $ = selector => document.querySelector(selector);
let currentTab;
let managed = new Set();
let latestRefresh = 0;

function showError(message = "") {
  $("#error").textContent = message;
  $("#error").hidden = !message;
}

async function command(op, details = {}) {
  const reply = await chrome.runtime.sendMessage({ to: "worker", op, ...details });
  if (!reply?.ok) throw new Error(reply?.error || "Reopen Tab Faders and try again.");
  return reply.value;
}

async function switchTo(tabId) {
  try {
    const tab = await chrome.tabs.update(tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    window.close();
  } catch (error) { showError(error.message); }
}

function channel(row, tab) {
  const card = $("#channel").content.firstElementChild.cloneNode(true);
  const find = selector => card.querySelector(selector);
  const name = tab.title || "Untitled tab";
  find(".scope").textContent = tab.id === currentTab.id ? "CURRENT TAB" : "MIXER TAB";
  find(".tab-title").textContent = name;
  find(".tab-title").onclick = () => switchTo(tab.id);
  const range = find(".fader");
  const number = find(".number");
  const mute = find(".mute");
  range.setAttribute("aria-label", name + " volume");
  number.setAttribute("aria-label", name + " exact volume percentage");
  let change = 0;
  function display(level, muted) {
    range.value = number.value = level;
    range.setAttribute("aria-valuetext", level + " percent" + (muted ? ", muted" : ""));
    mute.textContent = muted ? "Unmute" : "Mute";
    mute.setAttribute("aria-pressed", String(muted));
  }
  async function edit(op, level) {
    const revision = ++change;
    if (op === "level") display(level, false);
    try {
      const updated = await command(op, { tabId: tab.id, level });
      if (revision === change) display(updated.level, updated.muted);
    } catch (error) {
      showError(error.message);
      await refresh();
    }
  }
  display(row.level, row.muted);
  range.oninput = () => edit("level", range.valueAsNumber);
  number.onchange = () => {
    if (number.value === "" || !number.validity.valid) {
      number.value = range.value;
      showError("Enter a whole number from 0 to 600.");
      return;
    }
    showError();
    edit("level", number.valueAsNumber);
  };
  number.onkeydown = event => { if (event.key === "Enter") number.blur(); };
  mute.onclick = () => edit("mute");
  find(".reset").onclick = () => edit("level", 100);
  find(".remove").onclick = async () => {
    try { await command("remove", { tabId: tab.id }); await refresh(); }
    catch (error) { showError(error.message); }
  };
  return card;
}

async function refreshLinks() {
  const tabs = (await chrome.tabs.query({ audible: true })).filter(tab => !managed.has(tab.id));
  $("#others").hidden = !tabs.length;
  $("#links").replaceChildren(...tabs.map(tab => {
    const button = document.createElement("button");
    const title = document.createElement("span");
    title.textContent = tab.title || "Untitled tab";
    button.append(title, "↗");
    button.title = "Switch to " + title.textContent;
    button.onclick = () => switchTo(tab.id);
    return button;
  }));
}

async function refresh() {
  const revision = ++latestRefresh;
  try {
    const [tabs, rows] = await Promise.all([chrome.tabs.query({}), command("list")]);
    if (revision !== latestRefresh) return;
    const byId = new Map(tabs.map(tab => [tab.id, tab]));
    const visible = rows.filter(row => byId.has(row.tabId));
    visible.sort((a, b) => Number(b.tabId === currentTab.id) - Number(a.tabId === currentTab.id));
    managed = new Set(visible.map(row => row.tabId));
    $("#count").textContent = visible.length + (visible.length === 1 ? " tab in mix" : " tabs in mix");
    $("#channels").replaceChildren(...visible.map(row => channel(row, byId.get(row.tabId))));
    const current = byId.get(currentTab.id);
    const eligible = current && /^(https?|file):/i.test(current.url || "") &&
      !/^https:\/\/(chromewebstore\.google\.com\/|chrome\.google\.com\/webstore)/i.test(current.url);
    $("#invite").hidden = !eligible || managed.has(currentTab.id);
    $("#empty").hidden = Boolean(eligible || visible.length);
    $("#current").textContent = current?.title || "This tab";
    await refreshLinks();
  } catch (error) { showError(error.message); }
}

$("#add").onclick = async () => {
  const button = $("#add");
  button.disabled = true;
  button.textContent = "Adding…";
  showError();
  try {
    await command("add", { tabId: currentTab.id });
    await refresh();
  } catch (error) {
    showError("Couldn't add this tab. " + error.message);
  } finally { button.disabled = false; button.textContent = "Add to mixer"; }
};

async function init() {
  [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!currentTab) throw new Error("Open Tab Faders from a browser tab.");
  await refresh();
  chrome.runtime.onMessage.addListener(message => {
    if (message.to === "popup") refresh();
  });
  chrome.tabs.onUpdated.addListener((_, change) => {
    if ("audible" in change || "title" in change) refreshLinks().catch(error => showError(error.message));
  });
  chrome.tabs.onRemoved.addListener(() => refresh());
}
init().catch(error => showError(error.message));

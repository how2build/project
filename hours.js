"use strict";
const MANILA_OFFSET = 8 * 3600000;
const clockState = { offset: 0, config: null, loadedAt: 0 };
const watchers = new Set();
const closedPhases = ["before_open", "stopped", "after_close", "closed_day"];
let lastPhase = null;
let updatedDb = false;

const pad = number => String(number).padStart(2, "0");
const minutesOf = text => { const [hour, minute] = text.split(":").map(Number); return hour * 60 + minute; };
const syncedNow = () => Date.now() + clockState.offset;
const orderingClosed = state => closedPhases.includes(state.phase);

async function loadClock(force = false) {
  if (!force && clockState.config && Date.now() - clockState.loadedAt < 120000) return clockState.config;
  const sent = Date.now();
  const data = await run(db.rpc("shop_clock"));
  const received = Date.now();
  updatedDb = true;
  clockState.config = data;
  clockState.loadedAt = received;
  if (data) clockState.offset = data.now_ms + (received - sent) / 2 - received;
  return data;
}

const loadClockSafe = (force = false) => loadClock(force).catch(() => null);

function manilaMoment(now) {
  const local = new Date(now + MANILA_OFFSET);
  return {
    day: String(local.getUTCDay()),
    weekday: local.getUTCDay(),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60,
    midnight: Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - MANILA_OFFSET
  };
}

function nextOpening(config, now) {
  const { midnight, weekday } = manilaMoment(now);
  for (let ahead = 0; ahead < 8; ahead++) {
    const at = midnight + ahead * 86400000 + minutesOf(config.opens) * 60000;
    if (config.days.includes(String((weekday + ahead) % 7)) && at > now) return at;
  }
  return null;
}

function shopState(now = syncedNow()) {
  const config = clockState.config;
  if (!config || !config.enabled) return { phase: "unscheduled" };
  const { day, minutes, midnight } = manilaMoment(now);
  const opens = minutesOf(config.opens), closes = minutesOf(config.closes);
  const cutoff = closes - config.stop_minutes;
  const at = minute => midnight + minute * 60000;
  if (!config.days.includes(day)) return { phase: "closed_day", opensAt: nextOpening(config, now) };
  if (minutes < opens) return { phase: "before_open", opensAt: at(opens) };
  if (minutes >= closes) return { phase: "after_close", opensAt: nextOpening(config, now) };
  if (minutes >= cutoff) return { phase: "stopped", closeAt: at(closes) };
  const times = { cutoffAt: at(cutoff), closeAt: at(closes) };
  return { phase: minutes >= closes - config.warn_minutes ? "closing_soon" : "open", ...times };
}

const sameZone = () => new Date().getTimezoneOffset() === -480;
const localTime = instant => new Date(instant).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const manilaTime = instant => new Date(instant).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
const timeLabel = instant => sameZone() ? localTime(instant) : `${localTime(instant)} your time (${manilaTime(instant)} in Manila)`;

function dayTimeLabel(instant) {
  const date = new Date(instant);
  const tomorrow = new Date(syncedNow() + 86400000);
  const prefix = date.toDateString() === new Date(syncedNow()).toDateString() ? "today" : date.toDateString() === tomorrow.toDateString() ? "tomorrow"
    : date.toLocaleDateString([], { weekday: "long" });
  return `${prefix} at ${timeLabel(instant)}`;
}

function countdown(milliseconds) {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(total / 86400), hours = Math.floor(total % 86400 / 3600), minutes = Math.floor(total % 3600 / 60), seconds = total % 60;
  if (days) return `${days}d ${hours}h`;
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function describeShop(state, hoursText) {
  switch (state.phase) {
    case "open":
      return { tone: "ok", title: "Open for orders", detail: `Orders are accepted until ${timeLabel(state.cutoffAt)}. The shop closes at ${timeLabel(state.closeAt)}.`, label: "Orders stop in", until: state.cutoffAt };
    case "closing_soon":
      return { tone: "warn", title: "Almost closing", detail: `Order now. Orders stop at ${timeLabel(state.cutoffAt)} and the shop closes at ${timeLabel(state.closeAt)}.`, label: "Orders stop in", until: state.cutoffAt };
    case "stopped":
      return { tone: "stop", title: "Ordering has stopped", detail: `New orders cannot be made now. If you already paid, pick up before the shop closes at ${timeLabel(state.closeAt)}.`, label: "Shop closes in", until: state.closeAt };
    case "before_open":
      return { tone: "stop", title: "Not open yet", detail: `The shop opens at ${timeLabel(state.opensAt)}. Orders cannot be made until then.`, label: "Opens in", until: state.opensAt };
    case "after_close":
    case "closed_day":
      return { tone: "stop", title: "Closed", detail: state.opensAt ? `The shop opens ${dayTimeLabel(state.opensAt)}. Orders cannot be made while it is closed.` : "The shop is closed.", label: state.opensAt ? "Opens in" : "", until: state.opensAt || 0 };
    default:
      return { tone: "info", title: "Shop hours", detail: hoursText || "Ask the stall for the opening hours.", label: "", until: 0 };
  }
}

function live(node, render) {
  render();
  watchers.add({ node, render, born: Date.now() });
  return node;
}

function syncNote() {
  if (!clockState.config) return "";
  const drift = clockState.offset;
  if (Math.abs(drift) < 30000) return "Synced with the shop's clock.";
  return `Your device clock is about ${Math.round(Math.abs(drift) / 60000)} min ${drift > 0 ? "behind" : "ahead"}. This page follows the shop's clock.`;
}

function statusPanel(hoursText) {
  const title = el("h2", { role: "status" });
  const detail = el("p");
  const label = el("span", { className: "soft" });
  const timer = el("strong", { className: "queue" });
  const synced = el("p", { className: "soft small" });
  const node = el("section", { className: "shopStatus" }, el("span", { className: "dot", ariaHidden: "true" }), title, detail, label, timer, synced);
  return live(node, () => {
    const info = describeShop(shopState(), hoursText);
    node.dataset.tone = info.tone;
    title.textContent = info.title;
    detail.textContent = info.detail;
    label.textContent = info.label;
    timer.textContent = info.until ? countdown(info.until - syncedNow()) : "";
    label.hidden = timer.hidden = !info.until;
    synced.textContent = syncNote();
  });
}

function orderingNotice() {
  const node = el("p", { className: "notice" });
  return live(node, () => {
    const state = shopState();
    node.hidden = !(orderingClosed(state) || state.phase === "closing_soon");
    if (node.hidden) return;
    const info = describeShop(state);
    node.dataset.tone = info.tone;
    node.textContent = `${info.title}. ${info.detail}`;
  });
}

function heroLine(shop) {
  const node = el("p");
  return live(node, () => {
    const state = shopState();
    const info = describeShop(state);
    node.textContent = shop.paused ? "Ordering is paused for now."
      : orderingClosed(state) ? `${info.title}. ${info.detail}`
      : state.phase === "closing_soon" ? `Almost closing. Orders stop in ${countdown(state.cutoffAt - syncedNow())}.`
      : `Orders are usually ready in about ${shop.prep_minutes} minutes after payment is verified.`;
  });
}

function renderStrip() {
  const strip = $("shopStrip");
  const state = shopState();
  const show = (!me || me.role === "buyer") && view !== "Alerts" && (orderingClosed(state) || state.phase === "closing_soon");
  strip.hidden = !show;
  if (!show) return;
  const info = describeShop(state);
  strip.dataset.tone = info.tone;
  strip.textContent = info.until ? `${info.title}. ${info.label} ${countdown(info.until - syncedNow())}` : info.title;
}

function syncOrderControls(state) {
  const closed = orderingClosed(state);
  document.querySelectorAll("[data-orders]").forEach(control => { control.disabled = closed || control.dataset.paused === "1"; });
}

function announcePhase(phase) {
  const before = lastPhase;
  lastPhase = clockState.config ? phase : null;
  if (!before || before === phase || !me || me.role !== "buyer") return;
  const info = describeShop(shopState());
  if (["closing_soon", "stopped"].includes(phase)) {
    const text = `${info.title}. ${info.detail}`;
    say(text);
    navigator.vibrate?.([200, 100, 200]);
    popUp(text);
  } else if (phase === "open" && closedPhases.includes(before)) {
    say("The shop is open. You can place orders now.");
  }
}

function startShopClock() {
  setInterval(() => {
    const state = shopState();
    announcePhase(state.phase);
    for (const watcher of watchers) {
      if (watcher.node.isConnected || Date.now() - watcher.born < 20000) watcher.render();
      else watchers.delete(watcher);
    }
    renderStrip();
    syncOrderControls(state);
  }, 1000);
  setInterval(() => loadClockSafe(true), 120000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadClockSafe(true); });
}

async function hoursForm() {
  const row = await run(db.from("shop_hours").select("*").eq("id", 1).single());
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const form = el("form", { className: "panel" },
    el("h2", { textContent: "Opening hours" }),
    el("p", { className: "soft", textContent: "Times are Philippine time. When this is on, the database refuses new orders outside these hours, even if someone's phone clock is wrong." }),
    el("label", { className: "check" }, el("input", { type: "checkbox", name: "enabled", checked: row.enabled }), "Block orders outside opening hours"),
    field("Opens", { name: "opens", type: "time", required: true, value: row.opens }),
    field("Closes", { name: "closes", type: "time", required: true, value: row.closes }),
    field("Stop taking orders this many minutes before closing", { name: "stop_minutes", type: "number", min: "0", max: "120", required: true, value: row.stop_minutes }),
    field("Show the almost closing warning this many minutes before closing", { name: "warn_minutes", type: "number", min: "0", max: "240", required: true, value: row.warn_minutes }),
    el("fieldset", {}, el("legend", { textContent: "Open on" }), dayNames.map((name, index) =>
      el("label", { className: "check" }, el("input", { type: "checkbox", name: "day", value: index, checked: row.open_days.includes(String(index)) }), name))),
    el("button", { className: "primary", textContent: "Save hours" }));
  form.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(form);
    const change = {
      enabled: form.elements.enabled.checked,
      opens: data.get("opens"),
      closes: data.get("closes"),
      stop_minutes: Number(data.get("stop_minutes")),
      warn_minutes: Number(data.get("warn_minutes")),
      open_days: data.getAll("day").join("")
    };
    if (change.closes <= change.opens) return say("Closing time must be after opening time.");
    act(async () => {
      await run(db.from("shop_hours").update(change).eq("id", 1));
      await loadClock(true);
      await show();
    }, "Opening hours saved.");
  };
  return form;
}

"use strict";
const orderWatch = { seen: new Map(), ready: false, owner: null };
const watchesOrders = () => me && ["admin", "seller", "helper", "staff"].includes(me.role);

function orderAlertLayer() {
  let layer = document.getElementById("orderAlerts");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "orderAlerts";
    layer.className = "orderAlerts";
    layer.setAttribute("role", "region");
    layer.setAttribute("aria-live", "assertive");
    layer.setAttribute("aria-label", "New order alerts");
    document.body.append(layer);
  }
  return layer;
}

function beep() {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const tone = (at, pitch) => {
      const osc = context.createOscillator(), gain = context.createGain();
      osc.frequency.value = pitch;
      gain.gain.setValueAtTime(0.08, context.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + at + 0.25);
      osc.connect(gain).connect(context.destination);
      osc.start(context.currentTime + at);
      osc.stop(context.currentTime + at + 0.26);
    };
    tone(0, 880);
    tone(0.18, 1175);
    setTimeout(() => context.close(), 800);
  } catch {}
}

function showOrderAlert(row, kind) {
  const layer = orderAlertLayer();
  const stall = row.stall || {};
  const ref = row.reference || "";
  const legit = /^[0-9]{13}$/.test(ref);
  const items = (row.order_items || []).map(i => `${i.qty}× ${i.name}`).join(", ");
  const title = kind === "pay" ? `Payment sent for order #${row.queue_no}` : `New order #${row.queue_no}`;
  const refLine = !ref
    ? el("p", { className: "soft", textContent: "Waiting for the buyer to send a new GCash reference number." })
    : el("p", { className: "ref" + (legit ? "" : " bad"), textContent: legit ? `GCash ref: ${ref}` : `Check this reference: ${ref} (a real one has 13 digits)` });
  const box = el("div", { className: "orderAlert " + kind },
    el("h3", { textContent: "🔔 " + title }),
    el("p", { textContent: [row.buyer_name, stall.name].filter(Boolean).join(" · ") }),
    items && el("p", { textContent: items }),
    el("p", {}, el("strong", { textContent: peso(row.total) })),
    refLine,
    ref && legit && el("p", { className: "soft", textContent: "Find the same amount and reference in the GCash history before you press Verify." }),
    el("div", { className: "actions" },
      button("Open orders", () => { box.remove(); goTo("Orders"); }, true),
      button("Dismiss", () => box.remove())));
  layer.prepend(box);
  while (layer.children.length > 4) layer.lastChild.remove();
  navigator.vibrate?.([200, 100, 200]);
  beep();
  popUp(`${title} · ${peso(row.total)}`);
}

async function checkNewOrders() {
  if (!watchesOrders()) {
    document.getElementById("orderAlerts")?.replaceChildren();
    orderWatch.owner = null;
    return;
  }
  if (orderWatch.owner !== me.id) {
    orderWatch.owner = me.id;
    orderWatch.seen = new Map();
    orderWatch.ready = false;
    orderAlertLayer().replaceChildren();
  }
  let rows;
  try {
    rows = await run(db.from("orders").select("*, order_items(*), stall:stalls(name, qr_url, gcash_number)").order("id", { ascending: false }).limit(40));
  } catch {
    return;
  }
  for (const row of rows.slice().reverse()) {
    const before = orderWatch.seen.get(row.id);
    if (orderWatch.ready && !before && row.status !== "cancelled") showOrderAlert(row, "new");
    else if (orderWatch.ready && before && before.payment !== row.payment && row.payment === "submitted") showOrderAlert(row, "pay");
    orderWatch.seen.set(row.id, { payment: row.payment });
  }
  orderWatch.ready = true;
}

setInterval(() => { if (!document.hidden || watchesOrders()) checkNewOrders(); }, 12000);

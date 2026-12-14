"use strict";
const topicIcons = { order: "🧾", product: "📦", stall: "🏪", account: "👤", report: "🚩", security: "🔒", system: "⚙️" };
const topicNames = { order: "Orders", product: "Products", stall: "Stall", account: "Accounts", report: "Reports", security: "Security", system: "Shop settings" };
let logFolder = "";
let logTopic = "";

async function logFolders() {
  const folders = [{ id: "me", icon: "🙋", name: "My activity", note: "What you did, and what was done to your account", query: q => q.eq("user_id", me.id) }];
  if (me.role !== "buyer") {
    const all = await stalls();
    const visible = me.role === "seller" ? managed(all) : me.role === "helper" ? all.filter(s => s.id === me.helps_stall) : all;
    folders.push(...visible.map(s => ({ id: "stall" + s.id, icon: "🏪", name: s.name, note: `Stall ${s.id}`, topics: ["order", "product", "stall", "security"], query: q => q.eq("stall_id", s.id) })));
  }
  folders.push({ id: "archive", icon: "🗂️", name: "Order archive", note: "Finished orders older than 3 days", archive: true });
  if (me.role === "admin") {
    folders.push(
      { id: "accounts", icon: "👤", name: "Accounts", note: "Roles, names, photos, strikes, passwords", query: q => q.eq("topic", "account") },
      { id: "reports", icon: "🚩", name: "Reports", note: "Problems and concerns sent in", query: q => q.eq("topic", "report") },
      { id: "security", icon: "🔒", name: "Security", note: "Wrong pickup codes and handovers without a code", query: q => q.eq("topic", "security") },
      { id: "system", icon: "⚙️", name: "Shop settings", note: "Opening hours and shop settings", query: q => q.eq("topic", "system") },
      { id: "audit", icon: "📜", name: "Audit trail", note: "Every change in the database", audit: true });
  } else if (me.role === "staff") {
    folders.push({ id: "reports", icon: "🚩", name: "Reports", note: "Problems and concerns sent in", query: q => q.eq("topic", "report") });
  }
  return folders;
}

function dayHeading(date) {
  const day = new Date(date).toDateString();
  if (day === new Date().toDateString()) return "Today";
  if (day === new Date(Date.now() - 86400000).toDateString()) return "Yesterday";
  return new Date(date).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" });
}

const whoDid = row => row.actor_id && row.actor_id === me.id ? "You" : row.actor_name;

function logLine(row) {
  return el("li", { className: "logLine" },
    el("span", { className: "logIcon", textContent: topicIcons[row.topic] || "•", ariaHidden: "true" }),
    el("span", {}, el("strong", { textContent: whoDid(row) }), ` ${row.message}`, el("small", { className: "soft", textContent: new Date(row.at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }) })));
}

function groupedLog(rows) {
  const days = [...new Set(rows.map(r => new Date(r.at).toDateString()))];
  return days.flatMap(day => {
    const own = rows.filter(r => new Date(r.at).toDateString() === day);
    return [el("h3", { textContent: dayHeading(own[0].at) }), shortList(own, logLine)];
  });
}

function folderCard(folder) {
  return el("button", { type: "button", className: "folder", onclick: () => { logFolder = folder.id; logTopic = ""; scrollTo(0, 0); act(show); } },
    el("span", { className: "folderIcon", textContent: folder.icon, ariaHidden: "true" }),
    el("strong", { textContent: folder.name }), el("span", { className: "soft", textContent: folder.note }));
}

async function folderView(folder) {
  const back = button("← All folders", () => { logFolder = ""; scrollTo(0, 0); act(show); });
  if (folder.audit) return [back, el("h2", { textContent: folder.name }), await auditTrail()];
  if (folder.archive) return [back, el("h2", { textContent: folder.name }), await archiveView()];
  let request = db.from("activity_log").select("*").order("id", { ascending: false }).limit(300);
  request = folder.query(request);
  if (logTopic) request = request.eq("topic", logTopic);
  const rows = await run(request);
  const chips = folder.topics && el("div", { className: "chips" }, [["", "All"], ...folder.topics.map(t => [t, topicNames[t]])].map(([id, text]) => {
    const chip = button(text, () => { logTopic = id; act(show); });
    chip.setAttribute("aria-pressed", String(logTopic === id));
    return chip;
  }));
  const save = rows.length > 0 && button("Save this folder", () => download(`log-${folder.id}.csv`, [["Time", "Who", "Area", "What"],
    ...rows.map(r => [new Date(r.at).toLocaleString("en-PH"), whoDid(r), topicNames[r.topic] || r.topic, r.message])]));
  return [el("div", { className: "row" }, back, save), el("h2", { textContent: `${folder.icon} ${folder.name}` }), el("p", { className: "soft", textContent: "Showing the latest 300 entries. Entries are removed after 60 days." }),
    chips, ...(rows.length ? groupedLog(rows) : [el("p", { textContent: "Nothing in this folder yet." })])];
}

async function archiveView() {
  const list = await orderLog();
  const names = [...new Set(list.map(o => o.stall_name).filter(Boolean))].sort();
  const results = el("div");
  const pick = el("select", { ariaLabel: "Stall" }, new Option("All stalls", ""), names.map(n => new Option(n)));
  const draw = () => results.replaceChildren(shortList(list.filter(o => !pick.value || o.stall_name === pick.value), o => el("li", {
    textContent: `${o.order_day} #${o.queue_no}, ${o.stall_name || ""}, ${me.role === "buyer" ? "" : o.buyer_name + ", "}${o.items.map(i => `${i.name} × ${i.qty}`).join(", ")}, ${peso(o.total)}, ${labels[o.status]}, ${labels[o.payment]}${o.reference ? ", ref " + o.reference : ""}`
  })));
  pick.onchange = draw;
  draw();
  return el("div", {}, el("p", { className: "soft", textContent: "Completed and cancelled orders move here after 3 days." }),
    me.role !== "buyer" && saveOrderLog(), names.length > 1 && pick, list.length ? results : el("p", { textContent: "No archived orders yet." }));
}

async function auditTrail() {
  const [list, people] = await Promise.all([
    run(db.from("audit").select("*").order("id", { ascending: false }).limit(300)),
    run(db.from("profiles").select("id, name"))
  ]);
  const names = Object.fromEntries(people.map(p => [p.id, p.name]));
  const words = { INSERT: "added", UPDATE: "changed", DELETE: "deleted" };
  const things = { profiles: "account", products: "product", orders: "order", stalls: "stall", settings: "shop settings", discounts: "discount" };
  const line = a => el("li", { textContent: `${new Date(a.at).toLocaleString("en-PH")}: ${names[a.actor] || "System"} ${words[a.action]} ${things[a.area] || a.area} ${names[a.ref] || (a.area === "settings" ? "" : a.ref || "")}` });
  const today = new Date().toDateString();
  const fresh = list.filter(a => new Date(a.at).toDateString() === today);
  const older = list.filter(a => new Date(a.at).toDateString() !== today);
  return el("div", {}, saveHistory(), el("h3", { textContent: "Today" }), fresh.length ? shortList(fresh, line) : el("p", { textContent: "Nothing yet today." }),
    el("details", {}, el("summary", { textContent: `Earlier (${older.length})` }), shortList(older, line)));
}

async function logsPage() {
  const folders = await logFolders();
  const open = folders.find(f => f.id === logFolder);
  if (open) return folderView(open);
  logFolder = "";
  return [el("p", { className: "soft", textContent: me.role === "buyer" ? "Your own history. Only you can see it, and the administrator can see account records." : "Each folder keeps one thing apart, so nothing gets mixed up." }),
    el("div", { className: "folders" }, folders.map(folderCard))];
}

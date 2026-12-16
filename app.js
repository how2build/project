"use strict";
document.getElementById("footerTerms").append(document.getElementById("termsText").content.cloneNode(true));
const $ = id => document.getElementById(id);
let timer;
const say = text => {
  clearTimeout(timer);
  $("msg").textContent = text;
  timer = setTimeout(() => { $("msg").textContent = ""; }, 8000);
};
const icons = [[/shirt|uniform|pe /i, "👕"], [/lace|id /i, "🪪"], [/pad|book|notebook/i, "📒"], [/pen|supplies/i, "🖊️"], [/water|drink/i, "🥤"], [/sandwich|food|snack/i, "🥪"], [/gadget|usb/i, "🎧"]];
const icon = text => icons.find(([pattern]) => pattern.test(text))?.[1] || "🛍️";
const configured = !SUPABASE_URL.includes("YOUR-PROJECT");
const db = configured && window.supabase ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const peso = value => "₱" + Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2 });
const tabs = {
  buyer: ["Home", "Stalls", "Menu", "Cart", "My orders", "Now serving", "Alerts", "Logs", "Account"],
  seller: ["Orders", "Products", "My stall", "Overview", "Now serving", "Alerts", "Logs", "Account"],
  helper: ["Orders", "Now serving", "Alerts", "Logs", "Account"],
  staff: ["Orders", "Reports", "Now serving", "Alerts", "Logs", "Account"],
  admin: ["Orders", "Products", "Stalls", "Accounts", "Overview", "Discounts", "Settings", "Reports", "Logs", "Now serving", "Alerts", "Account"]
};
const missingTables = ["PGRST202", "PGRST205", "42P01", "42883"];
const nextStep = { confirmed: ["preparing", "Start preparing"], preparing: ["ready", "Ready for pickup"], ready: ["completed", "Complete"] };
const labels = { received: "Received", confirmed: "Confirmed", preparing: "Preparing", ready: "Ready for pickup", completed: "Completed", cancelled: "Cancelled", unpaid: "Not paid", submitted: "Waiting for verification", paid: "Paid", rejected: "Payment rejected" };
const today = () => String(new Date(Date.now() + 8 * 3600000).getUTCDay());
const seen = {};
const scanHash = location.hash.match(/^#o(\d+)(?:-([A-Z0-9]{6}))?$/);
let scanned = Number(scanHash?.[1] || 0), scannedCode = scanHash?.[2] || "", shownView = "", stallId = 0, catalog = [];
let me = null, view = "", search = "", category = "", promo = "", cart = {}, signingUp = false, busy = false, ticket = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(child => child !== null && child !== false));
  return node;
}
const button = (text, onclick, primary) => el("button", { type: "button", textContent: text, onclick, className: primary ? "primary" : "" });
const field = (text, props, tag = "input") => el("label", {}, text, el(tag, props));
const card = (...children) => el("article", { className: "card" }, ...children);
const emptyNote = text => text ? el("div", { className: "empty" }, look.wall === "pills" && el("img", { src: pillsSource, alt: "", width: 96, height: 96 }), el("p", { textContent: text })) : el("p");
const grid = (items, empty) => items.length ? el("div", { className: "grid" }, items) : emptyNote(empty);

const optional = request => run(request).catch(() => []);
const unread = () => optional(db.from("notes").select("*").eq("seen", false));
let orderSection = "", sectionFilter = "";
let alerted = 0, news = 0, answers = 0, annAlerted = -1;

async function run(request) {
  const { data, error } = await request;
  if (/permission denied for table (activity_log|concerns|order_codes|shop_hours)/.test(error?.message || "")) throw new Error("Permission missing for a new table. Run fix-grants.sql in the Supabase SQL Editor.");
  if (/place_prepaid_order|quote_order/.test(error?.message || "") && /schema cache|Could not find/i.test(error?.message || "")) throw new Error("Checkout needs the latest database update. Run publish-update.sql in the Supabase SQL Editor.");
  if (/create_section|rename_section|delete_section|assign_section|section_id|section_name/.test(error?.message || "") && /schema cache|Could not find|does not exist/i.test(error?.message || "")) throw new Error("Sections need the latest database update. Run sections-update.sql in the Supabase SQL Editor.");
  if (error?.code === "42883") throw new Error("Checkout problem: " + error.message);
  if (missingTables.includes(error?.code)) throw new Error("This feature needs the latest database update. Run account-update.sql in the Supabase SQL Editor.");
  if (error) throw error.code === "23505" ? new Error("That reference number was already used.") : error;
  return data;
}

async function act(task, done = "") {
  if (busy) return say("Still working. Try again in a moment.");
  busy = true;
  say("Please wait…");
  try {
    say(await task() || done);
  } catch (error) {
    say(error.message || "Something went wrong. Check your connection.");
  } finally {
    busy = false;
  }
}

const save = () => {
  try { localStorage.setItem("cart:" + me.id, JSON.stringify(cart)); } catch {}
  drawCartButton();
};

function drawCartButton() {
  let fab = document.getElementById("cartFab");
  const count = me && me.role === "buyer" ? Object.values(cart).reduce((a, b) => a + b, 0) : 0;
  if (!count || view === "Cart" || me.mustChange || needsTerms()) return fab?.remove();
  if (!fab) {
    fab = el("button", { id: "cartFab", className: "cartFab", type: "button", ariaLabel: "Open my cart" });
    fab.onclick = () => goTo("Cart");
    document.body.append(fab);
  }
  fab.textContent = `🛒 Cart (${count})`;
}
const restore = () => { try { return JSON.parse(localStorage.getItem("cart:" + me.id)) || {}; } catch { return {}; } };

function lastPage() {
  const list = tabs[me.role] || tabs.buyer;
  try {
    const saved = sessionStorage.getItem("page:" + me.id);
    if (list.includes(saved)) return saved;
  } catch {}
  return list[0];
}

async function start() {
  const { session } = await run(db.auth.getSession());
  me = session ? await run(db.from("profiles").select("*").eq("id", session.user.id).single()) : null;
  if (me && !me.active) {
    await run(db.auth.signOut());
    me = null;
    await show();
    return "This account is deactivated. Contact the administrator.";
  }
  await loadClockSafe();
  if (me) {
    cart = restore();
    me.mustChange = !!session.user.user_metadata?.must_change;
    view = me.mustChange ? "Password" : needsTerms() ? "Terms" : scanned ? (me.role === "buyer" ? "My orders" : "Orders") : lastPage();
    swipeHint();
  }
  await show();
  checkNewOrders();
}

function goTo(name) {
  view = name;
  scrollTo(0, 0);
  $("app").replaceChildren(el("p", { textContent: "Loading…" }));
  show().catch(error => say(error.message));
}

async function show() {
  const mine = ++ticket;
  if (me && (tabs[me.role] || tabs.buyer).includes(view)) {
    try { sessionStorage.setItem("page:" + me.id, view); } catch {}
  }
  $("auth").hidden = !!me;
  if (!me) {
    $("nav").replaceChildren();
    const guest = await homePage();
    if (mine === ticket) $("app").replaceChildren(...guest);
    return;
  }
  const drawNav = () => {
  $("nav").replaceChildren();
  const links = (me.mustChange || needsTerms() ? [] : tabs[me.role] || tabs.buyer).map(name => {
    const count = name === "Cart" ? Object.values(cart).reduce((a, b) => a + b, 0) : 0;
    const link = button(count ? `Cart (${count})` : name === "Alerts" && news ? `Alerts (${news})` : name, () => goTo(name));
    if (name === "Account") {
      link.prepend(avatar(me, "tiny"));
      if (answers) link.append(` (${answers} new)`);
    }
    link.setAttribute("aria-current", name === view ? "page" : "false");
    return link;
  });
  $("nav").append(...links, button("↻ Refresh", () => act(show)), button("Log out", logout));
  const current = $("nav").querySelector("[aria-current=page]");
  if (current) $("nav").scrollLeft += current.getBoundingClientRect().left - $("nav").getBoundingClientRect().left - ($("nav").clientWidth - current.offsetWidth) / 2;
  };
  drawNav();
  drawCartButton();
  Promise.all([unread(), annUnread(), me.role === "buyer" ? newReplies() : []]).then(([list, fresh, replies]) => {
    if (mine !== ticket || !me) return;
    news = list.length + fresh.length;
    answers = replies.length;
    drawNav();
  });
  let content;
  try {
    let waited;
    content = await Promise.race([(pages[view] || pages.Orders)(),
      new Promise((resolve, reject) => { waited = setTimeout(() => reject(new Error("The server took too long to answer.")), 15000); })
    ]).finally(() => clearTimeout(waited));
  } catch (error) {
    content = el("div", { className: "panel" }, el("p", { textContent: "This page could not load. Check your connection." }),
      el("p", { className: "soft", textContent: error.message || "" }), button("Try again", () => act(show), true));
  }
  if (mine === ticket) {
    $("app").classList.toggle("enter", shownView !== view);
    $("app").dataset.dir = shownView !== view ? swipeDirection : "";
    swipeDirection = "";
    shownView = view;
  }
  if (mine === ticket) $("app").replaceChildren(...(view === "Home" ? [] : [el("h1", { textContent: view })]), ...[content].flat().filter(Boolean));
}

const logout = () => act(async () => {
  await run(db.auth.signOut());
  me = null;
  cart = {};
  document.getElementById("cartFab")?.remove();
  await show();
});

const products = async () => catalog = await run(db.from("products").select("*, stall:stalls(name, open)").order("name"));
const stalls = () => run(db.from("stalls").select(me ? "*" : "id, name, description, open").order("name"));
const managed = list => me.role === "admin" ? list : list.filter(stall => stall.owner_id === me.id);

async function upload(file) {
  if (file.size > 2097152) throw new Error("The photo must be 2 MB or smaller.");
  const path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  await run(db.storage.from("photos").upload(path, file, { contentType: file.type }));
  return db.storage.from("photos").getPublicUrl(path).data.publicUrl;
}

function addToCart(product) {
  if (catalog.some(p => cart[p.id] && p.stall_id !== product.stall_id)) {
    if (!confirm("Your cart has items from another stall. Start a new cart?")) return;
    cart = {};
  }
  const qty = (cart[product.id] || 0) + 1;
  if (qty > Math.min(product.stock, 20)) return say("You cannot add more of this item.");
  cart[product.id] = qty;
  save();
  act(show, `${product.name} added to cart.`);
}

const PUBLIC = "id, announcement, hours, location, pickup, prep_minutes, paused";
const shopInfo = () => run(db.from("settings").select(PUBLIC).eq("id", 1).single());
const favKey = () => "fav:" + me.id;
const favorites = () => { try { return JSON.parse(localStorage.getItem(favKey())) || []; } catch { return []; } };

function toggleFavorite(id) {
  const list = favorites();
  try { localStorage.setItem(favKey(), JSON.stringify(list.includes(id) ? list.filter(x => x !== id) : [...list, id])); } catch {}
  act(show);
}

const sectionOrder = ["Food", "Dishes", "Water and drinks", "School supplies", "Uniforms", "Gadgets", "Others"];

function sections(list) {
  const stallNames = [...new Set(list.map(p => p.stall?.name || "Shop"))].sort();
  return stallNames.flatMap(stall => {
    const own = list.filter(p => (p.stall?.name || "Shop") === stall);
    const rank = name => sectionOrder.includes(name) ? sectionOrder.indexOf(name) : sectionOrder.length;
    const names = [...new Set(own.map(p => p.category))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    return [el("h2", { className: "stallTitle", textContent: stall }), ...names.flatMap(name => [
      el("h3", { textContent: name }), grid(productGroups(own.filter(p => p.category === name)), "")])];
  });
}

function productGroups(list) {
  const groups = new Map();
  for (const p of list) {
    const key = p.stall_id + "|" + p.name;
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  return [...groups.values()].map(sizedCard);
}

function sizedCard(options) {
  let node = productCard(options.find(p => p.available && p.stock > 0) || options[0]);
  if (options.length < 2) return node;
  const draw = chosen => {
    const next = productCard(chosen);
    const picker = el("select", { ariaLabel: "Size" }, options.map(p => new Option(p.size || "Standard", p.id)));
    picker.value = chosen.id;
    picker.onchange = () => draw(options.find(p => p.id === Number(picker.value)));
    next.querySelector(".price").after(picker);
    node.replaceWith(next);
    node = next;
  };
  const wrap = el("div", {}, node);
  draw(options.find(p => p.available && p.stock > 0) || options[0]);
  return wrap.firstChild;
}

async function orderAgain(order) {
  const list = await products();
  cart = {};
  for (const item of order.order_items) {
    const found = list.find(p => p.id === item.product_id && p.available && p.stock > 0);
    if (found) cart[found.id] = Math.min(item.qty, found.stock);
  }
  save();
  view = "Cart";
  act(show, Object.keys(cart).length ? "Check your cart, then place the order." : "Those items are not available now.");
}

async function dashboard(list) {
  const count = test => list.filter(test).length;
  const stats = [["To verify", count(o => o.status === "received" && o.payment === "submitted")], ["To prepare", count(o => ["confirmed", "preparing"].includes(o.status))], ["Ready", count(o => o.status === "ready")]];
  const low = me.role === "seller" || me.role === "admin"
    ? (await optional(db.from("products").select("*, stall:stalls(owner_id)"))).filter(p => p.available && p.stock <= 5 && (me.role === "admin" || p.stall?.owner_id === me.id)) : [];
  return el("div", {}, el("div", { className: "stats" }, stats.map(([name, value]) => card(el("span", { textContent: name }), el("strong", { className: "queue", textContent: value })))),
    low.length > 0 && el("p", { className: "notice", textContent: "Low stock: " + low.map(p => `${p.name} (${p.stock})`).join(", ") }));
}

async function popUp(body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const worker = await navigator.serviceWorker?.ready;
  worker?.showNotification("STI Campus Store", { body, icon: "icon.png" });
}

function notifyButton() {
  if (!("Notification" in window) || !navigator.serviceWorker || Notification.permission === "granted") return null;
  return button("🔔 Turn on notifications", async () => {
    const answer = await Notification.requestPermission();
    say(answer === "granted" ? "Notifications are on while the site is open." : "Notifications are blocked. Check your browser settings.");
    act(show);
  });
}

function ago(date) {
  const minutes = Math.round((syncedNow() - new Date(date).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return new Date(date).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

async function alertsPage() {
  const [list, shop, posts] = await Promise.all([run(db.from("notes").select("*").order("id", { ascending: false }).limit(50)), shopInfo().catch(() => null), announcements(), loadClockSafe()]);
  const fresh = new Set(list.filter(n => !n.seen).map(n => n.id));
  const seenPost = annSeen();
  const items = [
    ...list.map(n => ({ at: n.at, body: n.body, fresh: fresh.has(n.id) })),
    ...posts.map(a => ({ at: a.at, body: a.body, fresh: a.id > seenPost, sender: a.sender_name, post: true }))
  ].sort((x, y) => new Date(y.at) - new Date(x.at));
  if (fresh.size) await run(db.from("notes").update({ seen: true }).eq("seen", false));
  if (posts.length) annMark(Math.max(...posts.map(a => a.id)));
  const days = [...new Set(items.map(n => new Date(n.at).toDateString()))];
  const feed = items.length ? days.flatMap(day => {
    const own = items.filter(n => new Date(n.at).toDateString() === day);
    return [el("h3", { textContent: dayHeading(own[0].at) }), ...own.map(n => el("p", { className: "notice" + (n.fresh ? " fresh" : "") },
      el("span", { className: "row" },
        n.post && el("span", { className: "badge announce", textContent: "📢 Announcement" }),
        n.fresh && el("span", { className: "badge", textContent: "New" })),
      el("span", { textContent: n.body }),
      el("small", { className: "soft", textContent: `${n.sender ? n.sender + " · " : ""}${ago(n.at)} · ${new Date(n.at).toLocaleString("en-PH")}` })))];
  }) : [el("p", { textContent: "No alerts yet." })];
  return el("div", { className: "alertsLayout" },
    el("aside", { className: "statusSide" }, statusPanel(shop?.hours)),
    el("section", { className: "alerts" }, notifyButton(), ...feed));
}

function productCard(p) {
  const open = p.stall?.open !== false && p.available && p.stock > 0 && (p.days ?? "0123456").includes(today());
  const photo = p.image_url
    ? el("img", { className: "photo", src: p.image_url, alt: p.name, loading: "lazy" })
    : el("div", { className: "photo", textContent: icon(p.name + " " + p.category), ariaHidden: "true" });
  if (p.image_url) photo.onerror = () => photo.replaceWith(el("div", { className: "photo", textContent: icon(p.name + " " + p.category) }));
  const add = button(open ? "Add to cart" : "Sold out", () => addToCart(p), open);
  add.disabled = !open;
  return card(photo, el("p", { className: "soft", textContent: [p.stall?.name, p.category].filter(Boolean).join(" · ") }),
    el("h3", { textContent: p.name + (p.size ? ` · ${p.size}` : "") }),
    el("span", { className: "price", textContent: peso(p.price) }),
    el("p", { className: "soft", textContent: open ? `${p.stock} available` : "Unavailable" }),
    me?.role === "buyer" && add,
    me?.role === "buyer" && button(favorites().includes(p.id) ? "♥ Saved" : "♡ Save", () => toggleFavorite(p.id)),
    p.description && el("details", { className: "desc" }, el("summary", {}), el("p", { textContent: p.description })));
}

async function homePage() {
  const [shop, list] = await Promise.all([shopInfo(), products(), loadClockSafe()]);
  const info = [["Shop hours", shop.hours], ["Find us", shop.location], ["Pickup", shop.pickup]];
  return [
    el("div", { className: "hero" },
      el("h2", { textContent: "Your campus essentials, ready when you are." }),
      heroLine(shop),
      seasonLine() && el("p", {}, el("span", { className: "season", textContent: seasonLine() })),
      me && button("Shop the menu", () => { view = "Menu"; act(show); }, true)),
    el("div", { className: "how" }, [["1. Choose", "Add your items to the cart."], ["2. Pay", "Pay by GCash, then enter the reference number to send your order."], ["3. Pick up", "Show your queue number at the counter."]].map(([title, text]) => el("div", {}, el("h3", { textContent: title }), el("span", { textContent: text })))),
    me && list.length && el("h2", { textContent: "Shop by category" }),
    me && el("div", { className: "tiles" }, [...new Set(list.map(p => p.category))].map(name => button(`${icon(name)} ${name}`, () => { category = name; search = ""; view = "Menu"; act(show); }))),
    shop.announcement && el("p", { className: "notice", textContent: shop.announcement }),
    ...(list.length ? sections(list) : [el("p", { textContent: "Products are coming soon." })]),
    el("div", { className: "grid info" }, info.map(([title, text]) => card(el("h3", { textContent: title }), el("p", { textContent: text }))),
      card(el("h3", { textContent: school.name }), el("p", {}, school.address, el("br"), el("a", { href: school.tel, textContent: school.phone })),
        el("a", { href: school.map, target: "_blank", rel: "noopener noreferrer", textContent: "Open in Maps" })))
  ].filter(Boolean);
}

const people = async () => (await run(db.from("profiles").select("*").order("name"))).filter(user => user.role === "seller");

function stallForm(stall, owners) {
  const admin = me.role === "admin";
  const text = (label, name, max) => field(label, { name, maxLength: max, value: stall?.[name] || "" });
  const owner = owners && el("select", { name: "owner_id" }, new Option("No owner yet", ""), owners.map(user => new Option(`${user.name} (${user.email})`, user.id)));
  if (owner) owner.value = stall?.owner_id || "";
  const form = el("form", { className: "panel" },
    el("h2", { textContent: stall ? stall.name : "Add a stall" }),
    field("Stall name", { name: "name", required: true, maxLength: 60, value: stall?.name || "" }),
    text("Description", "description", 200),
    admin && el("label", {}, "Seller who runs it", owner),
    stall && [text("GCash account name", "gcash_name", 60), text("GCash number", "gcash_number", 20),
      field("Upload GCash QR (leave empty to keep the current one)", { name: "qr", type: "file", accept: "image/jpeg,image/png,image/webp" }),
      el("p", { className: "soft", textContent: stall.qr_url ? "A QR code is saved." : "No QR yet. Buyers see your GCash number. Add a QR or a number, or buyers cannot order from this stall." }),
      el("label", { className: "check" }, el("input", { type: "checkbox", name: "open", checked: stall.open }), "Open for orders")],
    el("button", { className: "primary", textContent: stall ? "Save stall" : "Add stall" }),
    admin && stall && button("Delete stall", () => {
      if (!confirm(`Delete ${stall.name} and all its products and reviews? This cannot be undone.`)) return;
      act(async () => {
        await run(db.rpc("delete_stall", { target: stall.id }));
        stallId = 0;
        await show();
      }, "Stall deleted.");
    }));
  form.onsubmit = event => {
    event.preventDefault();
    const row = Object.fromEntries(new FormData(form));
    const file = form.elements.qr?.files[0];
    delete row.qr;
    if (admin) row.owner_id = row.owner_id || null;
    if (stall) row.open = form.elements.open.checked;
    act(async () => {
      if (file) row.qr_url = await upload(file);
      await run(stall ? db.from("stalls").update(row).eq("id", stall.id) : db.from("stalls").insert(row));
      await show();
    }, "Stall saved.");
  };
  return form;
}

async function stallsPage() {
  const [list, items, rated] = await Promise.all([stalls(), products(), reviews()]);
  if (me.role === "admin") {
    const owners = await people();
    return [stallForm(null, owners), ...list.map(stall => stallForm(stall, owners)),
      el("h2", { textContent: "Reviews" }), grid(rated.map(r => card(el("p", { textContent: `${"★".repeat(r.stars)} ${r.author}: ${r.note}` }), button("Remove review", () => act(async () => {
        await run(db.from("reviews").delete().eq("order_id", r.order_id));
        await show();
      }, "Review removed.")))), "No reviews yet.")];
  }
  return grid(list.map(stall => card(
    el("div", { className: "photo", textContent: "🏪", ariaHidden: "true" }),
    el("h3", { textContent: `Stall ${stall.id}: ${stall.name}` }), el("p", { textContent: stall.description }),
    el("p", { className: "soft", textContent: `${stall.open ? "Open" : "Closed"} · ${items.filter(p => p.stall_id === stall.id).length} products` }),
    el("p", { textContent: rating(rated.filter(r => r.stall_id === stall.id)) }),
    el("ul", {}, rated.filter(r => r.stall_id === stall.id && r.note).slice(0, 2).map(r => el("li", { textContent: `${r.author}: ${r.note}` }))),
    button("Visit stall", () => { stallId = stall.id; category = ""; search = ""; view = "Menu"; act(show); }, true),
    updatedDb && button("Report this stall", () => { reportDraft = { kind: "stall", stall: stall.id }; goTo("Account"); }))), "No stalls yet.");
}

async function myStallPage() {
  const mine = managed(await stalls());
  return mine.length ? mine.map(stall => stallForm(stall)) : el("p", { textContent: "No stall is assigned to you yet. Ask the administrator." });
}

async function menuPage() {
  const [all, shops] = await Promise.all([products(), stalls()]);
  const list = all.filter(p => !stallId || p.stall_id === stallId);
  const picker = el("select", { ariaLabel: "Stall", onchange: () => { stallId = Number(picker.value); category = ""; act(show); } }, new Option("All stalls", 0), shops.map(stall => new Option(stall.name, stall.id)));
  picker.value = stallId;
  const results = el("div");
  const input = el("input", { type: "search", placeholder: "Search products", value: search, ariaLabel: "Search products" });
  const names = [...new Set(list.map(p => p.category))].sort();
  const select = el("select", { ariaLabel: "Category" }, new Option("All categories", ""), new Option("My favorites", "*"), names.map(n => new Option(n)));
  select.value = category;
  const draw = () => {
    search = input.value;
    category = select.value;
    const saved = favorites();
    const shown = list.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase())
      && (!category || (category === "*" ? saved.includes(p.id) : p.category === category)));
    results.replaceChildren(...(shown.length ? sections(shown) : [el("p", { textContent: "No products match." })]));
  };
  input.oninput = select.onchange = draw;
  draw();
  return [el("div", { className: "toolbar" }, picker, input, select), results];
}

async function cartPage() {
  const [list, shop] = await Promise.all([products(), settings(), loadClockSafe()]);
  const time = new Date(syncedNow() + 8 * 3600000).toISOString().slice(11, 16);
  const slot = el("select", {}, new Option("As soon as possible", ""), shop.pickup_slots.split(",").filter(s => s > time).map(s => new Option("Pre-order for " + clock(s), s)));
  const lines = list.filter(p => cart[p.id]);
  cart = Object.fromEntries(lines.map(p => [p.id, cart[p.id]]));
  save();
  if (!lines.length) return el("p", { textContent: "Your cart is empty. Add items from the Menu." });
  const total = lines.reduce((sum, p) => sum + p.price * cart[p.id], 0);
  const rows = lines.map(p => el("div", { className: "row" },
    el("span", { textContent: `${p.name} × ${cart[p.id]} = ${peso(p.price * cart[p.id])}` }),
    el("span", {},
      button("−", () => { if (--cart[p.id] < 1) delete cart[p.id]; save(); act(show); }),
      button("+", () => addToCart(p)),
      button("Remove", () => { delete cart[p.id]; save(); act(show); }))));
  const shops = await stalls();
  const stallIds = [...new Set(lines.map(p => p.stall_id))];
  const seller = shops.find(s => s.id === stallIds[0]);
  const payReady = !!seller && !!(seller.qr_url || seller.gcash_number);
  let payable = total, checked = "";
  const amount = el("strong", { textContent: peso(total) });
  const showAmount = value => { payable = value; amount.textContent = peso(value); };
  const code = el("input", { value: promo, maxLength: 20 });
  code.oninput = () => { promo = code.value; checked = ""; showAmount(total); };
  const quote = button("Check discount", () => act(async () => {
    if (!promo.trim()) return "Type a discount code first.";
    const { error } = await db.rpc("quote_order", { slot: slot.value, promo, cart: Object.entries(cart).map(([id, qty]) => ({ id: Number(id), qty })) });
    const found = /QUOTE\|([0-9.]+)/.exec(error?.message || "");
    if (!found) throw new Error(error?.message?.replace(/^.*\|/, "") || "Could not check the code.");
    checked = promo;
    showAmount(Number(found[1]));
    return `With the code you pay ${peso(found[1])}.`;
  }));
  const ref = field("GCash reference number (13 digits)", { name: "ref", inputMode: "numeric", pattern: "[0-9]{13}", maxLength: 13, required: true });
  const sent = el("label", { className: "check" }, el("input", { type: "checkbox", name: "sent", required: true }), "I already sent the exact amount in GCash");
  const pay = el("button", { className: "primary", textContent: "I have paid — place my order" });
  pay.dataset.orders = "1";
  pay.dataset.paused = shop.paused ? "1" : "";
  pay.disabled = shop.paused || orderingClosed(shopState());
  const form = el("form", { className: "panel" },
    el("h3", { textContent: "Pay first, then your order is sent" }),
    el("p", {}, "Amount to pay: ", amount),
    seller?.qr_url ? el("img", { className: "qr", src: seller?.qr_url, alt: "GCash QR code of the stall" }) : el("strong", { textContent: "Send to this GCash number" }),
    seller?.gcash_number && el("p", { textContent: `${seller?.gcash_name || seller?.name}: ${seller?.gcash_number}` }),
    seller?.gcash_number && button("Copy GCash number", () => navigator.clipboard.writeText(seller?.gcash_number)
      .then(() => say("GCash number copied."), () => say(`Copy it by hand: ${seller?.gcash_number}`))),
    el("p", { className: "soft", textContent: "Your order only reaches the stall after you enter the reference number of your payment. The stall checks it in their GCash history before preparing. If it cannot be verified, you are refunded in person." }),
    ref, sent, pay);
  form.onsubmit = event => {
    event.preventDefault();
    if (promo.trim() && checked !== promo) return say("Press Check discount first, so you pay the right amount.");
    act(async () => {
      let number;
      try {
        number = await run(db.rpc("place_prepaid_order", { slot: slot.value, promo, cart: Object.entries(cart).map(([id, qty]) => ({ id: Number(id), qty })), ref: new FormData(form).get("ref"), expected: payable }));
      } catch (error) {
        const wrong = /TOTAL\|([0-9.]+)/.exec(error.message || "");
        if (wrong) throw new Error(`The total is ${peso(wrong[1])}. Nothing was ordered. Pay exactly that amount and try again.`);
        throw error;
      }
      promo = "";
      cart = {};
      save();
      view = "My orders";
      await show();
      return `Order placed. Your queue number is ${number}. The stall will verify your payment.`;
    });
  };
  const blocked = stallIds.length > 1
    ? "Your cart has items from more than one stall. Each stall gets its own payment, so order from one stall at a time. Remove the other items."
    : !payReady ? "This stall has not set up GCash yet, so it cannot take orders." : "";
  return el("div", { className: "panel" }, rows,
    el("label", {}, "Pickup time", slot),
    el("label", {}, "Discount code (optional)", code), quote,
    el("strong", { textContent: "Subtotal: " + peso(total) }),
    shop.paused && el("p", { className: "notice", textContent: "Ordering is paused for now." }),
    orderingNotice(),
    blocked ? el("p", { className: "notice", textContent: blocked }) : form);
}

const update = (order, action, text, primary) => button(text, () => {
  if (action === "cancelled" && !confirm(`Cancel order ${order.queue_no}?`)) return;
  if (action === "paid" && !confirm(`Did you see ${peso(order.total)} with this exact reference number in the shop's GCash history?`)) return;
  act(async () => {
    try { await run(db.rpc("update_order", { oid: order.id, action })); }
    finally { await show(); }
  }, "Order updated.");
}, primary);

function payForm(order, shop) {
  const form = el("form", { className: "panel" },
    shop.qr_url ? el("img", { className: "qr", src: shop.qr_url, alt: "GCash QR code of the shop" }) : el("strong", { textContent: "Pay to this GCash number" }),
    el("p", { textContent: `Send exactly ${peso(order.total)} to ${shop.gcash_name} ${shop.gcash_number}.` }),
    shop.gcash_number && button("Copy GCash number", () => navigator.clipboard.writeText(shop.gcash_number)
      .then(() => say("GCash number copied."), () => say(`Copy it by hand: ${shop.gcash_number}`))),
    field("GCash reference number", { name: "ref", inputMode: "numeric", pattern: "[0-9]{13}", maxLength: 13, required: true }),
    el("button", { className: "primary", textContent: "Submit for verification" }));
  form.onsubmit = event => {
    event.preventDefault();
    const ref = new FormData(form).get("ref");
    act(async () => {
      await run(db.rpc("submit_payment", { oid: order.id, ref }));
      await show();
    }, "Reference sent. The cashier will verify it.");
  };
  return form;
}

function secretCode(code) {
  const value = el("strong", { className: "queue", textContent: "•••-•••" });
  const toggle = button("Show code", () => {
    const hidden = value.textContent.includes("•");
    value.textContent = hidden ? code : "•••-•••";
    toggle.textContent = hidden ? "Hide code" : "Show code";
  });
  return el("div", { className: "codeBox" }, el("span", { className: "soft", textContent: "Pickup code" }), value, toggle,
    el("p", { className: "soft", textContent: "Show this at the counter. Do not post it or send it to anyone. Anyone who has it can claim your order." }));
}

function handoverForm(order, mayOverride) {
  const input = el("input", { name: "code", placeholder: "ABC-123", maxLength: 8, autocomplete: "off", autocapitalize: "characters", ariaLabel: "Pickup code from the buyer", value: scanned === order.id ? scannedCode : "" });
  const finish = override => act(async () => {
    const good = await run(db.rpc("verify_pickup", { oid: order.id, entered: input.value, override }));
    if (!good) return "That code does not match. Do not hand over the order.";
    await run(db.rpc("update_order", { oid: order.id, action: "completed" }));
    await show();
    return override ? "Order completed without a code. This was recorded." : "Code matched. Order completed.";
  });
  const form = el("form", { className: "handover" }, el("strong", { textContent: "Hand over" }),
    el("p", { className: "soft", textContent: `Ask ${order.buyer_name} for the pickup code on their screen.` }), input,
    el("button", { className: "primary", textContent: "Check code and complete" }),
    mayOverride && button("No code? I checked their school ID", () => {
      if (confirm(`Only continue if the school ID shows the name ${order.buyer_name}. This will be recorded in the logs.`)) finish(true);
    }));
  form.onsubmit = event => { event.preventDefault(); finish(false); };
  return form;
}

function orderCard(order, shop, code) {
  const boss = me.role === "admin" || (me.role === "seller" && order.stall?.owner_id === me.id);
  const cashier = me.role === "staff";
  const staff = boss || cashier || (me.role === "helper" && me.helps_stall === order.stall_id);
  const open = !["completed", "cancelled"].includes(order.status);
  const unpaid = ["unpaid", "rejected"].includes(order.payment);
  const actions = [];
  if ((boss || cashier) && order.status === "received" && order.payment === "submitted") actions.push(update(order, "paid", "Verify payment", true));
  if ((boss || cashier) && order.status === "received" && order.payment === "submitted") actions.push(update(order, "rejected", "Reject payment"));
  if (staff && nextStep[order.status] && !(order.status === "ready" && updatedDb)) actions.push(update(order, ...nextStep[order.status], true));
  if (open && (boss ? order.status !== "ready" : !staff && order.status === "received" && unpaid)) actions.push(update(order, "cancelled", "Cancel order"));
  return card(
    el("div", { className: "queue", textContent: "#" + String(order.queue_no).padStart(3, "0") }),
    el("strong", { textContent: `${staff ? "Buyer number" : "Your number"} ${order.queue_no} · Stall ${order.stall_id}` }),
    el("p", { className: "soft", textContent: `${order.stall?.name || ""} · ${order.order_day}${staff ? ", " + order.buyer_name : ""}${staff && order.section_name ? " · " + order.section_name : ""}` }),
    el("span", { className: "badge", textContent: labels[order.status] }),
    order.status === "ready" && el("div", { className: "pickup" }, el("strong", { textContent: "Ready for pickup!" }),
      el("span", { textContent: `Go to Stall ${order.stall_id}, ${order.stall?.name || ""}, and show number ${order.queue_no}${code ? " with your pickup code" : ""}.` })),
    !staff && open && code && secretCode(code),
    staff && order.status === "ready" && updatedDb && handoverForm(order, boss || cashier),
    order.pickup_at && el("strong", { textContent: "Pre-order, pickup at " + clock(order.pickup_at) }),
    order.status !== "cancelled" && el("ol", { className: "steps" }, ["received", "confirmed", "preparing", "ready", "completed"].map((step, i, all) => el("li", { className: i <= all.indexOf(order.status) ? "done" : "", textContent: step === "ready" ? "Ready" : labels[step] }))),
    el("ul", {}, order.order_items.map(i => el("li", { textContent: `${i.name} × ${i.qty}` }))),
    order.discount > 0 && el("p", { textContent: "Discount: −" + peso(order.discount) }),
    el("strong", { textContent: "Total: " + peso(order.total) }),
    !staff && open && receipt(order, code),
    !staff && open && el("p", { className: "soft", textContent: `${shop.pickup} Usual preparation: ${shop.prep_minutes} minutes after payment.` }),
    el("p", { textContent: "Payment: " + labels[order.payment] + (order.reference ? `, ref ${order.reference}` : "") }),
    order.status === "cancelled" && ["paid", "submitted"].includes(order.payment) && el("strong", { textContent: "Check the payment and refund it in person." }),
    !staff && open && unpaid && payForm(order, order.stall),
    el("div", { className: "row" }, actions));
}

const orders = () => run(db.from("orders").select("*, order_items(*), stall:stalls(*)").order("id", { ascending: false }));
const reviews = () => optional(db.from("reviews").select("*").order("order_id", { ascending: false }));

function rating(list) {
  if (!list.length) return "No ratings yet";
  return `★ ${(list.reduce((sum, r) => sum + r.stars, 0) / list.length).toFixed(1)} (${list.length})`;
}

function reviewForm(order) {
  const stars = el("select", { ariaLabel: "Stars" }, [5, 4, 3, 2, 1].map(n => new Option("★".repeat(n), n)));
  const note = el("input", { maxLength: 200, name: "comment", placeholder: "Short comment (optional)", ariaLabel: "Comment" });
  return el("div", { className: "panel" }, el("strong", { textContent: "Rate this stall" }), stars, note,
    button("Send rating", () => act(async () => {
      try {
        await run(db.rpc("rate_order", { oid: order.id, stars: Number(stars.value), comment: note.value }));
      } catch (error) {
        if (!/rate_order|schema cache|Could not find/i.test(error.message)) throw error;
        await run(db.rpc("add_review", { oid: order.id, rating: Number(stars.value), comment: note.value }));
      }
      await show();
    }, "Thanks for your rating!"), true));
}

function receipt(order, pickupCode) {
  const qr = qrcode(0, "M");
  qr.addData(`${location.origin}${location.pathname}#o${order.id}${pickupCode ? "-" + pickupCode.replace("-", "") : ""}`);
  qr.make();
  return el("img", { className: "receipt", src: qr.createDataURL(4), alt: `Receipt QR for order ${order.queue_no}` });
}

async function servingPage() {
  const list = await run(db.rpc("now_serving"));
  const board = (status, title) => [el("h2", { textContent: title }),
    el("div", { className: "board" }, list.filter(o => o.status === status).map(o => el("div", { className: status },
      el("div", { className: "queue", textContent: "#" + String(o.queue_no).padStart(3, "0") }), el("span", { textContent: o.stall }))))];
  return [...board("ready", "Ready for pickup"), ...board("preparing", "Preparing")];
}

const clock = slot => new Date(`2000-01-01T${slot}`).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });

function download(name, rows) {
  const cell = value => `"${String(value ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map(row => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function reportPanel() {
  const day = el("input", { type: "date", value: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) });
  return el("div", { className: "panel" }, el("h2", { textContent: "Daily sales report" }), el("label", {}, "Date", day),
    button("Download report", () => act(async () => {
      const [live, logged] = await Promise.all([
        run(db.from("orders").select("*, order_items(*), stall:stalls(name)").eq("order_day", day.value)),
        run(db.from("order_log").select("*").eq("order_day", day.value))
      ]);
      const sales = live.map(o => ({ ...o, items: o.order_items, stall_name: o.stall?.name })).concat(logged).filter(o => o.status === "completed");
      if (!sales.length) return "No completed sales on that date.";
      download(`sales-${day.value}.csv`, [["Queue", "Stall", "Buyer", "Items", "Discount", "Total", "GCash reference"],
        ...sales.map(o => [o.queue_no, o.stall_name, o.buyer_name, o.items.map(i => `${i.name} x${i.qty}`).join("; "), o.discount, o.total, o.reference]),
        ["", "", "", "TOTAL", "", sales.reduce((sum, o) => sum + Number(o.total), 0), ""]]);
      return "Report downloaded.";
    }), true));
}

function sectionsPanel(sections, users) {
  const name = el("input", { name: "name", required: true, minLength: 2, maxLength: 40, placeholder: "Example: BSIT 2-1" });
  const form = el("form", { className: "panel" },
    el("h2", { textContent: "Sections" }),
    el("p", { className: "soft", textContent: "Put students in sections so accounts and orders are organised, not all in one place." }),
    el("label", {}, "New section name", name),
    el("button", { className: "primary", textContent: "Add section" }),
    sections.length ? sections.map(s => el("div", { className: "row" },
      el("span", { textContent: `${s.name} · ${users.filter(u => u.section_id === s.id).length} students` }),
      button("Rename", () => {
        const next = prompt("New name for the section", s.name);
        if (next && next.trim() !== s.name) act(async () => {
          await run(db.rpc("rename_section", { sid: s.id, sname: next }));
          await show();
        }, "Section renamed.");
      }),
      button("Delete", () => {
        if (confirm(`Delete ${s.name}? Its students stay, they just have no section.`)) act(async () => {
          await run(db.rpc("delete_section", { sid: s.id }));
          await show();
        }, "Section deleted.");
      }))) : el("p", { className: "soft", textContent: "No sections yet." }));
  form.onsubmit = event => {
    event.preventDefault();
    act(async () => {
      await run(db.rpc("create_section", { sname: name.value }));
      await show();
    }, "Section added.");
  };
  return form;
}

function bulkPanel() {
  const file = el("input", { type: "file", accept: ".csv" });
  return el("div", { className: "panel" }, el("h2", { textContent: "Upload a class list" }),
    el("p", { className: "soft", textContent: "CSV file with the columns: name, student_id, email, role (buyer or seller). Up to 100 rows." }),
    el("label", {}, "Class list", file),
    button("Create accounts", () => act(async () => {
      const text = await file.files[0]?.text();
      if (!text) return "Choose a CSV file first.";
      const rows = text.replace(/^\ufeff/, "").split(/\r?\n/).filter(line => line.trim()).slice(1).map(line => line.split(/[,;]/).map(part => part.trim().replace(/^"|"$/g, "")));
      if (!rows.length || rows.length > 100) return "The list needs 1 to 100 rows below the heading.";
      const results = [["name", "student_id", "email", "temporary_password", "result"]];
      for (const [i, [name, student_id, email, role]] of rows.entries()) {
        say(`Creating account ${i + 1} of ${rows.length}…`);
        const password = newPassword();
        try {
          await manage({ action: "create", name, student_id, email, role: (role || "buyer").toLowerCase(), password });
          results.push([name, student_id, email, password, "Created"]);
        } catch (error) {
          results.push([name, student_id, email, "", error.message]);
        }
      }
      download("new-accounts.csv", results);
      await show();
      return `${results.filter(r => r[4] === "Created").length} of ${rows.length} created. Check new-accounts.csv.`;
    }), true));
}

function termsPage() {
  const agree = el("input", { type: "checkbox" });
  return el("div", { className: "panel terms" }, $("termsText").content.cloneNode(true),
    el("label", { className: "check" }, agree, "I have read and agree to these Terms"),
    button("Continue", () => agree.checked ? act(async () => {
      await run(db.rpc(updatedDb ? "accept_terms_again" : "accept_terms"));
      me.terms_at = new Date().toISOString();
      view = tabs[me.role][0];
      await show();
    }) : say("Tick the box to agree first."), true));
}

const strikes = () => optional(db.from("strikes").select("*").gt("at", new Date(Date.now() - 30 * 86400000).toISOString()));

const orderLog = () => optional(db.from("order_log").select("*").order("id", { ascending: false }).limit(500));
function shortList(list, line) {
  const box = el("ul", {}, list.slice(0, 15).map(line));
  if (list.length <= 15) return box;
  let shown = 15;
  const more = button("Show more", () => {
    box.append(...list.slice(shown, shown += 15).map(line));
    more.hidden = shown >= list.length;
  });
  return el("div", {}, box, more);
}

async function everything(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const part = await run(db.from(table).select("*").order("id").range(from, from + 999));
    rows.push(...part);
    if (part.length < 1000) return rows;
  }
}

const saveOrderLog = () => button("Save order log", () => act(async () => {
  const rows = await everything("order_log");
  if (!rows.length) return "The order log is empty.";
  download("order-log.csv", [["Date", "Queue", "Stall", "Buyer", "Items", "Total", "Status", "Payment", "GCash reference"],
    ...rows.map(o => [o.order_day, o.queue_no, o.stall_name, o.buyer_name, o.items.map(i => `${i.name} x${i.qty}`).join("; "), o.total, o.status, o.payment, o.reference])]);
  return "Order log saved to your downloads.";
}));

const saveHistory = () => button("Save activity history", () => act(async () => {
  const [rows, people] = await Promise.all([everything("audit"), run(db.from("profiles").select("id, name"))]);
  const names = Object.fromEntries(people.map(p => [p.id, p.name]));
  download("activity-history.csv", [["Time", "Who", "Action", "Area", "Record"],
    ...rows.map(a => [new Date(a.at).toLocaleString("en-PH"), names[a.actor] || "System", a.action, a.area, names[a.ref] || a.ref])]);
  return "Activity history saved to your downloads.";
}), true);

const settings = () => run(db.from("settings").select("*").eq("id", 1).single());

async function ordersPage() {
  const [list, shop, rated, codes] = await Promise.all([orders(), settings(), reviews(), me.role === "buyer" ? optional(db.from("order_codes").select("order_id, code")) : []]);
  const done = new Set(rated.map(r => r.order_id));
  const codeOf = Object.fromEntries(codes.map(c => [c.order_id, c.code]));
  const summary = me.role === "buyer" ? null : await dashboard(list);
  const sectionNames = [...new Set(list.map(o => o.section_name).filter(Boolean))].sort();
  const shownList = me.role === "buyer" || !orderSection ? list : list.filter(o => orderSection === "none" ? !o.section_name : o.section_name === orderSection);
  const sectionSelect = me.role !== "buyer" && sectionNames.length > 0 && el("label", {}, "Section ", el("select", { ariaLabel: "Show orders of one section", onchange: event => { orderSection = event.target.value; act(show); } },
    new Option("All sections", ""), ...sectionNames.map(n => new Option(n, n)), new Option("No section", "none")));
  if (sectionSelect) sectionSelect.querySelector("select").value = orderSection;
  const mineStrikes = me.role === "buyer" ? await strikes() : [];
  const replyPanel = me.role === "buyer" ? myConcernsPanel(await myConcerns(), await stalls(), true) : null;
  if (me.role === "buyer") for (const o of list) {
    const key = me.id + ":" + o.id;
    if (seen[key] && seen[key] !== o.status) {
      const text = `Order #${o.queue_no} is now: ${labels[o.status]}`;
      setTimeout(() => say(text), 100);
      navigator.vibrate?.(200);
    }
    seen[key] = o.status;
  }
  const pause = me.role === "admin" && button(shop.paused ? "Resume ordering" : "Pause ordering", () => act(async () => {
    await run(db.rpc("set_paused", { value: !shop.paused }));
    await show();
  }, "Ordering updated."));
  return [notifyButton(), replyPanel, summary, mineStrikes.length > 0 && el("p", { className: "notice", textContent: `You have ${mineStrikes.length} of 3 strikes in the last 30 days.` }), el("div", { className: "row" }, button("Refresh", () => act(show)), pause, sectionSelect), grid(shownList.map(o => {
    const node = orderCard(o, shop, codeOf[o.id]);
    if (o.id === scanned) node.className += " found";
    if (me.role === "buyer" && o.status === "completed" && !done.has(o.id)) node.append(reviewForm(o));
    if (me.role === "buyer" && o.payment !== "unpaid") node.append(reportButton(o));
    if ((me.role === "admin" || o.stall?.owner_id === me.id) && o.status === "received" && o.payment === "rejected") node.append(button("Fake payment: cancel and strike", () => {
      if (confirm("Give this buyer a strike? Only do this if no payment arrived.")) act(async () => {
        await run(db.rpc("report_buyer", { oid: o.id }));
        await show();
      }, "Order cancelled and strike recorded.");
    }));
    if (me.role === "buyer" && ["completed", "cancelled"].includes(o.status)) node.append(button("Order again", () => orderAgain(o)));
    return node;
  }), "No orders yet.")];
}

function photoField(p) {
  const preview = el("img", { className: "photo", alt: "Photo preview", src: p?.image_url || "", hidden: !p?.image_url });
  const input = el("input", { name: "photo", type: "file", accept: "image/jpeg,image/png,image/webp" });
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { preview.src = reader.result; preview.hidden = false; };
    reader.readAsDataURL(file);
  };
  return el("div", {}, el("label", {}, "Photo (optional, up to 2 MB)", input), preview);
}

function categorySelect(current = "Food") {
  const select = el("select", { name: "category" }, [...new Set([...sectionOrder, current])].map(name => new Option(name)));
  select.value = current;
  return select;
}

function productForm(p, shops) {
  const stall = !p && el("select", { name: "stall_id", required: true }, shops.map(s => new Option(s.name, s.id)));
  const form = el("form", { className: p ? "card" : "panel" },
    el("h2", { textContent: p ? p.name : "Add a product" }),
    stall && el("label", {}, "Stall", stall),
    field("Name", { name: "name", required: true, maxLength: 60, value: p?.name || "" }),
    field("Price (₱)", { name: "price", type: "number", min: "0.01", max: "100000", step: "0.01", required: true, value: p?.price ?? "" }),
    field("Stock", { name: "stock", type: "number", min: "0", max: "10000", step: "1", required: true, value: p?.stock ?? "" }),
    photoField(p),
    el("details", {}, el("summary", { textContent: "More options" }), el("div", { className: "more" },
      field("Description", { name: "description", maxLength: 300, value: p?.description || "" }, "textarea"),
      el("label", {}, "Section", categorySelect(p?.category)),
      field("Size (optional, use the same name for each size)", { name: "size", maxLength: 12, value: p?.size || "" }),
      field("Photo: https link or images/file.jpg", { name: "image_url", pattern: "(https://|images/).*", value: p?.image_url || "" }),
      el("label", { className: "check" }, el("input", { type: "checkbox", name: "available", checked: p?.available ?? true }), "Available"),
      el("label", { className: "check" }, el("input", { type: "checkbox", name: "featured", checked: p?.featured || false }), "Featured on home page"),
      el("fieldset", {}, el("legend", { textContent: "Sold on" }), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, i) =>
      el("label", { className: "check" }, el("input", { type: "checkbox", name: "day", value: i, checked: (p?.days ?? "0123456").includes(String(i)) }), day))))),
    el("button", { className: "primary", textContent: p ? "Save changes" : "Add product" }),
    p && button("Delete", () => {
      if (confirm(`Delete ${p.name}?`)) act(async () => {
        await run(db.from("products").delete().eq("id", p.id));
        await show();
      }, "Product deleted.");
    }));
  form.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(form);
    const row = Object.fromEntries(data);
    const file = form.elements.photo.files[0];
    row.days = data.getAll("day").join("");
    delete row.day;
    delete row.photo;
    row.available = form.elements.available.checked;
    row.name = row.name.trim();
    row.featured = form.elements.featured.checked;
    act(async () => {
      if (file) row.image_url = await upload(file);
      await run(p ? db.from("products").update(row).eq("id", p.id) : db.from("products").insert(row));
      await show();
    }, "Product saved.");
  };
  return form;
}

let handover = "", finder = "";

function newPassword() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(12)), n => letters[n % letters.length]).join("");
}

async function manage(body) {
  const { error } = await db.functions.invoke("manage-accounts", { body });
  if (!error) return;
  const detail = await error.context?.json?.().catch(() => null);
  throw new Error(detail?.error || "Account service not reachable. Check that the manage-accounts function is deployed.");
}

async function accountsPage() {
  const [list, open, given, shops, sections] = await Promise.all([run(db.from("profiles").select("*").order("name")), orders(), strikes(), stalls(), optional(db.from("sections").select("*").order("name"))]);
  const create = el("form", { className: "panel" },
    el("h2", { textContent: "Create an account" }),
    field("Full name", { name: "name", required: true, maxLength: 40 }),
    field("Student ID (optional)", { name: "student_id", maxLength: 20 }),
    field("Email", { name: "email", type: "email", required: true }),
    el("label", {}, "Role", el("select", { name: "role" }, new Option("Buyer", "buyer"), new Option("Seller", "seller"))),
    el("button", { className: "primary", textContent: "Create account" }));
  create.onsubmit = event => {
    event.preventDefault();
    const row = Object.fromEntries(new FormData(create));
    const password = newPassword();
    act(async () => {
      await manage({ action: "create", ...row, password });
      handover = `Email: ${row.email}\nTemporary password: ${password}`;
      await show();
    }, "Account created. Copy the login details now.");
  };
  const details = handover && el("div", { className: "panel" }, el("h2", { textContent: "Give these to the person" }),
    el("p", { className: "details", textContent: handover }),
    button("Copy", () => navigator.clipboard.writeText(handover).then(() => say("Copied."), () => say("Copy it by hand.")), true),
    button("Done", () => { handover = ""; act(show); }));
  const results = el("div");
  const search = el("input", { type: "search", placeholder: "Find a name or email", ariaLabel: "Find an account", value: finder });
  const accountCard = user => {
    const self = user.id === me.id;
    const role = el("select", { disabled: self }, ["buyer", "seller", "helper", "staff", "admin"].map(r => new Option({ buyer: "Buyer", seller: "Seller (owns a stall)", helper: "Helper (serves one stall)", staff: "School staff (cashier, all stalls)", admin: "Administrator" }[r], r)));
    role.value = user.role;
    const kind = el("select", {}, new Option("Student", "student"), new Option("Teacher", "teacher"));
    kind.value = user.kind || "student";
    const helps = el("select", {}, new Option("None", ""), shops.map(shop => new Option(shop.name, shop.id)));
    helps.value = user.helps_stall || "";
    const active = el("input", { type: "checkbox", checked: user.active, disabled: self });
    const sid = el("input", { value: user.student_id || "", maxLength: 20, disabled: self });
    const sectionPick = el("select", {}, new Option("No section", ""), sections.map(s => new Option(s.name, s.id)));
    sectionPick.value = user.section_id || "";
    const apply = button("Save", () => act(async () => {
      await run(db.from("profiles").update({ role: role.value, active: active.checked, student_id: sid.value.trim(), kind: kind.value, helps_stall: Number(helps.value) || null }).eq("id", user.id));
      if (user.role === "buyer" && (Number(sectionPick.value) || null) !== (user.section_id || null)) await run(db.rpc("assign_section", { uids: [user.id], sid: Number(sectionPick.value) || null }));
      await show();
    }, "Account updated."), true);
        apply.disabled = self;
    const reset = !self && user.role !== "admin" && button("Reset password", () => {
      if (!confirm(`Reset the password for ${user.name}?`)) return;
      const password = newPassword();
      act(async () => {
        await manage({ action: "reset", id: user.id, password });
        handover = `Email: ${user.email}\nTemporary password: ${password}`;
        await show();
        scrollTo(0, 0);
      }, "Password reset.");
    });
    const theirs = open.filter(o => o.buyer_id === user.id).map(o => el("div", { className: "row" },
      el("span", { textContent: `#${o.queue_no} ${labels[o.status]}, ${peso(o.total)}` }),
      button("Remove", () => {
        if (confirm(`Move order #${o.queue_no} to the log? Open orders are cancelled.${o.payment === "unpaid" ? "" : " Check the payment and refund if needed."}`)) act(async () => {
          await run(db.rpc("admin_remove_order", { oid: o.id }));
          await show();
        }, "Order moved to the log.");
      })));
    const erase = !self && user.role !== "admin" && button("Delete account", () => {
      const mine = open.filter(o => o.buyer_id === user.id);
      if (mine.some(o => !["completed", "cancelled"].includes(o.status))) return say("This account has open orders. Complete or remove them first.");
      if (!confirm(`Delete the account of ${user.name} (${user.email})? This cannot be undone.`)) return;
      act(async () => {
        for (const order of mine) await run(db.rpc("admin_remove_order", { oid: order.id }));
        await manage({ action: "delete", id: user.id });
        await show();
      }, "Account deleted.");
    });
    return card(el("h2", { textContent: user.name }), el("p", { textContent: user.email }),
      el("label", {}, "Student ID", sid), el("label", {}, "Role", role), el("label", {}, "Student or teacher", kind), user.role === "buyer" && el("label", {}, "Section", sectionPick), el("label", {}, "Helper at stall", helps), el("label", { className: "check" }, active, "Active"), apply, reset, erase, theirs,
      given.some(k => k.user_id === user.id) && button(`Clear strikes (${given.filter(k => k.user_id === user.id).length})`, () => act(async () => {
        await run(db.from("strikes").delete().eq("user_id", user.id));
        await show();
      }, "Strikes cleared.")));
  };
  const draw = () => {
    finder = search.value;
    const text = finder.trim().toLowerCase();
    results.replaceChildren(grid(shownUsers().map(accountCard), "No matching accounts."));
  };
  const shownUsers = () => {
    const text = finder.trim().toLowerCase();
    return list.filter(u => (u.name + " " + u.email + " " + u.student_id).toLowerCase().includes(text)
      && (!sectionFilter || (sectionFilter === "none" ? !u.section_id && u.role === "buyer" : String(u.section_id) === sectionFilter)));
  };
  const filter = el("select", { ariaLabel: "Show one section", onchange: event => { sectionFilter = event.target.value; draw(); } },
    new Option("All accounts", ""), new Option("Students with no section", "none"), ...sections.map(s => new Option(s.name, s.id)));
  filter.value = sectionFilter;
  const target = el("select", { ariaLabel: "Move to section" }, new Option("No section", ""), sections.map(s => new Option(s.name, s.id)));
  const moveAll = button("Move the students shown to this section", () => {
    const ids = shownUsers().filter(u => u.role === "buyer").map(u => u.id);
    if (!ids.length) return say("No students are shown.");
    const label = target.selectedOptions[0].textContent;
    if (!confirm(`Put ${ids.length} student(s) in ${label}?`)) return;
    act(async () => {
      await run(db.rpc("assign_section", { uids: ids, sid: Number(target.value) || null }));
      await show();
    }, "Sections updated.");
  });
  search.oninput = draw;
  draw();
  return [details, sectionsPanel(sections, list), create, bulkPanel(), el("div", { className: "toolbar" }, search, filter), el("div", { className: "row" }, target, moveAll), results].filter(Boolean);
}

async function overviewPage() {
  const [current, log, shops] = await Promise.all([orders(), orderLog(), stalls()]);
  const everything = current.concat(log.map(o => ({ ...o, order_items: o.items })));
  const sections = managed(shops).flatMap(stall => {
    const list = everything.filter(o => o.stall_id ? o.stall_id === stall.id : o.stall_name === stall.name);
    const done = list.filter(o => o.status === "completed");
    const stats = [
      ["Total orders", list.length],
      ["Open orders", list.filter(o => !["completed", "cancelled"].includes(o.status)).length],
      ["Payments to verify", list.filter(o => o.payment === "submitted" && o.status === "received").length],
      ["Completed sales", peso(done.reduce((sum, o) => sum + Number(o.total), 0))]
    ];
    const sold = {};
    for (const item of done.flatMap(o => o.order_items)) sold[item.name] = (sold[item.name] || 0) + item.qty;
    const popular = Object.entries(sold).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return [el("h2", { textContent: `${stall.name} (Stall ${stall.id})` }),
      grid(stats.map(([name, value]) => card(el("p", { textContent: name }), el("div", { className: "queue", textContent: value }))), ""),
      el("h3", { textContent: "Popular items" }),
      popular.length ? el("ol", {}, popular.map(([name, qty]) => el("li", { textContent: `${name}: ${qty} sold` }))) : el("p", { textContent: "No completed sales yet." })];
  });
  return [reportPanel(), ...(sections.length ? sections : [el("p", { textContent: "No stalls yet." })])];
}

async function settingsPage() {
  const shop = await settings();
  const text = (label, name, max) => field(label, { name, maxLength: max, value: shop[name] });
  const form = el("form", { className: "panel" },
    text("Banner on the Home page", "announcement", 300), text("Shop hours", "hours", 100),
    text("Location", "location", 150), text("Pickup instructions", "pickup", 300),
    field("Break times for pre-orders (24-hour, comma separated)", { name: "pickup_slots", value: shop.pickup_slots, pattern: "(([01]\\d|2[0-3]):[0-5]\\d(,([01]\\d|2[0-3]):[0-5]\\d)*)?" }),
    field("Preparation minutes", { name: "prep_minutes", type: "number", min: "1", max: "240", required: true, value: shop.prep_minutes }),
    el("button", { className: "primary", textContent: "Save settings" }));
  form.onsubmit = event => {
    event.preventDefault();
    const row = Object.fromEntries(new FormData(form));
    act(async () => {
      await run(db.from("settings").update(row).eq("id", 1));
      await show();
    }, "Settings saved.");
  };
  const hours = await hoursForm().catch(error => el("p", { className: "notice", textContent: error.message }));
  const announce = await announcePanel();
  return [announce, form, hours, await filterPanel()];
}

async function discountsPage() {
  const list = await run(db.from("discounts").select("*").order("code"));
  const form = el("form", { className: "panel" },
    field("Code (4 to 20 letters or numbers)", { name: "code", required: true, pattern: "[A-Za-z0-9]{4,20}", maxLength: 20 }),
    field("Percent off", { name: "percent", type: "number", min: "1", max: "90", required: true }),
    field("Last valid day", { name: "expires", type: "date", required: true }),
    el("button", { className: "primary", textContent: "Add discount" }));
  form.onsubmit = event => {
    event.preventDefault();
    const row = Object.fromEntries(new FormData(form));
    row.code = row.code.toUpperCase();
    act(async () => {
      await run(db.from("discounts").insert(row));
      await show();
    }, "Discount added.");
  };
  return [form, grid(list.map(d => card(el("h3", { textContent: d.code }), el("p", { textContent: `${d.percent}% off until ${d.expires}` }),
    button("Delete", () => act(async () => {
      await run(db.from("discounts").delete().eq("code", d.code));
      await show();
    }, "Discount deleted.")))), "No discounts yet.")];
}

const pages = {
  "Home": homePage, "Stalls": stallsPage, "My stall": myStallPage, "Menu": menuPage, "Cart": cartPage, "My orders": ordersPage, "Orders": ordersPage,
  "Products": async () => {
    const [list, all] = await Promise.all([products(), stalls()]);
    const shops = managed(all);
    if (!shops.length) return el("p", { textContent: "No stall is assigned to you yet. Ask the administrator." });
    const own = list.filter(p => shops.some(s => s.id === p.stall_id));
    return [productForm(null, shops), grid(own.map(p => productForm(p)), "No products yet.")];
  },
  "Accounts": accountsPage, "Overview": overviewPage, "Discounts": discountsPage, "Settings": settingsPage, "Logs": logsPage, "Now serving": servingPage, "Password": passwordPage,
  "Alerts": alertsPage, "Terms": termsPage, "Reports": reportsPage, "Account": accountPage
};

$("authForm").onsubmit = event => {
  event.preventDefault();
  const form = event.target;
  const { email, password, fullname } = Object.fromEntries(new FormData(form));
  act(async () => {
    if (signingUp) {
      if (updatedDb && !(await run(db.rpc("text_ok", { input: fullname })))) throw new Error("Please keep it respectful. That name has words that are not allowed here.");
      const data = await run(db.auth.signUp({ email, password, options: { data: { name: fullname.trim() }, emailRedirectTo: location.origin + location.pathname } }));
      if (!data.session) {
        $("switch").click();
        form.elements.password.value = "";
        return "Check your email to confirm your account, then log in.";
      }
    } else {
      await run(db.auth.signInWithPassword({ email, password }));
    }
    form.reset();
    const message = await start();
    if (message) return message;
  });
};

revealable($("authForm").elements.password);

$("termsLink").onclick = () => { $("termsDialog").showModal(); $("termsDialog").scrollTop = 0; };

$("switch").onclick = () => {
  signingUp = !signingUp;
  $("nameField").hidden = !signingUp;
  $("authForm").elements.fullname.required = signingUp;
  $("authForm").elements.password.autocomplete = signingUp ? "new-password" : "current-password";
  $("authTitle").textContent = $("authButton").textContent = signingUp ? "Create account" : "Log in";
  $("switch").textContent = signingUp ? "I already have an account" : "Create an account";
  say("");
};

setInterval(() => {
  const typing = $("app").contains(document.activeElement) && document.activeElement.tagName === "INPUT";
  const filled = [...document.querySelectorAll("input[name=ref], input[name=code]")].some(input => input.value);
  if (me && !busy && !typing && !filled && !document.hidden && ["Orders", "My orders", "Now serving", "Alerts"].includes(view)) show().catch(error => say(error.message));
}, 15000);

setInterval(async () => {
  if (!me) return;
  const list = await unread();
  const latest = Math.max(0, ...list.map(n => n.id));
  if (latest > alerted) {
    alerted = latest;
    say(list.find(n => n.id === latest).body);
    navigator.vibrate?.([200, 100, 200]);
    popUp(list.find(n => n.id === latest).body);
  }
}, 15000);

setInterval(async () => {
  if (!me) return;
  const fresh = await annUnread();
  const latest = Math.max(0, ...fresh.map(a => a.id));
  if (annAlerted < 0) annAlerted = latest;
  if (latest <= annAlerted) return;
  annAlerted = latest;
  const item = fresh.find(a => a.id === latest);
  say("📢 " + item.body);
  navigator.vibrate?.([200, 100, 200]);
  popUp(item.body);
  news = (await unread()).length + fresh.length;
  $("nav").querySelectorAll("button").forEach(link => { if (/^Alerts/.test(link.textContent)) link.textContent = `Alerts (${news})`; });
}, 20000);

addEventListener("offline", () => say("You are offline. Changes will not be saved."));
addEventListener("online", () => { say("Back online."); if (me && !busy) act(show); });
addEventListener("unhandledrejection", () => say("Something went wrong. Refresh the page if it continues."));
addEventListener("error", event => { if (event.message) say("Something went wrong. Refresh the page if it continues."); });

navigator.serviceWorker?.register("sw.js").catch(() => {});

startShopClock();
setupSwipe();

if (!window.supabase) say("Could not load the login service. Check your connection and refresh.");
else if (configured) act(start);
else { $("auth").hidden = false; say("Setup needed: add your Supabase URL and key to config.js."); }

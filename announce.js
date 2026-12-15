"use strict";
const audienceNames = { all: "Everyone", buyers: "Students and buyers", sellers: "Sellers and helpers" };
const annKey = () => "annSeen:" + me.id;

function annSeen() {
  try { return Number(localStorage.getItem(annKey())) || 0; } catch { return 0; }
}

function annMark(id) {
  try { localStorage.setItem(annKey(), String(id)); } catch {}
}

const announcements = () => optional(db.from("announcements").select("*").order("id", { ascending: false }).limit(30));

async function annUnread() {
  const seen = annSeen();
  return (await announcements()).filter(a => a.id > seen);
}

async function announcePanel() {
  const list = await announcements();
  const body = el("textarea", { name: "body", rows: 3, minLength: 3, maxLength: 300, required: true, placeholder: "Example: The canteen closes at 4 PM today. Please pick up your orders early." });
  const count = el("span", { className: "soft small", textContent: "0 / 300" });
  body.oninput = () => { count.textContent = `${body.value.length} / 300`; };
  const audience = el("select", { name: "audience" }, Object.entries(audienceNames).map(([value, text]) => new Option(text, value)));
  const form = el("form", { className: "panel announceBox" },
    el("h2", { textContent: "Send an announcement" }),
    el("p", { className: "soft", textContent: "It appears in everyone's Alerts tab right away and pops up for people who are online." }),
    el("label", {}, "Who should get it?", audience),
    el("label", {}, "Message", body), count,
    el("button", { className: "primary", textContent: "Send announcement" }));
  form.onsubmit = event => {
    event.preventDefault();
    if (!confirm(`Send this to ${audienceNames[audience.value].toLowerCase()}?`)) return;
    act(async () => {
      await run(db.rpc("send_announcement", { body: body.value, audience: audience.value }));
      await show();
    }, "Announcement sent.");
  };
  return el("div", {}, form, list.length > 0 && el("div", { className: "panel" }, el("h3", { textContent: "Recent announcements" }),
    list.slice(0, 8).map(a => el("div", { className: "announceItem notice" },
      el("span", { textContent: `${a.body} (${audienceNames[a.audience]}, ${ago(a.at)})` }),
      button("Delete", () => act(async () => {
        await run(db.rpc("delete_announcement", { aid: a.id }));
        await show();
      }, "Announcement deleted."))))));
}

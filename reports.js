"use strict";
const concernKinds = { stall: "Stall problem", order: "Order problem", person: "Another person", bug: "Website problem", idea: "Idea", other: "Other" };
const concernStatus = { open: "Open", reviewing: "Being reviewed", resolved: "Resolved", dismissed: "Closed" };
let reportFilter = "open";

const myConcerns = () => optional(db.from("concerns").select("*").eq("reporter_id", me.id).order("id", { ascending: false }).limit(20));

function concernForm(shops, draft) {
  const kind = el("select", { name: "kind" }, Object.entries(concernKinds).map(([value, text]) => new Option(text, value)));
  kind.value = draft?.kind || "stall";
  const stall = el("select", { name: "stall" }, new Option("Not about one stall", ""), shops.map(s => new Option(s.name, s.id)));
  stall.value = draft?.stall || "";
  const details = el("textarea", { name: "details", rows: 4, minLength: 10, maxLength: 600, required: true, placeholder: "What happened? Describe it in your own words. Words that are not allowed here are blocked, so describe them instead of typing them." });
  const count = el("span", { className: "soft small", textContent: "0 / 600" });
  details.oninput = () => { count.textContent = `${details.value.length} / 600`; };
  const form = el("form", { className: "panel", id: "reportForm" },
    el("h2", { textContent: "Report a concern" }),
    el("p", { className: "soft", textContent: "Only the administrator and school staff can read your report. You can follow its status below." }),
    el("label", {}, "What is it about?", kind),
    el("label", {}, "Stall (optional)", stall),
    field("Order number (optional)", { name: "order_ref", maxLength: 20 }),
    field("Short title", { name: "subject", required: true, minLength: 3, maxLength: 80 }),
    el("label", {}, "Details", details), count,
    el("button", { className: "primary", textContent: "Send report" }));
  form.onsubmit = event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    act(async () => {
      await run(db.rpc("send_concern", { kind: data.kind, subject: data.subject, details: data.details, stall: Number(data.stall) || null, order_ref: data.order_ref || null }));
      form.reset();
      count.textContent = "0 / 600";
      await show();
    }, "Report sent. The administrator or school staff will review it.");
  };
  if (draft) setTimeout(() => form.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  return form;
}

const repliesKey = () => "repliesSeen:" + me.id;
const replyId = c => `${c.id}:${c.handled_at}`;

function repliesSeen() {
  try { return JSON.parse(localStorage.getItem(repliesKey())) || []; } catch { return []; }
}

function markRepliesSeen(list) {
  try { localStorage.setItem(repliesKey(), JSON.stringify([...new Set([...repliesSeen(), ...list.filter(c => c.reply).map(replyId)])].slice(-200))); } catch {}
}

async function newReplies() {
  const seen = new Set(repliesSeen());
  return (await myConcerns()).filter(c => c.reply && !seen.has(replyId(c)));
}

function myConcernsPanel(list, shops, onlyAnswered) {
  const shown = onlyAnswered ? list.filter(c => c.reply) : list;
  if (!shown.length) return null;
  const names = Object.fromEntries(shops.map(s => [s.id, s.name]));
  const seen = new Set(repliesSeen());
  const panel = el("div", { className: "panel" }, el("h2", { textContent: onlyAnswered ? "Answers to your reports" : "My reports" }),
    shown.slice(0, onlyAnswered ? 5 : 20).map(c => el("div", { className: "notice" },
      el("div", { className: "row" }, el("strong", { textContent: c.subject }), c.reply && !seen.has(replyId(c)) && el("span", { className: "badge", textContent: "New response" })),
      el("p", { className: "soft", textContent: `${concernKinds[c.kind]}${c.stall_id ? " · " + (names[c.stall_id] || "Stall " + c.stall_id) : ""}${c.order_ref ? " · order " + c.order_ref : ""} · ${new Date(c.at).toLocaleDateString("en-PH")} · ${concernStatus[c.status]}` }),
      c.reply ? el("p", { className: "notice replyBox" }, el("strong", { textContent: `${c.handled_name || "School staff"} replied: ` }), c.reply)
        : el("p", { className: "soft", textContent: "No response yet. We will answer here." }))));
  markRepliesSeen(shown);
  return panel;
}

function concernCard(c, names) {
  const handle = (status, ask) => button(ask.label, () => {
    const note = ask.reply ? prompt("Write the response the person will see (required, up to 300 characters)") : "";
    if (note === null) return;
    if (ask.reply && note.trim().length < 3) return say("Please write a short response so the person knows what happened.");
    act(async () => {
      await run(db.rpc("handle_concern", { cid: c.id, new_status: status, note: note || null }));
      await show();
    }, ask.done);
  }, ask.primary);
  const closed = ["resolved", "dismissed"].includes(c.status);
  return card(
    el("div", { className: "row" }, el("span", { className: "badge", textContent: concernKinds[c.kind] }), el("span", { className: "badge " + c.status, textContent: concernStatus[c.status] })),
    el("h3", { textContent: c.subject }),
    el("p", { className: "details", textContent: c.details }),
    el("p", { className: "soft", textContent: [`From ${c.reporter_name}`, c.stall_id && (names[c.stall_id] || "Stall " + c.stall_id), c.order_ref && "order " + c.order_ref, new Date(c.at).toLocaleString("en-PH")].filter(Boolean).join(" · ") }),
    c.reply && el("p", { className: "notice", textContent: `${c.handled_name}: ${c.reply}` }),
    el("div", { className: "actions" },
      c.status === "open" && handle("reviewing", { label: "Start review", done: "Marked as being reviewed." }),
      !closed && handle("resolved", { label: "Resolve", done: "Report resolved.", reply: true, primary: true }),
      !closed && handle("dismissed", { label: "Close without action", done: "Report closed.", reply: true }),
      closed && handle("open", { label: "Reopen", done: "Report reopened." })));
}

async function reportsPage() {
  const [shops, problems] = await Promise.all([stalls(), optional(db.from("reports").select("*").order("at", { ascending: false }))]);
  let concerns = [], missing = "";
  try {
    concerns = await run(db.from("concerns").select("*").order("id", { ascending: false }).limit(200));
  } catch (error) {
    missing = error.message;
  }
  const names = Object.fromEntries(shops.map(s => [s.id, s.name]));
  const shown = concerns.filter(c => reportFilter === "all" || (reportFilter === "open" ? ["open", "reviewing"].includes(c.status) : ["resolved", "dismissed"].includes(c.status)));
  const chips = el("div", { className: "chips" }, [["open", `Open (${concerns.filter(c => ["open", "reviewing"].includes(c.status)).length})`], ["done", "Finished"], ["all", "All"]].map(([id, text]) => {
    const chip = button(text, () => { reportFilter = id; act(show); });
    chip.setAttribute("aria-pressed", String(reportFilter === id));
    return chip;
  }));
  return [
    missing && el("p", { className: "notice", textContent: missing }),
    chips,
    grid(shown.map(c => concernCard(c, names)), "No reports here."),
    problems.length > 0 && el("h2", { textContent: "Order problems" }),
    problems.length > 0 && grid(problems.map(r => card(el("h3", { textContent: r.stall_name }), el("p", { textContent: `From ${r.buyer_name}, order ${r.order_id}` }), el("p", { textContent: r.note }),
      el("div", { className: "actions" },
        answerProblem(r, "resolved", "Resolve", true),
        answerProblem(r, "dismissed", "Close without action")))), "")
  ].filter(Boolean);
}

function answerProblem(r, status, label, primary) {
  return button(label, () => {
    const note = prompt("Write the response the buyer will see (required, up to 300 characters)");
    if (note === null) return;
    if (note.trim().length < 3) return say("Please write a short response so the buyer knows what happened.");
    act(async () => {
      await run(db.rpc("respond_order_problem", { oid: r.order_id, new_status: status, note }));
      await show();
    }, "Response sent to the buyer.");
  }, primary);
}

function reportButton(order) {
  return button("Report a problem", () => {
    const note = prompt("What happened? (at least 10 characters)");
    if (note) act(async () => { await run(db.rpc("report_stall", { oid: order.id, details: note })); }, "Report sent to the administrator.");
  });
}

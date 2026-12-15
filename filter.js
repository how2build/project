"use strict";
async function filterPanel() {
  const words = await optional(db.rpc("list_blocked_words"));
  const word = el("input", { name: "word", required: true, minLength: 2, maxLength: 40, placeholder: "Word or short phrase" });
  const inside = el("input", { type: "checkbox", name: "inside" });
  const form = el("form", { className: "panel" },
    el("h2", { textContent: "Language filter" }),
    el("p", { className: "soft", textContent: "Rude, racist and curse words are already blocked, even with number swaps, spaces, symbols or look-alike letters. Add anything that slips through." }),
    el("label", {}, "Word to block", word),
    el("label", { className: "check" }, inside, "Also block it inside other words (use for long, clearly bad words only)"),
    el("button", { className: "primary", textContent: "Block this word" }));
  form.onsubmit = event => {
    event.preventDefault();
    act(async () => {
      await run(db.rpc("add_blocked_word", { new_word: word.value, is_whole: !inside.checked }));
      await show();
    }, "Word blocked.");
  };
  const list = el("div", { className: "chips" }, words.map(w => button(`${w.word}${w.whole ? "" : " *"} ✕`, () => {
    if (confirm(`Allow "${w.word}" again?`)) act(async () => {
      await run(db.rpc("remove_blocked_word", { old_word: w.word }));
      await show();
    }, "Word allowed again.");
  })));
  const found = el("div");
  const scan = button("Find accounts with rude names", () => act(async () => {
    const rows = await run(db.rpc("flagged_names"));
    found.replaceChildren(...(rows.length ? rows.map(r => el("div", { className: "row notice" },
      el("span", { textContent: `${r.name} (${r.email})` }),
      button("Rename", () => {
        const next = prompt("New name for this account", "Student");
        if (next) act(async () => {
          await run(db.rpc("admin_rename_profile", { uid: r.id, new_name: next }));
          await show();
        }, "Account renamed.");
      }))) : [el("p", { textContent: "No accounts with rude names." })]));
    return "";
  }));
  return el("div", { className: "panel" }, form, scan, found,
    words.length > 0 && el("details", {}, el("summary", { textContent: `Blocked words (${words.length}). * means also blocked inside other words.` }), list));
}

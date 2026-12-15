"use strict";
const school = {
  name: "STI College Lipa",
  address: "C.M. Recto Avenue, Brgy. 6, Lipa City",
  phone: "(043) 756 2407",
  tel: "tel:+63437562407",
  map: "https://www.google.com/maps/search/?api=1&query=STI+College+Lipa"
};
const roleNames = { buyer: "Buyer", seller: "Seller", helper: "Helper", staff: "School staff", admin: "Administrator" };
const TERMS_UPDATED = new Date("2026-12-14T00:00:00+08:00");
let reportDraft = null;

const needsTerms = () => !me.terms_at || new Date(me.terms_at) < TERMS_UPDATED;
const initials = name => (name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();

function avatar(user, size = "") {
  const hue = [...(user.name || "?")].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 360;
  const fallback = () => {
    const node = el("span", { className: `avatar ${size}`, textContent: initials(user.name), ariaHidden: "true" });
    node.style.setProperty("--hue", hue);
    return node;
  };
  if (!user.avatar_url) return fallback();
  const picture = el("img", { className: `avatar ${size}`, src: user.avatar_url, alt: "", loading: "lazy" });
  picture.onerror = () => picture.replaceWith(fallback());
  return picture;
}

function revealable(input) {
  const anchor = document.createComment("");
  if (input.parentNode) input.before(anchor);
  const wrap = el("span", { className: "pw" });
  const toggle = el("button", { type: "button", className: "reveal", textContent: "Show", ariaLabel: "Show password", ariaPressed: "false" });
  toggle.onclick = () => {
    const showing = input.type === "password";
    input.type = showing ? "text" : "password";
    toggle.textContent = showing ? "Hide" : "Show";
    toggle.ariaLabel = showing ? "Hide password" : "Show password";
    toggle.ariaPressed = String(showing);
  };
  wrap.append(input, toggle);
  if (anchor.parentNode) anchor.replaceWith(wrap);
  return wrap;
}

const passwordInput = (label, name) => el("label", {}, label, revealable(el("input", { name, type: "password", minLength: 10, maxLength: 72, required: true, autocomplete: "new-password" })));

function passwordForm(afterSave) {
  const form = el("form", { className: "panel" },
    el("h2", { textContent: "Change password" }),
    el("p", { className: "soft", textContent: me.mustChange ? "Your password was set by the administrator. Choose your own to continue." : "Use at least 10 characters. A short sentence is easy to remember and hard to guess." }),
    passwordInput("New password (10 characters or more)", "password"),
    passwordInput("Type it again", "again"),
    el("button", { className: "primary", textContent: "Save password" }));
  form.onsubmit = event => {
    event.preventDefault();
    const { password, again } = Object.fromEntries(new FormData(form));
    if (password !== again) return say("The two passwords do not match.");
    act(async () => {
      await run(db.auth.updateUser({ password, data: { must_change: false } }));
      await optional(db.rpc("log_self", { kind: "password" }));
      me.mustChange = false;
      form.reset();
      await afterSave();
    }, "Password changed.");
  };
  return form;
}

function passwordPage() {
  return passwordForm(async () => {
    view = needsTerms() ? "Terms" : tabs[me.role][0];
    await show();
  });
}

function avatarPath(url) {
  const path = (url || "").split("/avatars/")[1];
  return path && path.startsWith(me.id + "/") ? path : "";
}

async function changeAvatar(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPG, PNG or WebP photo.");
  const blob = await resizeImage(file, 256, true, 0.85);
  const path = `${me.id}/${crypto.randomUUID()}.jpg`;
  try {
    await run(db.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" }));
  } catch (error) {
    throw new Error(/row-level security|violates/i.test(error.message) ? "Photo upload was blocked. Run december-update.sql in the Supabase SQL Editor, then try again." : "Photo upload failed: " + error.message);
  }
  const url = db.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  try {
    await run(db.rpc("set_my_profile", { new_avatar: url }));
  } catch (error) {
    await db.storage.from("avatars").remove([path]).catch(() => {});
    throw new Error("Saving the photo failed: " + error.message);
  }
  const old = avatarPath(me.avatar_url);
  me.avatar_url = url;
  if (old) await db.storage.from("avatars").remove([old]).catch(() => {});
}

function profilePanel(section) {
  const pick = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
  pick.onchange = () => {
    const file = pick.files[0];
    pick.value = "";
    if (file) act(async () => { await changeAvatar(file); await show(); }, "Profile photo updated.");
  };
  const name = el("input", { name: "name", value: me.name || "", minLength: 2, maxLength: 40, required: true, autocomplete: "name" });
  const form = el("form", { className: "panel" },
    el("div", { className: "profileTop" }, avatar(me, "big"),
      el("div", {}, el("h2", { textContent: me.name }), el("p", { className: "soft", textContent: me.email }),
        el("span", { className: "badge", textContent: roleNames[me.role] || me.role }), section && el("span", { className: "badge", textContent: "Section " + section }))),
    el("div", { className: "row" }, button("Change photo", () => pick.click(), true),
      me.avatar_url && button("Remove photo", () => act(async () => {
        const old = avatarPath(me.avatar_url);
        await run(db.rpc("set_my_profile", { remove_avatar: true }));
        me.avatar_url = null;
        if (old) await db.storage.from("avatars").remove([old]).catch(() => {});
        await show();
      }, "Profile photo removed.")), pick),
    el("p", { className: "soft", textContent: "Photos are cropped to a small square. Use a clear photo of yourself, or a plain picture. No offensive or copied images." }),
    el("label", {}, "Display name", name),
    me.student_id && el("p", { className: "soft", textContent: "Student ID: " + me.student_id }),
    el("button", { className: "primary", textContent: "Save name" }));
  form.onsubmit = event => {
    event.preventDefault();
    act(async () => {
      await run(db.rpc("set_my_profile", { new_name: name.value }));
      me.name = name.value.trim().replace(/\s+/g, " ");
      await show();
    }, "Name saved.");
  };
  return form;
}

function appearancePanel() {
  const isOn = (kind, id) => kind === "wall" ? look.wall === id : kind === "line" ? look.line === id : kind === "theme" ? look.theme === id : kind === "deco" ? look.deco === id : look.mode === id;
  const sample = (kind, id, name) => {
    const tile = el("button", { type: "button", className: "tile " + kind, ariaPressed: String(isOn(kind, id)) },
      el("span", { className: kind === "line" ? "lineSample" : "swatch" }), el("span", { textContent: name }));
    tile.dataset.id = id;
    const swatch = tile.firstChild;
    if (kind === "wall") {
      const size = wallpapers.find(w => w.id === id)?.tile;
      const chosen = wallpapers.find(w => w.id === id);
      swatch.style.background = id === "color" ? look.color : id === "photo" || id === "gif" ? "var(--tint)" : wallpaperImage(id) === "none" ? "var(--card)" : wallpaperImage(id);
      if (chosen?.size) {
        swatch.style.backgroundSize = "40px 40px,cover";
        swatch.style.backgroundRepeat = chosen.repeat;
      } else if (size) swatch.style.backgroundSize = size === "130px" ? "40px" : size;
      if (id === "gif") swatch.textContent = "GIF";
    } else if (kind === "theme") {
      const [, , navy, blue, gold] = themes.find(t => t[0] === id);
      swatch.style.background = `linear-gradient(90deg,${navy} 0 34%,${blue} 34% 67%,${gold} 67%)`;
    } else if (kind === "deco") {
      swatch.textContent = { none: "–", snow: "❄️", xmas: "🎄", food: "🍔", sparkle: "✨", petals: "🌸" }[id];
      swatch.style.background = "var(--tint)";
      swatch.style.textAlign = "center";
    } else if (kind === "mode") {
      swatch.style.background = id === "dark" ? "#141d33" : id === "light" ? "#ffffff" : "linear-gradient(90deg,#ffffff 50%,#141d33 50%)";
    } else swatch.dataset.line = id;
    return tile;
  };
  const mark = (kind, id) => document.querySelectorAll(`.tile.${kind}`).forEach(tile => tile.setAttribute("aria-pressed", String(tile.dataset.id === id)));
  const themeTiles = el("div", { className: "tiles tiny" }, themes.map(([id, name]) => {
    const tile = sample("theme", id, name);
    tile.onclick = () => { setLook({ theme: id }); mark("theme", id); };
    return tile;
  }));
  const modeTiles = el("div", { className: "tiles tiny" }, modes.map(([id, name]) => {
    const tile = sample("mode", id, name);
    tile.onclick = () => { setLook({ mode: id }); mark("mode", id); };
    return tile;
  }));
  const walls = el("div", { className: "tiles tiny" }, wallpapers.map(w => {
    const tile = sample("wall", w.id, w.name);
    tile.onclick = () => { setLook({ wall: w.id }); mark("wall", w.id); extras(); };
    return tile;
  }));
  const decoTiles = el("div", { className: "tiles tiny" }, decorations.map(([id, name]) => {
    const tile = sample("deco", id, name);
    tile.onclick = () => { setLook({ deco: id }); mark("deco", id); };
    return tile;
  }));
  const presetRow = el("div", { className: "presets" }, presets.map(([name, change]) => button(name, () => {
    setLook(change);
    act(show);
  })));
  const gifFile = el("input", { type: "file", accept: "image/gif" });
  gifFile.onchange = () => {
    const file = gifFile.files[0];
    if (!file) return;
    if (file.type !== "image/gif") return say("Choose a GIF file.");
    if (file.size > 900000) return say("That GIF is too big for this device to remember. Use one under 900 KB, or paste a link instead.");
    blobToDataUrl(file).then(data => { setLook({ gif: data, wall: "gif" }); mark("wall", "gif"); extras(); });
  };
  const gifLink = el("input", { type: "url", placeholder: "https://… link ending in .gif", maxLength: 400, ariaLabel: "GIF link" });
  const useLink = button("Use this link", () => {
    if (!/^https:\/\/[^\s"'()<>\\]+$/.test(gifLink.value.trim())) return say("Paste a full https link to a GIF.");
    setLook({ gif: gifLink.value.trim(), wall: "gif" });
    mark("wall", "gif");
    say("GIF set. If it does not show, the website blocked it. Upload the file instead.");
  });
  const extra = el("div", { className: "more" });
  const strength = el("input", { type: "range", min: 10, max: 100, value: look.strength, ariaLabel: "Background strength" });
  strength.oninput = () => setLook({ strength: Number(strength.value) });
  const color = el("input", { type: "color", value: look.color, ariaLabel: "Background color" });
  color.oninput = () => setLook({ color: color.value });
  const photo = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp" });
  photo.onchange = () => {
    const file = photo.files[0];
    if (!file) return;
    resizeImage(file, 1280, false, 0.6).then(blobToDataUrl).then(data => { setLook({ photo: data, wall: "photo" }); mark("wall", "photo"); extras(); })
      .catch(error => say(error.message));
  };
  function extras() {
    extra.replaceChildren(...[
      look.wall === "color" && el("label", {}, "Pick a color", color),
      look.wall === "photo" && el("label", {}, "Choose a photo from this device", photo),
      look.wall === "photo" && el("p", { className: "soft", textContent: "Your photo stays on this device. It is never uploaded." }),
      look.wall === "gif" && el("label", {}, "Upload a GIF from this device (under 900 KB)", gifFile),
      look.wall === "gif" && el("label", {}, "Or paste a link to a GIF", gifLink),
      look.wall === "gif" && useLink,
      look.wall === "gif" && el("p", { className: "soft", textContent: "Only use GIFs you are allowed to use. Stays on this device." }),
      look.wall !== "plain" && el("label", {}, "Background strength", strength),
      look.wall === "pills" && el("p", { className: "soft", textContent: "Pill art: Little Pills, via Tenor. Animation pauses if your device asks for reduced motion." })].filter(Boolean));
  }
  extras();
  const lines = el("div", { className: "tiles tiny" }, headerLines.map(([id, name]) => {
    const tile = sample("line", id, name);
    tile.onclick = () => { setLook({ line: id }); mark("line", id); };
    return tile;
  }));
  const accentRow = el("div", { className: "row" }, accents.map(([value, name]) => {
    const dot = button(name, () => { setLook({ accent: value }); accentRow.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === dot))); });
    dot.setAttribute("aria-pressed", String(look.accent === value));
    dot.className = "accentDot";
    dot.style.setProperty("--dot", value);
    return dot;
  }));
  return el("div", { className: "panel" }, el("h2", { textContent: "Look and feel" }),
    el("p", { className: "soft", textContent: "Saved on this device only. Other people keep their own look." }),
    el("h3", { textContent: "Quick looks" }), presetRow,
    el("h3", { textContent: "Theme colors" }), themeTiles, el("h3", { textContent: "Light or dark" }), modeTiles,
    el("h3", { textContent: "Background" }), walls, extra,
    el("h3", { textContent: "Floating decorations" }), decoTiles,
    el("p", { className: "soft", textContent: "Decorations pause if your device asks for reduced motion." }),
    el("h3", { textContent: "Header line" }), lines, el("h3", { textContent: "Line color" }), accentRow,
    button("Reset my look", () => { setLook({ ...defaultLook }); act(show); }));
}

async function accountPage() {
  const [shops, mine, mineStrikes, sectionRows] = await Promise.all([stalls(), myConcerns(), me.role === "buyer" ? strikes() : [], me.section_id ? optional(db.from("sections").select("name").eq("id", me.section_id)) : []]);
  const draft = reportDraft;
  reportDraft = null;
  return el("div", { className: "accountGrid" },
    profilePanel(sectionRows[0]?.name),
    me.mustChange ? null : passwordForm(async () => { await show(); }),
    appearancePanel(),
    mineStrikes.length > 0 && el("p", { className: "notice", textContent: `You have ${mineStrikes.length} of 3 strikes in the last 30 days.` }),
    concernForm(shops, draft),
    myConcernsPanel(mine, shops),
    aboutPanel(),
    el("div", { className: "panel" }, el("h2", { textContent: "Session" }), button("Log out", logout)));
}

function aboutPanel() {
  return el("div", { className: "panel" }, el("h2", { textContent: school.name }),
    el("p", {}, school.address, el("br"), el("a", { href: school.tel, textContent: school.phone })),
    el("a", { href: school.map, target: "_blank", rel: "noopener noreferrer", textContent: "Open in Maps" }),
    button("Terms of Service and Privacy", () => { $("termsDialog").showModal(); $("termsDialog").scrollTop = 0; }));
}

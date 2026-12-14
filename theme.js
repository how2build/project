"use strict";
const LOOK_KEY = "look";
const PILLS_REMOTE = "https://media.tenor.com/pQYJvsZXfFsAAAAj/little-pills.gif";
const pattern = (svg, tile) => ({ image: `url("data:image/svg+xml,${svg}")`, tile });
const gray = "%238a8fa8";
const wallpapers = [
  { id: "pills", name: "Pill pals", tile: "130px" },
  { id: "plain", name: "Plain" },
  { id: "sunrise", name: "Sunrise", image: "linear-gradient(160deg,#ffe3c2,#ffc9d8 55%,#e3d3ff)" },
  { id: "peach", name: "Peach", image: "linear-gradient(160deg,#fff1e6,#ffd2b8 60%,#ffb4a2)" },
  { id: "lemon", name: "Lemon", image: "linear-gradient(160deg,#fffbd6,#fff0a3 60%,#ffe08a)" },
  { id: "mint", name: "Mint", image: "linear-gradient(160deg,#d6f5e8,#bfe8f2 60%,#e6f7c9)" },
  { id: "sky", name: "Sky", image: "linear-gradient(160deg,#e3f2ff,#b9dcff 60%,#d7c9ff)" },
  { id: "lavender", name: "Lavender", image: "linear-gradient(160deg,#f1e8ff,#dccaff 60%,#ffd3ec)" },
  { id: "rose", name: "Rose", image: "linear-gradient(160deg,#ffe9f0,#ffc2d6 60%,#ffd9b8)" },
  { id: "aurora", name: "Aurora", image: "linear-gradient(135deg,#0f2f4f,#1c7c7d 45%,#7be0a8 75%,#d9f99d)" },
  { id: "dusk", name: "Dusk", image: "linear-gradient(160deg,#3b2a5a,#7a3b6e 60%,#d2693f)" },
  { id: "night", name: "Night sky", image: "linear-gradient(160deg,#0b1026,#1b2a5c 60%,#3a2a6b)" },
  { id: "dots", name: "Dots", ...pattern(`%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Ccircle cx='12' cy='12' r='2.2' fill='${gray}'/%3E%3C/svg%3E`, "24px") },
  { id: "grid", name: "Grid", ...pattern(`%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28'%3E%3Cpath d='M28 0H0V28' fill='none' stroke='${gray}' stroke-width='1'/%3E%3C/svg%3E`, "28px") },
  { id: "stripes", name: "Stripes", ...pattern(`%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Cpath d='M-5 5L5 -5M0 20L20 0M15 25L25 15' stroke='${gray}' stroke-width='2'/%3E%3C/svg%3E`, "20px") },
  { id: "waves", name: "Ripples", ...pattern(`%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='20'%3E%3Cpath d='M0 10Q15 0 30 10T60 10' fill='none' stroke='${gray}' stroke-width='2'/%3E%3C/svg%3E`, "60px 20px") },
  { id: "confetti", name: "Confetti", ...pattern("%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='90'%3E%3Ccircle cx='12' cy='14' r='4' fill='%23ff7a59'/%3E%3Crect x='56' y='10' width='9' height='9' rx='2' fill='%23ffc53d' transform='rotate(25 60 14)'/%3E%3Ccircle cx='74' cy='52' r='3.5' fill='%233fd0a8'/%3E%3Crect x='24' y='58' width='10' height='6' rx='2' fill='%237fa4ff' transform='rotate(-30 29 61)'/%3E%3Ccircle cx='46' cy='80' r='3' fill='%23c084fc'/%3E%3C/svg%3E", "90px") },
  { id: "color", name: "My color" },
  { id: "photo", name: "My photo" }
];
const themes = [
  ["sunny", "Sunny", "#0f4c45", "#c93a17", "#ffc53d"],
  ["ocean", "Ocean", "#0b4f7a", "#1d6fd1", "#ffd166"],
  ["berry", "Berry", "#6b1747", "#c2185b", "#ffc2d4"],
  ["forest", "Forest", "#234d2b", "#2f7d32", "#f2c94c"],
  ["grape", "Grape", "#3b2278", "#6d3fd0", "#ffd54a"],
  ["mono", "Mono", "#222222", "#444444", "#bdbdbd"]
];
const modes = [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]];
const headerLines = [["scallop", "Scallops"], ["wave", "Waves"], ["zigzag", "Zigzag"], ["dots", "Dots"], ["dash", "Dashes"], ["none", "None"]];
const accents = [["#c93a17", "Coral"], ["#ffc53d", "Gold"], ["#3fd0a8", "Mint"], ["#ffffff", "White"]];
const defaultLook = { wall: "pills", color: "#ffd9a8", strength: 40, line: "scallop", accent: "#c93a17", theme: "sunny", mode: "auto", photo: "" };
let pillsSource = "assets/pills.gif";
let look = readLook();

function readLook() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOOK_KEY)) || {};
    return {
      wall: wallpapers.some(w => w.id === saved.wall) ? saved.wall : defaultLook.wall,
      color: /^#[0-9a-f]{6}$/i.test(saved.color) ? saved.color : defaultLook.color,
      strength: Math.min(100, Math.max(10, Number(saved.strength) || defaultLook.strength)),
      line: headerLines.some(([id]) => id === saved.line) ? saved.line : defaultLook.line,
      accent: accents.some(([value]) => value === saved.accent) ? saved.accent : defaultLook.accent,
      theme: themes.some(([id]) => id === saved.theme) ? saved.theme : defaultLook.theme,
      mode: modes.some(([id]) => id === saved.mode) ? saved.mode : defaultLook.mode,
      photo: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(saved.photo || "") ? saved.photo : ""
    };
  } catch {
    return { ...defaultLook };
  }
}

function wallpaperImage(id) {
  if (id === "pills") return `url("${pillsSource}")`;
  if (id === "color") return `linear-gradient(${look.color},${look.color})`;
  if (id === "photo") return look.photo ? `url("${look.photo}")` : "none";
  return wallpapers.find(w => w.id === id)?.image || "none";
}

function applyLook() {
  const root = document.documentElement;
  const tile = wallpapers.find(w => w.id === look.wall)?.tile;
  root.style.setProperty("--wall-image", wallpaperImage(look.wall));
  root.style.setProperty("--wall-size", tile || "cover");
  root.style.setProperty("--wall-repeat", tile ? "repeat" : "no-repeat");
  root.style.setProperty("--wall-opacity", look.wall === "plain" ? "0" : String(look.strength / 100));
  root.style.setProperty("--line-color", look.accent);
  root.dataset.wall = look.wall;
  root.dataset.line = look.line;
  root.dataset.theme = look.theme;
  root.dataset.mode = look.mode;
}

function setLook(change) {
  look = { ...look, ...change };
  applyLook();
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    say("This device could not remember your look. Try a smaller photo.");
  }
}

async function resizeImage(file, side, square, quality) {
  if (file.size > 12582912) throw new Error("That photo is too large. Choose one under 12 MB.");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That photo could not be read. Use a JPG, PNG or WebP image.");
  }
  const scale = square ? side / Math.min(bitmap.width, bitmap.height) : Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const drawWidth = bitmap.width * scale, drawHeight = bitmap.height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = square ? side : Math.round(drawWidth);
  canvas.height = square ? side : Math.round(drawHeight);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, (canvas.width - drawWidth) / 2, (canvas.height - drawHeight) / 2, drawWidth, drawHeight);
  bitmap.close?.();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("That photo could not be saved.")), "image/jpeg", quality));
}

const blobToDataUrl = blob => new Promise(resolve => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.readAsDataURL(blob);
});

applyLook();
const probe = new Image();
probe.onerror = () => { pillsSource = PILLS_REMOTE; applyLook(); };
probe.src = pillsSource;

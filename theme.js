"use strict";
const LOOK_KEY = "look";
const PILLS_REMOTE = "https://media.tenor.com/pQYJvsZXfFsAAAAj/little-pills.gif";
const pattern = (svg, tile) => ({ image: `url("data:image/svg+xml,${svg}")`, tile });
const gray = "%238a8fa8";
const flake = (x, y, r, fill) => `%3Cg transform='translate(${x} ${y})' stroke='${fill}' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M0 -${r}V${r}M-${r} 0H${r}M-${r * .7} -${r * .7}L${r * .7} ${r * .7}M-${r * .7} ${r * .7}L${r * .7} -${r * .7}'/%3E%3C/g%3E`;
const svgTile = (w, h, body) => `%3Csvg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'%3E${body}%3C/svg%3E`;
const flakes = svgTile(90, 90, flake(15, 18, 7, "%23ffffff") + flake(62, 40, 5, "%23dfeaff") + flake(30, 70, 6, "%23ffffff") + flake(78, 80, 4, "%23dfeaff"));
const flakesGold = svgTile(110, 110, flake(20, 22, 7, "%23ffd54a") + flake(78, 46, 5, "%23ffffff") + flake(40, 88, 6, "%23ffffff") + flake(96, 98, 4, "%23ffd54a"));
const tree = (x, y, size) => `%3Cg transform='translate(${x} ${y}) scale(${size})'%3E%3Cpath d='M0 -22L12 -4H5L15 10H-15L-5 -4H-12Z' fill='%232f7d32'/%3E%3Crect x='-2.5' y='10' width='5' height='7' fill='%238a5a3c'/%3E%3Ccircle cx='0' cy='-23' r='2.5' fill='%23ffc53d'/%3E%3C/g%3E`;
const trees = svgTile(70, 80, tree(18, 26, 1) + tree(52, 62, .8));
const stars = svgTile(120, 120, `%3Cpath d='M20 14l2.5 6.2 6.5.5-5 4.3 1.6 6.4-5.6-3.5-5.6 3.5 1.6-6.4-5-4.3 6.5-.5z' fill='%23ffd54a'/%3E%3Ccircle cx='80' cy='30' r='2' fill='%23ffffff'/%3E%3Ccircle cx='100' cy='88' r='1.6' fill='%23ffd54a'/%3E%3Ccircle cx='46' cy='96' r='2.2' fill='%23ffffff'/%3E%3Ccircle cx='70' cy='64' r='1.4' fill='%23ffffff'/%3E`);
const emojiTile = (a, b, c) => svgTile(150, 150, `%3Ctext x='14' y='42' font-size='30'%3E${a}%3C/text%3E%3Ctext x='88' y='86' font-size='30'%3E${b}%3C/text%3E%3Ctext x='24' y='132' font-size='30'%3E${c}%3C/text%3E`);
const snacks = emojiTile("%F0%9F%8D%94", "%F0%9F%8D%9F", "%F0%9F%A5%A4");
const petals = svgTile(110, 110, `%3Ccircle cx='20' cy='24' r='5' fill='%23ffb3cd'/%3E%3Ccircle cx='72' cy='52' r='4' fill='%23ff8fb8'/%3E%3Ccircle cx='38' cy='88' r='4.5' fill='%23ffc9dc'/%3E%3Ccircle cx='96' cy='96' r='3.5' fill='%23ff8fb8'/%3E`);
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
  { id: "snowy", name: "Snowfall", image: `url("data:image/svg+xml,${flakes}"),linear-gradient(160deg,#0b1d3a,#1a3b6b 60%,#2b4f86)`, size: "90px 90px,cover", repeat: "repeat,no-repeat" },
  { id: "candy", name: "Candy cane", ...pattern("%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23fff7f5'/%3E%3Cpath d='M-10 10L10 -10M-10 30L30 -10M0 50L50 0M20 50L50 20M40 50L50 40' stroke='%23d63a3a' stroke-width='10'/%3E%3C/svg%3E", "40px") },
  { id: "trees", name: "Pine trees", image: `url("data:image/svg+xml,${trees}"),linear-gradient(160deg,#e6f4ea,#c9e8d2)`, size: "70px 80px,cover", repeat: "repeat,no-repeat" },
  { id: "cozy", name: "Cozy red", image: `url("data:image/svg+xml,${flakesGold}"),linear-gradient(160deg,#7a1620,#b3262e 60%,#8e1b1b)`, size: "110px 110px,cover", repeat: "repeat,no-repeat" },
  { id: "starry", name: "Starry", image: `url("data:image/svg+xml,${stars}"),linear-gradient(160deg,#10163a,#262d6b)`, size: "120px 120px,cover", repeat: "repeat,no-repeat" },
  { id: "snacks", name: "Snack time", image: `url("data:image/svg+xml,${snacks}"),linear-gradient(160deg,#fff3d6,#ffe3b0)`, size: "150px 150px,cover", repeat: "repeat,no-repeat" },
  { id: "petals", name: "Sakura", image: `url("data:image/svg+xml,${petals}"),linear-gradient(160deg,#fff0f5,#ffd9e6)`, size: "110px 110px,cover", repeat: "repeat,no-repeat" },
  { id: "color", name: "My color" },
  { id: "photo", name: "My photo" },
  { id: "gif", name: "My GIF" }
];
const themes = [
  ["sunny", "Sunny", "#0f4c45", "#c93a17", "#ffc53d"],
  ["ocean", "Ocean", "#0b4f7a", "#1d6fd1", "#ffd166"],
  ["berry", "Berry", "#6b1747", "#c2185b", "#ffc2d4"],
  ["forest", "Forest", "#234d2b", "#2f7d32", "#f2c94c"],
  ["grape", "Grape", "#3b2278", "#6d3fd0", "#ffd54a"],
  ["mono", "Mono", "#222222", "#444444", "#bdbdbd"],
  ["christmas", "Christmas", "#8e1b1b", "#1f7a3d", "#ffd54a"],
  ["sakura", "Sakura", "#b04a73", "#e0689a", "#ffe3ec"],
  ["sunset", "Sunset", "#a8441a", "#e8703a", "#ffd27a"],
  ["coffee", "Coffee", "#4a3226", "#8a5a3c", "#f0d9b5"],
  ["midnight", "Midnight", "#12163a", "#4b5ad6", "#9fb0ff"]
];
const decorations = [["none", "None"], ["snow", "Snowfall"], ["xmas", "Christmas"], ["food", "Snacks"], ["sparkle", "Sparkles"], ["petals", "Petals"]];
const presets = [
  ["🎄 Christmas", { theme: "christmas", wall: "snowy", line: "lights", deco: "snow", strength: 70, accent: "#ffd54a" }],
  ["🍔 Snack time", { theme: "sunny", wall: "snacks", line: "scallop", deco: "food", strength: 45, accent: "#c93a17" }],
  ["🌸 Sakura", { theme: "sakura", wall: "petals", line: "wave", deco: "petals", strength: 60, accent: "#ffffff" }],
  ["🌙 Night owl", { theme: "midnight", wall: "starry", line: "stars", deco: "sparkle", strength: 70, accent: "#ffd54a" }],
  ["💊 Classic", { theme: "sunny", wall: "pills", line: "scallop", deco: "none", strength: 40, accent: "#c93a17" }]
];
const modes = [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]];
const headerLines = [["scallop", "Scallops"], ["wave", "Waves"], ["zigzag", "Zigzag"], ["dots", "Dots"], ["dash", "Dashes"], ["lights", "Christmas lights"], ["candy", "Candy cane"], ["stars", "Stars"], ["none", "None"]];
const accents = [["#c93a17", "Coral"], ["#ffc53d", "Gold"], ["#3fd0a8", "Mint"], ["#ffffff", "White"]];
const december = new Date().getMonth() === 11;
const defaultLook = december
  ? { wall: "snowy", color: "#ffd9a8", strength: 70, line: "lights", accent: "#ffd54a", theme: "christmas", mode: "auto", photo: "", gif: "", deco: "snow" }
  : { wall: "pills", color: "#ffd9a8", strength: 40, line: "scallop", accent: "#c93a17", theme: "sunny", mode: "auto", photo: "", gif: "", deco: "none" };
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
      photo: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(saved.photo || "") ? saved.photo : "",
      gif: /^(data:image\/gif;base64,[A-Za-z0-9+/=]+|https:\/\/[^\s"'()<>\\]+)$/.test(saved.gif || "") ? saved.gif : "",
      deco: decorations.some(([id]) => id === saved.deco) ? saved.deco : defaultLook.deco
    };
  } catch {
    return { ...defaultLook };
  }
}

function wallpaperImage(id) {
  if (id === "pills") return `url("${pillsSource}")`;
  if (id === "color") return `linear-gradient(${look.color},${look.color})`;
  if (id === "photo") return look.photo ? `url("${look.photo}")` : "none";
  if (id === "gif") return look.gif ? `url("${look.gif}")` : "none";
  return wallpapers.find(w => w.id === id)?.image || "none";
}

function applyLook() {
  const root = document.documentElement;
  const chosen = wallpapers.find(w => w.id === look.wall);
  const tile = chosen?.tile;
  root.style.setProperty("--wall-image", wallpaperImage(look.wall));
  root.style.setProperty("--wall-size", chosen?.size || tile || "cover");
  root.style.setProperty("--wall-repeat", chosen?.repeat || (tile ? "repeat" : "no-repeat"));
  root.style.setProperty("--wall-opacity", look.wall === "plain" ? "0" : String(look.strength / 100));
  root.style.setProperty("--line-color", look.accent);
  root.dataset.wall = look.wall;
  root.dataset.line = look.line;
  root.dataset.theme = look.theme;
  root.dataset.mode = look.mode;
  root.dataset.deco = look.deco;
  if (typeof applyDecor === "function") applyDecor();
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

function seasonLine() {
  const now = new Date((typeof syncedNow === "function" ? syncedNow() : Date.now()) + 8 * 3600000);
  if (now.getUTCMonth() !== 11) return "";
  const day = now.getUTCDate();
  if (day < 25) return `🎄 ${25 - day} ${25 - day === 1 ? "day" : "days"} to Christmas`;
  if (day === 25) return "🎄 Merry Christmas!";
  return "🎆 Happy New Year soon!";
}

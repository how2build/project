"use strict";
const LOOK_KEY = "look";
const PILLS_REMOTE = "https://media.tenor.com/pQYJvsZXfFsAAAAj/little-pills.gif";
const wallpapers = [
  { id: "pills", name: "Pill pals" },
  { id: "plain", name: "Plain" },
  { id: "sunrise", name: "Sunrise", image: "linear-gradient(160deg,#ffe3c2,#ffc9d8 55%,#e3d3ff)" },
  { id: "mint", name: "Mint", image: "linear-gradient(160deg,#d6f5e8,#bfe8f2 60%,#e6f7c9)" },
  { id: "dusk", name: "Dusk", image: "linear-gradient(160deg,#3b2a5a,#7a3b6e 60%,#d2693f)" },
  { id: "color", name: "My color" },
  { id: "photo", name: "My photo" }
];
const headerLines = [["scallop", "Scallops"], ["wave", "Waves"], ["zigzag", "Zigzag"], ["dots", "Dots"], ["dash", "Dashes"], ["none", "None"]];
const accents = [["#c93a17", "Coral"], ["#ffc53d", "Gold"], ["#3fd0a8", "Mint"], ["#ffffff", "White"]];
const defaultLook = { wall: "pills", color: "#ffd9a8", strength: 40, line: "scallop", accent: "#c93a17", photo: "" };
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
  const pills = look.wall === "pills";
  root.style.setProperty("--wall-image", wallpaperImage(look.wall));
  root.style.setProperty("--wall-size", pills ? "130px" : "cover");
  root.style.setProperty("--wall-repeat", pills ? "repeat" : "no-repeat");
  root.style.setProperty("--wall-opacity", look.wall === "plain" ? "0" : String(look.strength / 100));
  root.style.setProperty("--line-color", look.accent);
  root.dataset.wall = look.wall;
  root.dataset.line = look.line;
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

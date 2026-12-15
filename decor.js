"use strict";
const floaterSets = {
  xmas: ["🎄", "🎁", "⭐", "❄️", "🎅", "🔔", "🍪"],
  food: ["🍔", "🍟", "🍕", "🥤", "🍩", "🌭", "🍙"],
  sparkle: ["✨", "⭐", "🌟", "💫"],
  petals: ["🌸", "🌺", "🌷", "🍃"]
};
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let snowFrame = 0;
let snowResize = null;

function decorLayer() {
  let layer = document.getElementById("decor");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "decor";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
  }
  return layer;
}

function stopDecor() {
  cancelAnimationFrame(snowFrame);
  snowFrame = 0;
  if (snowResize) removeEventListener("resize", snowResize);
  snowResize = null;
  document.getElementById("decor")?.replaceChildren();
}

function startSnow(layer) {
  const canvas = document.createElement("canvas");
  layer.append(canvas);
  const context = canvas.getContext("2d");
  let flakes = [];
  const fit = () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const count = Math.min(110, Math.round(innerWidth / 14));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: 1.5 + Math.random() * 3.2, speed: 0.5 + Math.random() * 1.2, drift: Math.random() * Math.PI * 2
    }));
  };
  snowResize = fit;
  addEventListener("resize", fit);
  fit();
  const draw = () => {
    snowFrame = requestAnimationFrame(draw);
    if (document.hidden) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(255,255,255,.95)";
    context.strokeStyle = "rgba(110,140,190,.45)";
    context.lineWidth = 1;
    for (const flake of flakes) {
      flake.y += flake.speed;
      flake.drift += 0.02;
      flake.x += Math.sin(flake.drift) * 0.6;
      if (flake.y > canvas.height + 6) { flake.y = -6; flake.x = Math.random() * canvas.width; }
      context.beginPath();
      context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
  };
  draw();
}

function startFloaters(layer, set) {
  const count = innerWidth < 640 ? 9 : 16;
  for (let i = 0; i < count; i++) {
    const item = document.createElement("span");
    item.className = "floater";
    item.textContent = set[i % set.length];
    item.style.setProperty("--x", `${Math.round(Math.random() * 96)}%`);
    item.style.setProperty("--size", `${18 + Math.round(Math.random() * 18)}px`);
    item.style.setProperty("--dur", `${14 + Math.round(Math.random() * 14)}s`);
    item.style.setProperty("--delay", `-${Math.round(Math.random() * 24)}s`);
    item.style.setProperty("--sway", `${Math.round(Math.random() * 80 - 40)}px`);
    layer.append(item);
  }
}

function applyDecor() {
  stopDecor();
  if (!look || look.deco === "none" || calm()) return;
  const layer = decorLayer();
  if (look.deco === "snow") startSnow(layer);
  else if (floaterSets[look.deco]) startFloaters(layer, floaterSets[look.deco]);
}

applyDecor();

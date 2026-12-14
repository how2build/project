"use strict";
let swipeDirection = "";

function sideScroller(node, limit) {
  for (let current = node; current && current !== limit; current = current.parentElement) {
    if (current.scrollWidth > current.clientWidth + 4 && ["auto", "scroll"].includes(getComputedStyle(current).overflowX)) return true;
  }
  return false;
}

function stepTab(direction) {
  if (!me || busy || me.mustChange || needsTerms()) return;
  const next = (tabs[me.role] || tabs.buyer)[(tabs[me.role] || tabs.buyer).indexOf(view) + direction];
  if (!next) return;
  swipeDirection = direction > 0 ? "next" : "back";
  goTo(next);
}

function setupSwipe() {
  const area = document.querySelector("main");
  let start = null;
  area.addEventListener("touchstart", event => {
    const touch = event.touches[0];
    const blocked = event.target.closest("input, textarea, select, dialog, [data-noswipe]") || sideScroller(event.target, area);
    start = event.touches.length === 1 && !blocked ? { x: touch.clientX, y: touch.clientY, time: Date.now() } : null;
  }, { passive: true });
  area.addEventListener("touchend", event => {
    if (!start) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    const quick = Date.now() - start.time < 800;
    start = null;
    if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || String(getSelection()).length) return;
    stepTab(dx < 0 ? 1 : -1);
  }, { passive: true });
  area.addEventListener("touchcancel", () => { start = null; }, { passive: true });
}

function swipeHint() {
  if (!("ontouchstart" in window)) return;
  try {
    if (localStorage.getItem("swipeHint")) return;
    localStorage.setItem("swipeHint", "1");
  } catch { return; }
  setTimeout(() => say("Tip: swipe left or right to switch tabs."), 1500);
}

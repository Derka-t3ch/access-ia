// Day / night switch.
const MOON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const themeBtn = document.getElementById("theme");
function isDark() { const t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }
function paintThemeBtn() { const d = isDark(); themeBtn.querySelector(".ic").innerHTML = d ? SUN : MOON; themeBtn.querySelector(".lbl").textContent = d ? "Mode jour" : "Mode nuit"; themeBtn.setAttribute("aria-pressed", String(d)); themeBtn.setAttribute("aria-label", d ? "Passer en mode jour" : "Passer en mode nuit"); }
try { const saved = localStorage.getItem("adp-theme"); if (saved === "dark" || saved === "light") document.documentElement.setAttribute("data-theme", saved); } catch (e) {}
// Passage jour / nuit animé : un cercle s'ouvre depuis le bouton
function applyTheme(next) {
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem("adp-theme", next); } catch (e) {}
  paintThemeBtn();
  const ic = themeBtn.querySelector(".ic"); ic.classList.remove("swap"); void ic.offsetWidth; ic.classList.add("swap");
}
themeBtn.addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) { applyTheme(next); return; }
  if (!document.startViewTransition) {
    root.classList.add("theme-anim"); applyTheme(next);
    setTimeout(() => root.classList.remove("theme-anim"), 600);
    return;
  }
  const r = themeBtn.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add("vt-theme");
  const t = document.startViewTransition(() => applyTheme(next));
  t.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" }
    );
  }).catch(() => {});
  t.finished.finally(() => root.classList.remove("vt-theme"));
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paintThemeBtn);
new MutationObserver(paintThemeBtn).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
paintThemeBtn();

// Page active dans le menu
(function () {
  const p = location.pathname.replace(/index\.html$/, "");
  document.querySelectorAll(".nav a").forEach(a => { const h = a.getAttribute("href"); if (h === p || (h === "/conseils/" && p.startsWith("/conseils/"))) a.setAttribute("aria-current", "page"); });
  document.querySelectorAll(".has-sub").forEach(li => li.classList.toggle("active", !!li.querySelector("a[aria-current]")));
})();

// ---- Menu : sous-menus déroulants + menu mobile ----
const head = document.querySelector(".site-head"), menuBtn = document.getElementById("menu");
function closeSubs(except) { document.querySelectorAll(".has-sub").forEach(li => { if (li !== except) { li.classList.remove("open"); li.querySelector(".sub-btn").setAttribute("aria-expanded", "false"); } }); }
function closeMenus() { closeSubs(); head.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); }
document.querySelectorAll(".sub-btn").forEach(b => b.addEventListener("click", e => {
  e.stopPropagation(); const li = b.closest(".has-sub"); closeSubs(li);
  const o = li.classList.toggle("open"); b.setAttribute("aria-expanded", String(o));
}));
menuBtn.addEventListener("click", e => { e.stopPropagation(); const o = head.classList.toggle("open"); menuBtn.setAttribute("aria-expanded", String(o)); if (!o) closeSubs(); });
document.getElementById("mainnav").addEventListener("click", e => { if (e.target.closest("a")) closeMenus(); });
document.addEventListener("click", e => { if (!e.target.closest(".site-head")) closeMenus(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenus(); });

// Copier l'adresse e-mail du pied de page
document.querySelectorAll(".copy-mail").forEach(b => b.addEventListener("click", () => {
  const done = () => { b.textContent = "Copiée !"; setTimeout(() => { b.textContent = "Copier"; }, 1800); };
  try { navigator.clipboard.writeText(b.dataset.mail).then(done, () => {}); } catch (e) {}
}));

// Application installable et utilisable hors connexion
if ("serviceWorker" in navigator) window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });

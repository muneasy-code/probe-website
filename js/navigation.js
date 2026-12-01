(() => {
  "use strict";
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("site-navigation");
  if (!toggle || !nav) return;

  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.dataset.i18nAria = open ? "menuClose" : "menuOpen";
    toggle.setAttribute("aria-label", window.probeLabel(toggle.dataset.i18nAria));
    nav.classList.toggle("open", open);
  }

  toggle.addEventListener("click", () => setOpen(!isOpen()));
  nav.addEventListener("click", event => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("click", event => {
    if (isOpen() && !nav.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });
  matchMedia("(max-width: 1150px)").addEventListener("change", () => setOpen(false));
})();

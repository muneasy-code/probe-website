/* ProBe · Regionale Berufsbegleitung: pro Region eine zugeordnete Kontaktperson.
   Team-Profile bleiben zentral aus dem bestehenden ProBe-CMS gerendert. */
(function () {
  "use strict";
  const widget = document.getElementById("probe-region-widget");
  const host = document.getElementById("probe-map-svg-host");
  const grid = document.querySelector("[data-cms-team-list]");
  const panel = document.querySelector(".probe-region-contacts-panel");
  if (!widget || !host || !grid || !panel) return;

  // A–D entsprechend der veröffentlichten vier regionalen Begleitpersonen.
  const region = {
    A: { name: "Altmarkkreis Salzwedel & Stendal", badge: "ALTMARK / STENDAL", email: "natalia.giesbrecht@sachsen-anhalt.drk.de" },
    B: { name: "Landkreis Börde", badge: "BÖRDE", email: "sascha.bornkampf@sachsen-anhalt.drk.de" },
    C: { name: "Jerichower Land", badge: "JERICHOWER LAND", email: "maren.koerner@sachsen-anhalt.drk.de" },
    D: { name: "Magdeburg", badge: "MAGDEBURG", email: "annelie.neumann@sachsen-anhalt.drk.de" }
  };
  const words = {
    de: { eyebrow: "IHRE ANSPRECHPERSON", description: "Ihre persönliche Berufsbegleitung vor Ort." },
    en: { eyebrow: "YOUR CONTACT", description: "Your local support contact." },
    ar: { eyebrow: "جهة الاتصال", description: "المساعدة الشخصية في منطقتك." },
    ru: { eyebrow: "ВАШ КОНТАКТ", description: "Персональная поддержка в вашем регионе." },
    tr: { eyebrow: "İLETİŞİM KİŞİNİZ", description: "Bölgenizde kişisel destek." },
    uk: { eyebrow: "ВАША КОНТАКТНА ОСОБА", description: "Особиста підтримка у вашому регіоні." },
    vi: { eyebrow: "NGƯỜI LIÊN HỆ", description: "Hỗ trợ tại địa phương." }
  };
  const badgeLabel = document.getElementById("probe-map-status-kicker");
  const heading = document.getElementById("probe-map-status-title");
  const detail = document.getElementById("probe-map-status-text");
  const empty = document.getElementById("probe-map-empty");
  let selected = "A";
  let hovering = null;

  function locale() {
    return words[(document.documentElement.lang || "de").split("-")[0].toLowerCase()] || words.de;
  }

  function matchingCard(code) {
    const email = region[code]?.email;
    if (!email) return null;
    return Array.from(grid.querySelectorAll(".team-card")).find(function (card) {
      return Array.from(card.querySelectorAll('a[href^="mailto:"]')).some(function (link) {
        return link.getAttribute("href").slice(7).split("?")[0].trim().toLowerCase() === email;
      });
    }) || null;
  }

  function paint() {
    const code = hovering || selected;
    const match = matchingCard(code);
    widget.querySelectorAll("[data-probe-region]").forEach(function (item) {
      const current = item.dataset.probeRegion === code;
      item.classList.toggle("is-active", current);
      item.setAttribute("aria-pressed", String(item.dataset.probeRegion === selected));
    });
    const map = widget.querySelector(".probe-region-svg");
    if (map) map.classList.add("has-selection");
    badgeLabel.textContent = locale().eyebrow;
    heading.textContent = "Region " + code + " · " + region[code].name;
    detail.textContent = locale().description;
    grid.querySelectorAll(".team-card").forEach(function (card) {
      const visible = card === match;
      card.hidden = !visible;
      if (visible) {
        const cardBadge = card.querySelector(".team-region");
        if (cardBadge) cardBadge.textContent = region[code].badge;
      }
    });
    empty.hidden = Boolean(match);
  }

  function choose(code, scrollOnMobile) {
    if (!Object.hasOwn(region,code)) return;
    selected = code;
    hovering = null;
    paint();
    if (scrollOnMobile && window.matchMedia && window.matchMedia("(max-width:760px)").matches) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  function wire(node) {
    const code = node.dataset.probeRegion;
    if (!region[code]) return;
    node.addEventListener("pointerenter", function (event) {
      if (event.pointerType === "mouse") { hovering = code; paint(); }
    });
    node.addEventListener("pointerleave", function () {
      if (hovering === code) { hovering = null; paint(); }
    });
    node.addEventListener("focus", function () { hovering = code; paint(); });
    node.addEventListener("blur", function () { hovering = null; paint(); });
    node.addEventListener("click", function () { choose(code, true); });
    node.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { hovering = null; paint(); }
      if (node.tagName.toLowerCase() === "path" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        choose(code, true);
      }
    });
  }

  widget.querySelectorAll(".probe-map-picker [data-probe-region]").forEach(wire);
  // CMS can replace the team-card list asynchronously; repaint against the fresh data.
  new MutationObserver(paint).observe(grid,{ childList:true });
  new MutationObserver(paint).observe(document.documentElement,{ attributes:true,attributeFilter:["lang"] });
  window.addEventListener("pageshow",paint);
  paint();

  fetch("assets/probe-region-map.svg",{ cache:"force-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("SVG map unavailable");
      return response.text();
    })
    .then(function (content) {
      const parsed = new DOMParser().parseFromString(content,"image/svg+xml");
      if (parsed.querySelector("parsererror") || parsed.documentElement.localName !== "svg") return;
      const map = document.importNode(parsed.documentElement,true);
      host.replaceChildren(map);
      map.querySelectorAll("[data-probe-region]").forEach(wire);
      paint();
    })
    .catch(function () {
      // Existing map image and accessible region buttons remain in place.
    });
})();

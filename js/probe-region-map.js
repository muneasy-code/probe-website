/* ProBe interaktive Projektregionskarte. Geometrie: AsA-Landkreiskarte.
   Teamkontakte werden aus den tatsächlichen CMS-Teamkarten gelesen. */
(function () {
  "use strict";
  const widget = document.getElementById("probe-region-widget");
  const host = document.getElementById("probe-map-svg-host");
  const grid = document.querySelector("[data-cms-team-list]");
  if (!widget || !host || !grid) return;

  // Die Börde und Magdeburg haben laut Teamprofilen mehrere zuständige Personen.
  const regionEmails = {
    A: ["natalia.giesbrecht@sachsen-anhalt.drk.de"],
    B: ["annelie.neumann@sachsen-anhalt.drk.de", "sascha.bornkampf@sachsen-anhalt.drk.de"],
    C: ["maren.koerner@sachsen-anhalt.drk.de"],
    D: ["annelie.neumann@sachsen-anhalt.drk.de", "maren.koerner@sachsen-anhalt.drk.de"]
  };
  const labels = {
    A: "Altmarkkreis Salzwedel & Stendal",
    B: "Landkreis Börde",
    C: "Jerichower Land",
    D: "Magdeburg"
  };
  const dictionary = {
    de: { eyebrow: "DEINE REGION · DEINE UNTERSTÜTZUNG", prompt: "Wo brauchst du Unterstützung?", pick: "Wähle eine Region auf der Karte oder in der Liste.", people: "Hier erreichst du:", go: "Zum Profil", none: "Momentan ist für diese Region kein Kontakt im Teamverzeichnis sichtbar." },
    en: { eyebrow: "YOUR REGION · YOUR SUPPORT", prompt: "Where do you need support?", pick: "Choose an area on the map or in the list.", people: "Your contacts:", go: "View profile", none: "No contact is currently listed for this area." },
    ar: { eyebrow: "منطقتك · دعمك", prompt: "أين تحتاج إلى الدعم؟", pick: "اختر منطقة على الخريطة أو من القائمة.", people: "جهات الاتصال:", go: "عرض الملف", none: "لا توجد جهة اتصال معروضة حاليًا لهذه المنطقة." },
    ru: { eyebrow: "ВАШ РЕГИОН · ПОДДЕРЖКА", prompt: "Где вам нужна поддержка?", pick: "Выберите регион на карте или в списке.", people: "Ваши контакты:", go: "К профилю", none: "Сейчас для этого региона нет доступного контакта." },
    tr: { eyebrow: "BÖLGENİZ · DESTEĞİNİZ", prompt: "Nerede desteğe ihtiyacınız var?", pick: "Haritadan veya listeden bir bölge seçin.", people: "İletişim kişileri:", go: "Profili göster", none: "Bu bölge için şu anda kişi listelenmiyor." },
    uk: { eyebrow: "ВАШ РЕГІОН · ПІДТРИМКА", prompt: "Де вам потрібна підтримка?", pick: "Оберіть регіон на карті або зі списку.", people: "Контактні особи:", go: "До профілю", none: "Наразі для цього регіону немає контактної особи." },
    vi: { eyebrow: "KHU VỰC · HỖ TRỢ", prompt: "Bạn cần hỗ trợ ở đâu?", pick: "Chọn một khu vực trên bản đồ hoặc trong danh sách.", people: "Người liên hệ:", go: "Xem hồ sơ", none: "Hiện không có người liên hệ cho khu vực này." }
  };
  let selected = null;
  let hovered = null;
  const kicker = document.getElementById("probe-map-status-kicker");
  const title = document.getElementById("probe-map-status-title");
  const hint = document.getElementById("probe-map-status-text");
  const links = document.getElementById("probe-map-contact-links");

  function lang() {
    const code = (document.documentElement.lang || "de").split("-")[0].toLowerCase();
    return dictionary[code] || dictionary.de;
  }

  function contactCards(code) {
    const emails = regionEmails[code] || [];
    return Array.from(grid.querySelectorAll(".team-card")).filter(function (card) {
      return Array.from(card.querySelectorAll('a[href^="mailto:"]')).some(function (link) {
        const email = link.getAttribute("href").slice(7).split("?")[0].toLowerCase().trim();
        return emails.includes(email);
      });
    });
  }

  function scrollToCard(card) {
    if (!card || !document.contains(card)) return;
    if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
    card.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  }

  function paint() {
    const active = hovered || selected;
    const words = lang();
    kicker.textContent = words.eyebrow;
    const controls = widget.querySelectorAll("[data-probe-region]");
    controls.forEach(function (control) {
      const match = active && control.dataset.probeRegion === active;
      control.classList.toggle("is-active", Boolean(match));
      control.setAttribute("aria-pressed", String(selected === control.dataset.probeRegion));
    });
    const svg = widget.querySelector(".probe-region-svg");
    if (svg) svg.classList.toggle("has-selection", Boolean(active));
    grid.querySelectorAll(".team-card").forEach(function (card) {
      card.classList.toggle("is-region-match", Boolean(active && contactCards(active).includes(card)));
    });
    links.replaceChildren();
    if (!active) {
      title.textContent = words.prompt;
      hint.textContent = words.pick;
      return;
    }
    title.textContent = "Region " + active + " · " + labels[active];
    const cards = contactCards(active);
    hint.textContent = cards.length ? words.people : words.none;
    cards.forEach(function (card) {
      const name = card.querySelector(".team-card-identity h3")?.textContent?.trim() || "";
      if (!name) return;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name + " · " + words.go;
      button.addEventListener("click", function () { scrollToCard(card); });
      links.appendChild(button);
    });
  }

  function choose(code, jump) {
    if (!labels[code]) return;
    selected = code;
    hovered = null;
    paint();
    if (jump) scrollToCard(contactCards(code)[0]);
  }

  function wire(control) {
    const code = control.dataset.probeRegion;
    if (!labels[code]) return;
    control.addEventListener("pointerenter", function (event) {
      if (event.pointerType === "mouse") { hovered = code; paint(); }
    });
    control.addEventListener("pointerleave", function () {
      if (hovered === code) { hovered = null; paint(); }
    });
    control.addEventListener("focus", function () { hovered = code; paint(); });
    control.addEventListener("blur", function () { hovered = null; paint(); });
    control.addEventListener("click", function () { choose(code, true); });
    control.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        selected = null; hovered = null; paint();
        return;
      }
      if (control.tagName.toLowerCase() === "path" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        choose(code, true);
      }
    });
  }

  widget.querySelectorAll(".probe-map-picker [data-probe-region]").forEach(wire);
  new MutationObserver(paint).observe(grid, { childList: true });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  window.addEventListener("pageshow", paint);
  paint();

  fetch("assets/probe-region-map.svg", { cache: "force-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("Region SVG could not load");
      return response.text();
    })
    .then(function (source) {
      const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
      if (parsed.querySelector("parsererror") || parsed.documentElement.localName !== "svg") return;
      const svg = document.importNode(parsed.documentElement, true);
      host.replaceChildren(svg);
      svg.querySelectorAll("[data-probe-region]").forEach(wire);
      paint();
    })
    .catch(function () {
      // The existing accessible region list and map image remain usable offline.
    });
})();

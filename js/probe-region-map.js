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
  // Match ProBe's existing seven-language switcher. Names of staff remain unchanged.
  const words = {
    de: {
      eyebrow:"IHRE ANSPRECHPERSON", description:"Ihre persönliche Berufsbegleitung vor Ort.",
      kicker:"UNSERE PROJEKTREGIONEN", heading:"Ihre Region. Ihre Unterstützung. Ihre Ansprechperson.",
      instruction:"Klicken Sie auf Ihren Landkreis – oder wählen Sie rechts eine Region aus.",
      picker:"REGION AUSWÄHLEN", pickerAria:"ProBe-Projektregion auswählen",
      sectionAria:"Regionale Ansprechpersonen finden", mapAria:"Interaktive ProBe-Regionen in Sachsen-Anhalt",
      mapTitle:"ProBe-Projektregionen A bis D in Sachsen-Anhalt",
      mapDescription:"Wählen Sie eine farbige Region, um Ihre Ansprechperson anzuzeigen. Andere Landkreise sind grau dargestellt.",
      mapFallback:"Die vier ProBe-Projektregionen A bis D in Sachsen-Anhalt",
      mapRegion:"ProBe-Region", regionWord:"Region",
      regionNames:{A:"Altmarkkreis Salzwedel & Stendal",B:"Landkreis Börde",C:"Jerichower Land",D:"Magdeburg"},
      buttonNames:{A:"Altmark / Stendal",B:"Landkreis Börde",C:"Jerichower Land",D:"Magdeburg"},
      badges:{A:"ALTMARK / STENDAL",B:"BÖRDE",C:"JERICHOWER LAND",D:"MAGDEBURG"},
      moreHelp:"Sie haben weitere Fragen?", contactTeam:"Kontaktieren Sie das ProBe-Team.",
      empty:"Für diese Region ist derzeit keine Ansprechperson hinterlegt.", contact:"Schreiben Sie uns.",
      geoCredit:"Kreisgrenzen: © GeoBasis-DE / BKG 2019, Stand 31.12.2018 (vereinfacht).",
      geoSource:"Geodatenquelle", license:"Datenlizenz Deutschland – Namensnennung 2.0"
    },
    en: {
      eyebrow:"YOUR CONTACT PERSON", description:"Personal career support in your area.",
      kicker:"OUR PROJECT REGIONS", heading:"Your region. Your support. Your contact person.",
      instruction:"Select your district on the map or choose a region from the list on the right.",
      picker:"CHOOSE A REGION", pickerAria:"Choose a ProBe project region",
      sectionAria:"Find your regional contact person", mapAria:"Interactive map of ProBe regions in Saxony-Anhalt",
      mapTitle:"ProBe project regions A to D in Saxony-Anhalt",
      mapDescription:"Select a coloured region to see your contact person. Other districts are shown in grey.",
      mapFallback:"Four ProBe project regions A to D in Saxony-Anhalt",
      mapRegion:"ProBe region", regionWord:"Region",
      regionNames:{A:"Altmark district of Salzwedel & Stendal",B:"Börde district",C:"Jerichower Land",D:"Magdeburg"},
      buttonNames:{A:"Altmark / Stendal",B:"Börde district",C:"Jerichower Land",D:"Magdeburg"},
      badges:{A:"ALTMARK / STENDAL",B:"BÖRDE",C:"JERICHOWER LAND",D:"MAGDEBURG"},
      moreHelp:"Any other questions?", contactTeam:"Contact the ProBe team.",
      empty:"No contact person is currently listed for this region.", contact:"Get in touch.",
      geoCredit:"District boundaries: © GeoBasis-DE / BKG 2019, as of 31 December 2018 (simplified).",
      geoSource:"Geodata source", license:"German Data Licence – Attribution 2.0"
    },
    ar: {
      eyebrow:"جهة الاتصال في منطقتك", description:"مرافقة مهنية شخصية بالقرب منك.",
      kicker:"مناطق مشروعنا", heading:"منطقتك. دعمك. جهة الاتصال الخاصة بك.",
      instruction:"اختر منطقتك بالنقر على الخريطة أو من القائمة المجاورة.",
      picker:"اختر المنطقة", pickerAria:"اختر إحدى مناطق مشروع ProBe",
      sectionAria:"العثور على جهة الاتصال الإقليمية", mapAria:"خريطة تفاعلية لمناطق ProBe في ساكسونيا أنهالت",
      mapTitle:"مناطق مشروع ProBe من A إلى D في ساكسونيا أنهالت",
      mapDescription:"اختر منطقة ملوّنة لعرض الشخص المسؤول عنها. تظهر المناطق الأخرى باللون الرمادي.",
      mapFallback:"مناطق مشروع ProBe الأربع من A إلى D في ساكسونيا أنهالت",
      mapRegion:"منطقة ProBe", regionWord:"المنطقة",
      regionNames:{A:"ألتمارك سالتسفيدل وشتندال",B:"منطقة بورده",C:"يريخوفر لاند",D:"ماغديبورغ"},
      buttonNames:{A:"ألتمارك / شتندال",B:"بورده",C:"يريخوفر لاند",D:"ماغديبورغ"},
      badges:{A:"ألتمارك / شتندال",B:"بورده",C:"يريخوفر لاند",D:"ماغديبورغ"},
      moreHelp:"هل لديك أسئلة أخرى؟", contactTeam:"تواصل مع فريق ProBe.",
      empty:"لا توجد جهة اتصال مدرجة حاليًا لهذه المنطقة.", contact:"راسلنا.",
      geoCredit:"حدود المناطق: © GeoBasis-DE / BKG 2019، حتى 31 ديسمبر 2018 (مبسّطة).",
      geoSource:"مصدر البيانات الجغرافية", license:"ترخيص البيانات الألماني – نسب المصدر 2.0"
    },
    ru: {
      eyebrow:"ВАШЕ КОНТАКТНОЕ ЛИЦО", description:"Персональное сопровождение в вашем регионе.",
      kicker:"НАШИ ПРОЕКТНЫЕ РЕГИОНЫ", heading:"Ваш регион. Ваша поддержка. Ваш контакт.",
      instruction:"Выберите район на карте или регион в списке справа.",
      picker:"ВЫБЕРИТЕ РЕГИОН", pickerAria:"Выберите проектный регион ProBe",
      sectionAria:"Найти регионального специалиста", mapAria:"Интерактивная карта регионов ProBe в Саксонии-Анхальт",
      mapTitle:"Проектные регионы ProBe A–D в Саксонии-Анхальт",
      mapDescription:"Выберите цветной регион, чтобы увидеть контактное лицо. Остальные районы показаны серым цветом.",
      mapFallback:"Четыре проектных региона ProBe A–D в Саксонии-Анхальт",
      mapRegion:"Регион ProBe", regionWord:"Регион",
      regionNames:{A:"Альтмарккрайс Зальцведель и Штендаль",B:"район Бёрде",C:"Йериховер-Ланд",D:"Магдебург"},
      buttonNames:{A:"Альтмарк / Штендаль",B:"Бёрде",C:"Йериховер-Ланд",D:"Магдебург"},
      badges:{A:"АЛЬТМАРК / ШТЕНДАЛЬ",B:"БЁРДЕ",C:"ЙЕРИХОВЕР-ЛАНД",D:"МАГДЕБУРГ"},
      moreHelp:"Остались вопросы?", contactTeam:"Свяжитесь с командой ProBe.",
      empty:"Для этого региона пока не указано контактное лицо.", contact:"Напишите нам.",
      geoCredit:"Границы районов: © GeoBasis-DE / BKG 2019, по состоянию на 31.12.2018 (упрощено).",
      geoSource:"Источник геоданных", license:"Немецкая лицензия на данные – указание авторства 2.0"
    },
    tr: {
      eyebrow:"İRTİBAT KİŞİNİZ", description:"Bölgenizde kişisel mesleki destek.",
      kicker:"PROJE BÖLGELERİMİZ", heading:"Bölgeniz. Desteğiniz. İrtibat kişiniz.",
      instruction:"Haritadan ilçenizi veya sağdaki listeden bölgenizi seçin.",
      picker:"BÖLGE SEÇİN", pickerAria:"ProBe proje bölgesi seçin",
      sectionAria:"Bölgenizdeki irtibat kişisini bulun", mapAria:"Saksonya-Anhalt'taki ProBe bölgelerinin etkileşimli haritası",
      mapTitle:"Saksonya-Anhalt'taki ProBe A–D proje bölgeleri",
      mapDescription:"İrtibat kişisini görmek için renkli bir bölge seçin. Diğer ilçeler gri renktedir.",
      mapFallback:"Saksonya-Anhalt'taki dört ProBe proje bölgesi A–D",
      mapRegion:"ProBe bölgesi", regionWord:"Bölge",
      regionNames:{A:"Altmarkkreis Salzwedel ve Stendal",B:"Börde ilçesi",C:"Jerichower Land",D:"Magdeburg"},
      buttonNames:{A:"Altmark / Stendal",B:"Börde ilçesi",C:"Jerichower Land",D:"Magdeburg"},
      badges:{A:"ALTMARK / STENDAL",B:"BÖRDE",C:"JERICHOWER LAND",D:"MAGDEBURG"},
      moreHelp:"Başka sorunuz var mı?", contactTeam:"ProBe ekibiyle iletişime geçin.",
      empty:"Bu bölge için henüz bir irtibat kişisi belirtilmemiş.", contact:"Bize yazın.",
      geoCredit:"İlçe sınırları: © GeoBasis-DE / BKG 2019, 31.12.2018 itibarıyla (basitleştirilmiştir).",
      geoSource:"Coğrafi veri kaynağı", license:"Alman Veri Lisansı – Atıf 2.0"
    },
    uk: {
      eyebrow:"ВАША КОНТАКТНА ОСОБА", description:"Індивідуальний професійний супровід у вашому регіоні.",
      kicker:"НАШІ ПРОЄКТНІ РЕГІОНИ", heading:"Ваш регіон. Ваша підтримка. Ваша контактна особа.",
      instruction:"Виберіть район на карті або регіон зі списку праворуч.",
      picker:"ОБЕРІТЬ РЕГІОН", pickerAria:"Оберіть проєктний регіон ProBe",
      sectionAria:"Знайдіть контактну особу у своєму регіоні", mapAria:"Інтерактивна карта регіонів ProBe в Саксонії-Ангальт",
      mapTitle:"Проєктні регіони ProBe A–D у Саксонії-Ангальт",
      mapDescription:"Оберіть кольоровий регіон, щоб побачити контактну особу. Інші райони позначено сірим.",
      mapFallback:"Чотири проєктні регіони ProBe A–D у Саксонії-Ангальт",
      mapRegion:"Регіон ProBe", regionWord:"Регіон",
      regionNames:{A:"Альтмарккрайс Зальцведель і Штендаль",B:"район Берде",C:"Єриховський район",D:"Магдебург"},
      buttonNames:{A:"Альтмарк / Штендаль",B:"Берде",C:"Єриховський район",D:"Магдебург"},
      badges:{A:"АЛЬТМАРК / ШТЕНДАЛЬ",B:"БЕРДЕ",C:"ЄРИХОВСЬКИЙ РАЙОН",D:"МАГДЕБУРГ"},
      moreHelp:"Залишилися запитання?", contactTeam:"Зверніться до команди ProBe.",
      empty:"Наразі для цього регіону немає контактної особи.", contact:"Напишіть нам.",
      geoCredit:"Межі районів: © GeoBasis-DE / BKG 2019, станом на 31.12.2018 (спрощено).",
      geoSource:"Джерело геоданих", license:"Німецька ліцензія на дані – із зазначенням авторства 2.0"
    },
    vi: {
      eyebrow:"NGƯỜI LIÊN HỆ CỦA BẠN", description:"Hỗ trợ nghề nghiệp trực tiếp tại khu vực của bạn.",
      kicker:"CÁC KHU VỰC DỰ ÁN", heading:"Khu vực của bạn. Sự hỗ trợ của bạn. Người liên hệ của bạn.",
      instruction:"Chọn huyện trên bản đồ hoặc chọn khu vực từ danh sách bên cạnh.",
      picker:"CHỌN KHU VỰC", pickerAria:"Chọn khu vực dự án ProBe",
      sectionAria:"Tìm người liên hệ phụ trách khu vực", mapAria:"Bản đồ tương tác các khu vực ProBe tại Sachsen-Anhalt",
      mapTitle:"Các khu vực dự án ProBe A–D tại Sachsen-Anhalt",
      mapDescription:"Chọn khu vực có màu để xem người liên hệ. Các huyện khác hiển thị màu xám.",
      mapFallback:"Bốn khu vực dự án ProBe A–D tại Sachsen-Anhalt",
      mapRegion:"Khu vực ProBe", regionWord:"Khu vực",
      regionNames:{A:"Altmarkkreis Salzwedel và Stendal",B:"huyện Börde",C:"Jerichower Land",D:"Magdeburg"},
      buttonNames:{A:"Altmark / Stendal",B:"huyện Börde",C:"Jerichower Land",D:"Magdeburg"},
      badges:{A:"ALTMARK / STENDAL",B:"BÖRDE",C:"JERICHOWER LAND",D:"MAGDEBURG"},
      moreHelp:"Bạn còn câu hỏi nào khác?", contactTeam:"Liên hệ với nhóm ProBe.",
      empty:"Hiện chưa có người liên hệ cho khu vực này.", contact:"Gửi tin nhắn cho chúng tôi.",
      geoCredit:"Ranh giới hành chính: © GeoBasis-DE / BKG 2019, cập nhật 31/12/2018 (đã giản lược).",
      geoSource:"Nguồn dữ liệu bản đồ", license:"Giấy phép dữ liệu Đức – Ghi công 2.0"
    }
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

  function paintStaticText(w) {
    // All newly added page content changes with the site's existing language menu.
    const set = (selector, value) => {
      const node = widget.querySelector(selector);
      if (node) node.textContent = value;
    };
    set(".probe-map-title .probe-section-kicker", w.kicker);
    set(".probe-map-title h1", w.heading);
    set(".probe-map-title p", w.instruction);
    set(".probe-region-sidebar-label", w.picker);
    const group = widget.querySelector(".probe-map-picker");
    if (group) group.setAttribute("aria-label",w.pickerAria);
    const section = widget.closest(".probe-region-section");
    if (section) section.setAttribute("aria-label",w.sectionAria);
    const fallback = widget.querySelector(".probe-map-fallback");
    if (fallback) fallback.alt = w.mapFallback;

    for (const [code,label] of Object.entries(w.buttonNames)) {
      set('.probe-map-picker [data-probe-region="'+code+'"] .probe-map-choice-copy strong',label);
    }
    const caption = widget.querySelector(".probe-map-caption");
    if (caption) {
      const firstText = Array.from(caption.childNodes).find(node => node.nodeType === 3);
      if (firstText) firstText.textContent = w.geoCredit + " ";
      const [source,license] = caption.querySelectorAll("a");
      if (source) source.textContent = w.geoSource;
      if (license) license.textContent = w.license;
    }
    const help = widget.querySelector(".probe-region-help");
    if (help) {
      const firstText = Array.from(help.childNodes).find(node => node.nodeType === 3);
      if (firstText) firstText.textContent = w.moreHelp + " ";
      const a = help.querySelector("a");
      if (a) a.textContent = w.contactTeam;
    }
    if (empty) {
      const firstText = Array.from(empty.childNodes).find(node => node.nodeType === 3);
      if (firstText) firstText.textContent = w.empty + " ";
      const a = empty.querySelector("a");
      if (a) a.textContent = w.contact;
    }
    const map = widget.querySelector(".probe-region-svg");
    if (map) {
      map.setAttribute("aria-label",w.mapAria);
      const svgTitle=map.querySelector(":scope > title");
      const svgDesc=map.querySelector(":scope > desc");
      if (svgTitle) svgTitle.textContent=w.mapTitle;
      if (svgDesc) svgDesc.textContent=w.mapDescription;
      const counties={
        "15081":"Altmarkkreis Salzwedel","15090":"Stendal",
        "15083":"Börde","15086":"Jerichower Land","15003":"Magdeburg"
      };
      map.querySelectorAll(".probe-map-region[data-district]").forEach(path=>{
        const area=path.dataset.probeRegion;
        const county=counties[path.dataset.district];
        if (!county||!area) return;
        const aria=county+" · "+w.mapRegion+" "+area;
        path.setAttribute("aria-label",aria);
        const title=path.querySelector("title");
        if(title)title.textContent=aria;
      });
    }
  }

  function paint() {
    const w=locale();
    paintStaticText(w);
    const code = hovering || selected;
    const match = matchingCard(code);
    widget.querySelectorAll("[data-probe-region]").forEach(function (item) {
      const current = item.dataset.probeRegion === code;
      item.classList.toggle("is-active", current);
      item.setAttribute("aria-pressed", String(item.dataset.probeRegion === selected));
    });
    const map = widget.querySelector(".probe-region-svg");
    if (map) map.classList.add("has-selection");
    badgeLabel.textContent = w.eyebrow;
    heading.textContent = w.regionWord + " " + code + " · " + w.regionNames[code];
    detail.textContent = w.description;
    grid.querySelectorAll(".team-card").forEach(function (card) {
      const visible = card === match;
      card.hidden = !visible;
      if (visible) {
        const cardBadge = card.querySelector(".team-region");
        if (cardBadge) cardBadge.textContent = w.badges[code];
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
  document.addEventListener("probe:languagechange",paint);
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

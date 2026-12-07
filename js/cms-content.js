(() => {
  "use strict";

  // Temporarily freeze the website to repository content during design approval.
  // Stored editorial documents are retained, but cannot override public pages.
  // Re-enable only after the replacement editorial workflow is approved.
  const ENABLE_REMOTE_CMS = true;

  const SUPPORTED_LANGUAGES = ["de", "en", "ar", "ru", "tr", "uk", "vi"];
  const CONTACT_LABELS = {
    de: { phone: "Telefon:", email: "E-Mail:" },
    en: { phone: "Phone:", email: "Email:" },
    ar: { phone: "الهاتف:", email: "البريد الإلكتروني:" },
    ru: { phone: "Телефон:", email: "Эл. почта:" },
    tr: { phone: "Telefon:", email: "E-posta:" },
    uk: { phone: "Телефон:", email: "Ел. пошта:" },
    vi: { phone: "Điện thoại:", email: "Email:" }
  };
  const TEAM_ACTION_LABELS = {
    de: { more: "Mehr über", contact: "Kontakt aufnehmen", email: "E-Mail schreiben", call: "Anrufen" },
    en: { more: "More about", contact: "Get in touch", email: "Write an email", call: "Call" },
    ar: { more: "المزيد عن", contact: "تواصل معنا", email: "إرسال بريد إلكتروني", call: "اتصال" },
    ru: { more: "Подробнее о", contact: "Связаться", email: "Написать письмо", call: "Позвонить" },
    tr: { more: "Daha fazlası:", contact: "İletişime geç", email: "E-posta yaz", call: "Ara" },
    uk: { more: "Більше про", contact: "Зв’язатися", email: "Написати листа", call: "Зателефонувати" },
    vi: { more: "Tìm hiểu thêm về", contact: "Liên hệ", email: "Viết email", call: "Gọi điện" }
  };

  const state = {
    news: null,
    team: null,
    settings: null,
    page: null,
    downloads: null
  };

  const slug = location.pathname.split("/").pop()?.replace(/\.html$/, "") || "index";
  let defaultPage = null;
  const defaultSources = new WeakMap();

  function currentLanguage() {
    const lang = document.documentElement.lang || localStorage.getItem("probeLanguage") || "de";
    return SUPPORTED_LANGUAGES.includes(lang) ? lang : "de";
  }

  function localized(source, lang) {
    if (!source) return {};

    const fallback = source.de || {};
    const selected = source[lang] || {};
    const merged = { ...fallback };

    Object.entries(selected).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        merged[key] = value;
      }
    });

    return merged;
  }

  // Optimize same-origin CMS pictures via Netlify's native Image CDN.
  // Keep the original source as fallback if a transformation fails.
  function optimizedImageUrl(source, width = 800, quality = 88) {
    const url = safeUrl(source);
    if (!url) return "";
    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.origin !== window.location.origin || !/\.(png|jpe?g|webp)$/i.test(parsed.pathname)) return url;
      return "/.netlify/images?url=" + encodeURIComponent(parsed.pathname) +
        "&w=" + width + "&q=" + quality;
    } catch {
      return url;
    }
  }

  function setOptimizedImage(img, source, width = 800, quality = 88) {
    const original = safeUrl(source);
    if (!original) return;
    const optimized = optimizedImageUrl(original, width, quality);
    img.onerror = optimized !== original ? () => {
      img.onerror = null;
      img.src = original;
    } : null;
    img.src = optimized;
  }

  function safeText(value) {
    return typeof value === "string" ? value : "";
  }

  function renderNews() {
    if (!Array.isArray(state.news?.items)) return;

    const lang = currentLanguage();
    const container = document.querySelector("[data-cms-news-list]");
    const visibleItems = state.news.items.filter(item => item.visible !== false && safeText(item.de?.title).trim());
    const archive = !!container?.hasAttribute("data-cms-news-archive");
    const displayedItems = archive ? visibleItems : visibleItems.slice(0, 3);

    if (container) {
      container.innerHTML = "";
      displayedItems.forEach(item => {
        const content = localized(item, lang);
        const article = document.createElement("article");
        article.className = "news-preview-card";
        const date = document.createElement("p");
        date.className = "news-date";
        date.textContent = safeText(content.date);
        const title = document.createElement("h3");
        title.textContent = safeText(content.title);
        const text = document.createElement("p");
        text.textContent = safeText(content.text);
        if (item.image && safeUrl(item.image)) {
          const photo = document.createElement("img");
          photo.className = "cms-news-photo";
          photo.alt = safeText(content.title);
          photo.loading = "lazy";
          photo.decoding = "async";
          setOptimizedImage(photo, item.image, 1080, 88);
          article.append(photo);
        }
        article.append(date, title, text);
        container.appendChild(article);
      });
      const more = document.querySelector("[data-cms-news-more]");
      if (more) {
        const labels = {de:"Weitere Meldungen",en:"More news",ar:"المزيد من الأخبار",ru:"Другие новости",tr:"Diğer haberler",uk:"Інші новини",vi:"Tin tức khác"};
        more.textContent = (labels[lang] || labels.de) + " →";
        more.hidden = archive;
      }
    }

    const ticker = document.querySelector("[data-cms-news-ticker]");
    const tickerTrack = document.querySelector("[data-cms-news-ticker-track]");
    if (!ticker || !tickerTrack) return;

    const titles = visibleItems
      .map((item) => safeText(localized(item, lang).title).trim())
      .filter(Boolean);

    if (!titles.length) {
      ticker.hidden = true;
      return;
    }

    ticker.hidden = false;
    tickerTrack.innerHTML = "";

    const buildGroup = (duplicate = false) => {
      const group = document.createElement("div");
      group.className = "news-ticker-group";
      if (duplicate) group.setAttribute("aria-hidden", "true");

      titles.forEach((titleText) => {
        const link = document.createElement("a");
        link.className = "news-ticker-item";
        link.href = "#aktuelles";
        link.textContent = titleText;
        link.dir = "auto";
        if (duplicate) link.tabIndex = -1;
        group.appendChild(link);
      });

      return group;
    };

    tickerTrack.append(buildGroup(false), buildGroup(true));
  }

  function renderTeam() {
    const container = document.querySelector("[data-cms-team-list]");
    if (!container || !Array.isArray(state.team?.members)) return;

    const lang = currentLanguage();
    const labels = CONTACT_LABELS[lang] || CONTACT_LABELS.de;
    const actionLabels = TEAM_ACTION_LABELS[lang] || TEAM_ACTION_LABELS.de;
    container.innerHTML = "";

    state.team.members.forEach((member) => {
      if (member.visible === false) return;
      const content = localized(member.translations, lang);
      const card = document.createElement("article");
      card.className = "team-card";

      const header = document.createElement("div");
      header.className = "team-card-header";

      const displayName = safeText(content.name || member.name);
      const image = document.createElement("img");
      image.className = "team-photo";
      image.loading = "lazy";
      image.decoding = "async";
      image.width = 420;
      image.height = 420;
      setOptimizedImage(image, member.image || "/foto-platzhalter.png", 840, 88);
      image.alt = safeText(member.imageAlt || content.imageAlt || displayName || "Teammitglied");
      image.style.objectPosition = imagePosition(member.imagePosition);

      const identity = document.createElement("div");
      identity.className = "team-card-identity";

      const region = document.createElement("p");
      region.className = "team-region";
      region.textContent = safeText(content.region);

      const name = document.createElement("h3");
      name.textContent = displayName;

      const role = document.createElement("p");
      role.className = "team-role";
      role.textContent = safeText(content.role);

      identity.append(region, name, role);
      header.append(image, identity);

      const actions = document.createElement("div");
      actions.className = "team-card-actions";

      // Direct contact first; no personal contact data hidden in the bio.
      const quickActions = document.createElement("div");
      quickActions.className = "team-quick-actions";

      function addQuickAction(kind, href, text, detail) {
        if (!href) return;
        const button = document.createElement("a");
        button.className = "team-quick-link team-quick-link--" + kind;
        button.href = href;
        button.setAttribute("aria-label", text + ": " + detail + " (" + displayName + ")");
        const symbol = document.createElement("span");
        symbol.className = "team-quick-icon";
        symbol.setAttribute("aria-hidden", "true");
        symbol.textContent = kind === "email" ? "✉" : "☎";
        const label = document.createElement("span");
        label.textContent = text;
        button.append(symbol, label);
        quickActions.appendChild(button);
      }

      const email = safeText(member.email).trim();
      if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        addQuickAction("email", "mailto:" + email, actionLabels.email, email);
      }

      const phone = safeText(member.phone).trim();
      if (phone) {
        const dial = phone.replace(/[^+\d]/g, "");
        if (dial) addQuickAction("call", "tel:" + dial, actionLabels.call, phone);
      }

      if (quickActions.childElementCount) {
        actions.appendChild(quickActions);
      } else if (member.contactUrl) {
        // Preserve the existing general contact fallback for incomplete records.
        const link = document.createElement("a");
        link.className = "team-quick-link team-quick-link--email";
        link.href = safeUrl(member.contactUrl);
        link.textContent = actionLabels.contact;
        actions.appendChild(link);
      }

      if (safeText(content.about).trim()) {
        const details = document.createElement("details");
        details.className = "team-details";
        const summary = document.createElement("summary");
        const summaryText = document.createElement("span");
        const firstName = displayName.split(/\s+/)[0];
        summaryText.textContent = actionLabels.more + " " + firstName;
        const summaryIcon = document.createElement("span");
        summaryIcon.setAttribute("aria-hidden", "true");
        summaryIcon.textContent = "＋";
        summary.append(summaryText, summaryIcon);
        const detailsBody = document.createElement("div");
        detailsBody.className = "team-details-body";
        const about = document.createElement("p");
        about.className = "team-about";
        about.textContent = safeText(content.about);
        detailsBody.appendChild(about);
        details.append(summary, detailsBody);
        actions.appendChild(details);
      }

      card.append(header, actions);
      container.appendChild(card);
    });
  }

  function applySettings() {
    const settings = state.settings;
    if (!settings) return;

    const contact = settings.contact || {};

    document.querySelectorAll("[data-cms-contact-email]").forEach((element) => {
      const prefix = element.dataset.cmsPrefix || "";
      element.textContent = prefix + safeText(contact.email);
      if (element.tagName === "A") element.href = `mailto:${contact.email}`;
    });

    document.querySelectorAll("[data-cms-contact-phone]").forEach((element) => {
      const prefix = element.dataset.cmsPrefix || "";
      element.textContent = prefix + safeText(contact.phone);
      if (element.tagName === "A") element.href = `tel:${String(contact.phone || "").replace(/[^+\d]/g, "")}`;
    });

    document.querySelectorAll("[data-cms-contact-address]").forEach((element) => {
      const prefix = element.dataset.cmsPrefix || "";
      element.textContent = prefix + safeText(contact.address);
    });

    if (settings.flyer) {
      document.querySelectorAll("[data-cms-flyer-link]").forEach((element) => {
        element.href = safeUrl(settings.flyer);
      });
    }
  }

  function safeUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
      const url = new URL(value, location.href);
      if (url.protocol === "blob:" && window.parent !== window && new URLSearchParams(location.search).has("cms-preview")) return url.href;
      return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function imagePosition(value) {
    return /^\d{1,3}%\s+\d{1,3}%$/.test(value || "") ? value : "50% 50%";
  }

  function formattedText(value) {
    const template = document.createElement("template");
    template.innerHTML = safeText(value);
    const clean = document.createDocumentFragment();
    function copy(node, target) {
      if (node.nodeType === 3) { target.appendChild(document.createTextNode(node.textContent)); return; }
      if (node.nodeType !== 1) return;
      if (["SCRIPT", "STYLE", "IFRAME", "OBJECT"].includes(node.tagName)) return;
      const allowed = ["BR", "SPAN", "STRONG", "EM", "B", "I"].includes(node.tagName);
      const element = allowed ? document.createElement(node.tagName.toLowerCase()) : target;
      if (allowed) target.appendChild(element);
      node.childNodes.forEach(child => copy(child, element));
    }
    template.content.childNodes.forEach(node => copy(node, clean));
    return clean;
  }

  function applyPage() {
    const page = state.page;
    if (!page) return;
    const texts = localized(page.texts, currentLanguage());
    document.querySelectorAll("[data-i18n], [data-i18n-html], [data-i18n-placeholder]").forEach(element => {
      const key = element.dataset.i18n || element.dataset.i18nHtml || element.dataset.i18nPlaceholder;
      if (!Object.hasOwn(texts, key)) return;
      if (element.dataset.i18nPlaceholder) element.setAttribute("placeholder", texts[key]);
      else if (element.dataset.i18nHtml) element.replaceChildren(formattedText(texts[key]));
      else element.textContent = texts[key];
    });
    document.querySelectorAll("[data-cms-text]").forEach(element => {
      if (element.hasAttribute("data-i18n") && currentLanguage() !== "de") return;
      const value = page.plain?.[element.dataset.cmsText];
      if (typeof value === "string") element.textContent = value;
    });
    (page.images || []).forEach(item => {
      const url = safeUrl(item.source);
      if (!url) return;
      if (item.background) {
        document.querySelectorAll(item.key).forEach(element => {
          // Replace only the image layer; retain the design's gradient overlays.
          const background = getComputedStyle(element).backgroundImage;
          const replacement = `url(${JSON.stringify(optimizedImageUrl(url, 1440, 88))})`;
          element.style.setProperty("background-image", /url\(.*?\)/.test(background) ? background.replace(/url\(.*?\)/g, replacement) : replacement, "important");
          if (item.position) element.style.setProperty("background-position", imagePosition(item.position), "important");
        });
      } else {
        document.querySelectorAll("[data-cms-image]").forEach(element => {
          if (element.dataset.cmsImage !== item.key) return;
          // Preserve static responsive variants unless the CMS image was changed.
          if (!defaultSources.has(element)) {
            defaultSources.set(element, { src: element.getAttribute("src"), srcset: element.getAttribute("srcset") });
          }
          if (element.dataset.cmsOriginal !== item.source) {
            element.removeAttribute("srcset");
            const isLogo = element.classList.contains("logo-img");
            const isFooterLogo = Boolean(element.closest("footer"));
            setOptimizedImage(element, url, isLogo ? 440 : isFooterLogo ? 620 : 1440, 90);
          } else {
            const defaults = defaultSources.get(element);
            if (element.getAttribute("src") !== defaults.src) element.setAttribute("src", defaults.src);
            if (defaults.srcset && element.getAttribute("srcset") !== defaults.srcset) {
              element.setAttribute("srcset", defaults.srcset);
            }
          }
          const altKey = element.dataset.i18nAlt;
          element.alt = altKey && element.dataset.cmsOriginal === item.source
            && item.alt === defaultPage?.images?.find(image => image.key === item.key)?.alt
            ? window.probeLabel(altKey, currentLanguage()) : safeText(item.alt);
          if (item.position) element.style.objectPosition = imagePosition(item.position);
        });
      }
    });
    (page.links || []).forEach(item => {
      document.querySelectorAll("[data-cms-link]").forEach(element => {
        if (element.dataset.cmsLink !== item.key) return;
        if (element.dataset.i18n === "networkNav" && /^(?:\.\/|\/)?index\.html#netzwerk$/.test(item.url)) {
          element.href = "netzwerk.html";
          return;
        }
        if (safeUrl(item.url)) element.href = safeUrl(item.url);
      });
    });
  }

  function renderDownloads() {
    const container = document.querySelector("[data-cms-download-list]");
    if (!container || !Array.isArray(state.downloads?.items)) return;
    container.replaceChildren();
    state.downloads.items.filter(item => item.visible !== false).forEach(item => {
      if (!safeUrl(item.file)) return;
      const content = localized(item.translations, currentLanguage());
      const card = document.createElement("article"); card.className = "news-preview-card";
      const title = document.createElement(slug === "downloads" ? "h2" : "h3"); title.textContent = safeText(content.title);
      const text = document.createElement("p"); text.textContent = safeText(content.description);
      const link = document.createElement("a"); link.href = safeUrl(item.file); link.download = ""; link.textContent = window.probeLabel("downloadLabel");
      card.append(title, text, link); container.appendChild(card);
    });
    const empty = document.querySelector("[data-cms-download-empty]");
    if (empty) empty.hidden = container.children.length > 0;
  }

  function renderAll() {
    applyPage(); renderNews(); renderTeam(); applySettings(); renderDownloads();
  }

  async function fetchJson(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json();
  }

  async function loadCmsContent() {
    const tasks = [
      fetchJson("/content/news.json").then((data) => { state.news = data; }),
      fetchJson("/content/team.json").then((data) => { state.team = data; }),
      fetchJson("/content/settings.json").then((data) => { state.settings = data; }),
      fetchJson(`/content/page-${slug}.json`).then(data => { defaultPage = data; state.page = data; }),
      fetchJson("/content/downloads.json").then(data => { state.downloads = data; })
    ];

    const results = await Promise.allSettled(tasks);
    results.forEach((result) => {
      if (result.status === "rejected") {
        console.warn("ProBe CMS-Inhalte konnten nicht vollständig geladen werden:", result.reason);
      }
    });

    renderAll();

    const isDraftPreview = new URLSearchParams(location.search).has("cms-preview");
    const isStudioCanvas = new URLSearchParams(location.search).get("studio_canvas") === "1" && window.parent !== window;
    if (ENABLE_REMOTE_CMS && (!isDraftPreview || isStudioCanvas)) {
      // Render the fast static defaults immediately, then apply published CMS data.
      await fetchJson("/api/probe-cms?mode=published").then(response => {
        const doc = response?.document;
        if (!doc || doc.schema !== 2 || !doc.sections) return;
        for (const kind of ["news", "team", "settings", "downloads"]) {
          if (doc.sections[kind]) state[kind] = doc.sections[kind];
        }
        if (doc.pages?.[slug]) state.page = window.mergeProbePage(defaultPage, doc.pages[slug]);
        renderAll();
      }).catch(() => {
        // The original static content remains usable if CMS is unavailable.
      });
    }
    document.dispatchEvent(new CustomEvent("probe:cmsready"));
    if (isStudioCanvas) {
      import("/studio/probe-runtime.mjs").then(module => module.connectStudio(state.news)).catch(error => console.error("Visual Studio:", error));
    }
    if(!isDraftPreview && ['probe-sachsen-anhalt.de','www.probe-sachsen-anhalt.de','probe-lsa.netlify.app','main--probe-lsa.netlify.app'].includes(location.hostname)){
      try{
        const response=await fetchJson('/api/probe-cms?studio=published');
        if(response.document?.schema===1 && (response.document.pages?.[slug] || response.document.news?.length)){
          const module=await import('/studio/probe-runtime.mjs');
          if(module.renderPublishedStudio(state.news,response.document)){
            document.addEventListener('probe:languagechange',()=>{
              const target=new URL(location.href);target.searchParams.set('lang',currentLanguage());location.replace(target.href);
            },{once:true});
          }
        }
      }catch(error){console.warn('ProBe: veröffentlichte Studio-Inhalte nicht verfügbar.',error);}
    }
    if (ENABLE_REMOTE_CMS && isDraftPreview && window.parent !== window) {
      window.parent.postMessage({type: "probe:cmsready"}, location.origin);
    }
  }

  document.addEventListener("probe:languagechange", () => {
    renderAll();
  });

  window.addEventListener("message", event => {
    if (!ENABLE_REMOTE_CMS) return;
    if (!new URLSearchParams(location.search).has("cms-preview") || event.origin !== location.origin || window.parent === window) return;
    if (event.source !== window.parent && event.source !== window.top) return;
    if (event.data?.type !== "probe:cms-preview") return;
    const { kind, data } = event.data;
    if (!["page", "news", "team", "settings", "downloads"].includes(kind) || !data || typeof data !== "object") return;
    state[kind] = kind === "page" ? window.mergeProbePage(defaultPage, data) : data;
    renderAll();
  });

  document.addEventListener("DOMContentLoaded", loadCmsContent);
})();

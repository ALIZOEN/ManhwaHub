/* ManhwaHub shared application layer — vanilla JavaScript, static hosting friendly. */
(() => {
  "use strict";

  const CONFIG = Object.assign({ adsEnabled: false, adDurationSeconds: 10 }, window.MH_CONFIG || {});
  const STORE = { history: "manhwahub.history.v3", favorites: "manhwahub.favorites.v2" };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const catalog = () => window.MANHWAS || {};

  function readStore(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value == null ? fallback : value;
    } catch (error) {
      console.warn("ManhwaHub: localStorage data could not be read", error);
      return fallback;
    }
  }
  function writeStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (key === STORE.history || key === STORE.favorites) {
        window.MHBackend?.syncLibrary?.().catch(error => console.warn("ManhwaHub sync:", error));
      }
      return true;
    } catch (error) {
      console.warn("ManhwaHub: localStorage is unavailable", error);
      return false;
    }
  }
  function normalize(value) {
    return String(value ?? "").normalize("NFKC").toLocaleLowerCase("fa")
      .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u064B-\u065F\u0670]/g, "").trim();
  }
  function toLatinDigits(value) {
    return String(value ?? "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  }
  function statusFa(status) {
    return ({ ongoing: "در حال پخش", completed: "پایان یافته" })[status] || "در حال پخش";
  }
  function typeFa(type) {
    return ({ manhwa: "مانهوا", manga: "مانگا", webtoon: "وب‌تون", manhua: "مانهوا چینی" })[String(type || "manhwa").toLowerCase()] || "مانهوا";
  }
  function fullTimeAgo(value) {
    const stamp = validTimestamp(value);
    if (stamp === null) return "";
    const ms = Math.max(0, Date.now() - stamp);
    const n = value => new Intl.NumberFormat("fa-IR").format(value);
    if (ms < 60_000) return "همین حالا";
    if (ms < 3_600_000) return `${n(Math.floor(ms / 60_000))} دقیقه پیش`;
    if (ms < 86_400_000) return `${n(Math.floor(ms / 3_600_000))} ساعت پیش`;
    const days = Math.floor(ms / 86_400_000);
    if (days === 1) return "دیروز";
    if (days < 30) return `${n(days)} روز پیش`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${n(months)} ماه پیش`;
    const years = Math.floor(months / 12);
    return `${n(years)} سال پیش`;
  }
  function lastUpdateStamp(m) {
    const chapterTimes = Object.values(m.chapterUpdatedAt || {}).map(validTimestamp).filter(value => value !== null);
    const chapterLatest = chapterTimes.length ? Math.max(...chapterTimes) : null;
    const own = validTimestamp(m.updatedAt);
    const candidates = [own, chapterLatest].filter(value => value !== null);
    return candidates.length ? Math.max(...candidates) : null;
  }
  function chapterStamp(m, chapter) {
    // Chapter timestamps are independent. Never assign the work-level update
    // time to a chapter whose own publication time is unknown.
    return validTimestamp(m.chapterUpdatedAt?.[String(chapter)]);
  }
  const GENRE_FA = { action: "اکشن", fantasy: "فانتزی", adventure: "ماجراجویی", system: "سیستم", historical: "تاریخی", "martial arts": "هنرهای رزمی", romance: "عاشقانه", drama: "درام", comedy: "کمدی", horror: "ترسناک", mystery: "معمایی", thriller: "هیجان‌انگیز", supernatural: "ماورایی", "sci-fi": "علمی‌تخیلی", revenge: "انتقامی", reincarnation: "تناسخی", war: "جنگی", crime: "جنایی", magic: "جادویی" };
  function genreFa(value) { return GENRE_FA[String(value || "").toLowerCase()] || value; }
  function validTimestamp(value) {
    if (value == null || value === "") return null;
    const date = typeof value === "number" ? value : Date.parse(value);
    return Number.isFinite(date) && date > 0 ? date : null;
  }
  function timeAgo(value) { return fullTimeAgo(value); }
  function getHistory() {
    const current = readStore(STORE.history, null);
    if (Array.isArray(current)) return current.filter(item => item && item.id && Number.isFinite(Number(item.chapter)));
    const old = readStore("manhwahub.history.v2", readStore("manhwahub.history.v1", []));
    if (!Array.isArray(old)) return [];
    const migrated = old.filter(item => item && item.id && Number.isFinite(Number(item.chapter))).map(item => ({
      id: item.id, nameFa: item.nameFa || item.name || catalog()[item.id]?.titleFa || "",
      nameEn: item.nameEn || catalog()[item.id]?.titleEn || "", chapter: Number(item.chapter),
      position: Math.max(0, Number(item.position) || 0), page: Number(item.page) || 1,
      pageOffset: Number(item.pageOffset) || 0, lastReadAt: Number(item.lastReadAt) || Date.now()
    }));
    writeStore(STORE.history, migrated);
    return migrated;
  }
  function getFavorites() {
    const current = readStore(STORE.favorites, readStore("manhwahub.favorites.v1", []));
    return Array.isArray(current) ? [...new Set(current.filter(id => typeof id === "string" && catalog()[id]))] : [];
  }
  function saveHistory(id, chapter, position, page = 1, pageOffset = 0) {
    const m = catalog()[id];
    if (!m || !Number.isFinite(Number(chapter))) return;
    const items = getHistory();
    const record = {
      id, nameFa: m.titleFa, nameEn: m.titleEn, chapter: Number(chapter),
      position: Math.max(0, Number(position) || 0), page: Math.max(1, Number(page) || 1),
      pageOffset: Number.isFinite(Number(pageOffset)) ? Number(pageOffset) : 0,
      lastReadAt: Date.now()
    };
    const others = items.filter(item => item.id !== id);
    others.unshift(record);
    writeStore(STORE.history, others.slice(0, 100));
  }
  function detailsLink(id) { return `manhwa-details.html?manhwa=${encodeURIComponent(id)}`; }
  function readerLink(id, chapter) { return `reader.html?manhwa=${encodeURIComponent(id)}&chapter=${encodeURIComponent(chapter)}`; }
  function interstitialLink(id, chapter) {
    return `interstitial.html?manhwa=${encodeURIComponent(id)}&chapter=${encodeURIComponent(chapter)}`;
  }
  function goToChapter(id, chapter, fromReader = false) {
    location.href = fromReader && CONFIG.adsEnabled ? interstitialLink(id, chapter) : readerLink(id, chapter);
  }

    function makeCard(id, m, options = {}) {
    const article = document.createElement("article");
    article.className = "manhwa-card";
    const coverFrame = document.createElement("div");
    coverFrame.className = "manhwa-cover-frame";
    const coverLink = document.createElement("a");
    coverLink.className = "manhwa-cover";
    coverLink.href = detailsLink(id);
    coverLink.setAttribute("aria-label", `مشاهده ${m.titleFa}`);
    const img = document.createElement("img");
    img.src = m.cover || "images/cover-placeholder.svg";
    img.alt = `${m.titleFa || ""} | ${m.titleEn || ""}`;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      img.onerror = null;
      img.src = "images/cover-placeholder.svg";
      img.alt = "کاور در پوشه تصاویر موجود نیست";
    }, { once: true });
    coverLink.append(img);

    const info = document.createElement("div");
    info.className = "manhwa-card-info";
    const statusRow = document.createElement("div");
    statusRow.className = "card-status-row";
    const status = document.createElement("span");
    status.className = `status status-${m.status === "completed" ? "completed" : "ongoing"}`;
    status.textContent = statusFa(m.status);
    statusRow.append(status);

    const latestChapter = Math.max(...(m.chapters || []).map(Number).filter(Number.isFinite), 0);
    const chapterLabel = document.createElement("span");
    chapterLabel.className = "card-latest-chapter";
    chapterLabel.textContent = latestChapter ? `آخرین چپتر موجود: ${new Intl.NumberFormat("fa-IR").format(latestChapter)}` : "بدون چپتر";
    statusRow.append(chapterLabel);

    const title = document.createElement("a");
    title.className = "card-title";
    title.href = detailsLink(id);
    title.textContent = m.titleFa || m.titleEn || "بدون عنوان";

    const english = document.createElement("p");
    english.className = "card-english";
    english.textContent = m.titleEn || "";

    const description = document.createElement("p");
    description.className = "card-description";
    description.textContent = m.description || "خلاصه داستان برای این اثر ثبت نشده است.";

    const genres = document.createElement("div");
    genres.className = "card-genres";
    (m.genres || []).slice(0, 4).forEach(g => {
      const chip = document.createElement("span");
      chip.textContent = genreFa(g);
      genres.append(chip);
    });

    const stamp = lastUpdateStamp(m);
    const ageText = fullTimeAgo(stamp);
    const update = document.createElement("p");
    update.className = "card-update-age";
    update.textContent = ageText ? `آخرین به‌روزرسانی: ${ageText}` : "زمان به‌روزرسانی ثبت نشده";

    const favorite = document.createElement("button");
    favorite.type = "button";
    favorite.className = "card-favorite";
    favorite.setAttribute("aria-label", "افزودن به علاقه‌مندی‌ها");
    favorite.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>';
    const syncFavorite = () => {
      const active = getFavorites().includes(id);
      favorite.classList.toggle("is-favorite", active);
      favorite.setAttribute("aria-pressed", String(active));
      favorite.setAttribute("aria-label", active ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها");
    };
    favorite.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const current = getFavorites();
      writeStore(STORE.favorites, current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
      syncFavorite();
      renderContinueSection();
    });
    syncFavorite();
    coverFrame.append(coverLink, favorite);

    if (options.continueMap) {
      const history = options.continueMap[id];
      const chapter = history ? Number(history.chapter) : (m.chapters || []).map(Number).sort((a,b) => a-b)[0];
      const resumeInfo = document.createElement("p");
      resumeInfo.className = "favorite-resume-info";
      resumeInfo.textContent = history ? `آخرین چپتر خوانده‌شده: ${new Intl.NumberFormat("fa-IR").format(chapter)}` : "هنوز مطالعه‌ای ثبت نشده است";
      const resume = document.createElement("a");
      resume.className = "card-read-button";
      resume.href = Number.isFinite(chapter) ? readerLink(id, chapter) : detailsLink(id);
      resume.textContent = history ? "ادامه مطالعه" : "شروع مطالعه";
      info.append(statusRow, title, english, resumeInfo, genres, resume);
    } else {
      info.append(statusRow, title, english, description, update, genres);
    }
    article.append(coverFrame, info);
    return article;
  }

  function renderCards(target, ids, options = {}) {
    if (!target) return;
    target.replaceChildren();
    if (!ids.length) {
      if (!options.empty) return;
      const empty = document.createElement("p"); empty.className = "muted empty-state"; empty.textContent = options.empty; target.append(empty); return;
    }
    const frag = document.createDocumentFragment();
    ids.forEach(id => { const m = catalog()[id]; if (m) frag.append(makeCard(id, m, { continueMap: options.continueMap })); });
    target.append(frag);
  }
  function searchText(m) { return [m.titleFa, m.titleEn, ...(m.altTitles || [])].map(normalize).join(" "); }
  function debounce(fn, delay = 140) { let timer = 0; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); }; }

  function initFloatingMenu() {
    if (!$("#floating-menu-toggle")) {
      document.body.insertAdjacentHTML("beforeend", `
        <button id="floating-menu-toggle" class="floating-menu-toggle" type="button" aria-label="باز کردن منو" aria-expanded="false">
          <svg class="menu-open-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>
          <svg class="menu-close-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
        <nav id="floating-menu" class="floating-menu" hidden aria-label="منوی سریع">
          <a class="floating-menu-home" href="index.html" aria-label="خانه" title="خانه"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg></a>
          <a href="account.html"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><span>حساب کاربری</span></a>
          <button id="history-open" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>تاریخچه مطالعه</span></button>
        </nav>
        <dialog id="history-dialog" class="history-dialog">
          <div class="dialog-heading"><h2>تاریخچه مطالعه</h2><button id="history-close" class="icon-button" type="button" aria-label="بستن">×</button></div>
          <div id="history-list"></div><button id="history-clear" class="filter-button danger-button" type="button">پاک کردن تاریخچه</button>
        </dialog>`);
    }
    const toggle = $("#floating-menu-toggle"), menu = $("#floating-menu"), dialog = $("#history-dialog");
    if (!toggle || !menu || !dialog) return;
    const close = () => { menu.hidden = true; toggle.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", "باز کردن منو"); };
    toggle.addEventListener("click", () => { const open = menu.hidden; menu.hidden = !open; toggle.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", String(open)); toggle.setAttribute("aria-label", open ? "بستن منو" : "باز کردن منو"); });
    document.addEventListener("click", event => { if (!menu.hidden && !menu.contains(event.target) && !toggle.contains(event.target)) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape") { close(); if (dialog.open) dialog.close(); } });
    $("#history-open")?.addEventListener("click", () => { renderHistory(); dialog.showModal(); close(); });
    $("#history-close")?.addEventListener("click", () => dialog.close());
    $("#history-clear")?.addEventListener("click", () => { if (!getHistory().length) return; if (window.confirm("تمام تاریخچه مطالعه پاک شود؟")) { writeStore(STORE.history, []); renderHistory(); renderContinueSection(); } });
    function renderHistory() {
      const box = $("#history-list"); box.replaceChildren();
      getHistory().forEach(item => { const m = catalog()[item.id]; if (!m) return;
        const row = document.createElement("div"); row.className = "history-entry";
        const label = document.createElement("div"); label.className = "history-entry-label";
        const title = document.createElement("strong"); title.textContent = m.titleFa;
        const chapter = document.createElement("span"); chapter.textContent = `چپتر ${new Intl.NumberFormat("fa-IR").format(item.chapter)}`; label.append(title, chapter);
        const actions = document.createElement("div"); actions.className = "history-entry-actions";
        const resume = document.createElement("a"); resume.href = readerLink(item.id, item.chapter); resume.textContent = "ادامه";
        const details = document.createElement("a"); details.href = detailsLink(item.id); details.textContent = "جزئیات"; actions.append(resume, details); row.append(label, actions); box.append(row);
      });
      if (!box.children.length) { const empty = document.createElement("p"); empty.className = "muted empty-state"; empty.textContent = "تاریخچه مطالعه خالی است."; box.append(empty); }
    }
  }

  function initSearch() {
    const panel = $("#search-panel"), toggle = $("#search-toggle"), input = $("#site-search"), results = $("#search-results");
    if (!panel || !toggle || !input || !results) return;
    const close = () => { panel.hidden = true; toggle.setAttribute("aria-expanded", "false"); input.value = ""; results.replaceChildren(); };
    const display = debounce(() => {
      const query = normalize(input.value); results.replaceChildren();
      if (!query) return;
      const matches = Object.entries(catalog()).filter(([, m]) => searchText(m).includes(query)).slice(0, 8);
      if (!matches.length) { const empty = document.createElement("p"); empty.className = "search-empty"; empty.textContent = "نتیجه‌ای پیدا نشد."; results.append(empty); return; }
      matches.forEach(([id, m]) => {
        const link = document.createElement("a"); link.className = "search-result"; link.href = detailsLink(id);
        const fa = document.createElement("strong"); fa.textContent = m.titleFa;
        const en = document.createElement("span"); en.textContent = m.titleEn;
        link.append(fa, en); results.append(link);
      });
    }, 130);
    toggle.addEventListener("click", () => {
      if (!panel.hidden) { close(); return; }
      panel.hidden = false; toggle.setAttribute("aria-expanded", "true"); input.focus();
    });
    input.addEventListener("input", display);
    input.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
    $("#search-close")?.addEventListener("click", close);
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !panel.hidden) close(); });
    document.addEventListener("click", event => { if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) close(); });
  }

  function initCatalog() {
    const target = $("#all-manhwa-list"); if (!target) return;
    const ids = Object.keys(catalog());
    const search = $("#catalog-search");
    const render = () => {
      const query = normalize(search?.value);
      const list = ids.filter(id => !query || searchText(catalog()[id]).includes(query))
        .sort((a,b) => (catalog()[a].titleFa || "").localeCompare(catalog()[b].titleFa || "", "fa"));
      renderCards(target, list, { empty: "اثری با این نام پیدا نشد." });
    };
    search?.addEventListener("input", debounce(render, 120));
    render();
  }

  function renderContinueSection() {
    const favorites = getFavorites().filter(id => catalog()[id]);
    const historyMap = Object.fromEntries(getHistory().map(item => [item.id, item]));
    const section = $("#continue-section"), list = $("#continue-list");
    if (section && list) {
      section.hidden = favorites.length === 0;
      renderCards(list, favorites, { continueMap: historyMap });
    }
  }


  function renderNewestChapters() {
    const section = $("#newest-chapters-section"), target = $("#newest-chapters-list"), empty = $("#newest-chapters-empty");
    if (!section || !target) return;
    const entries = [];
    Object.entries(catalog()).forEach(([id, m]) => {
      Object.entries(m.chapterAddedAt || {}).forEach(([chapter, stamp]) => {
        const time = validTimestamp(stamp);
        if (time !== null && (m.chapters || []).map(Number).includes(Number(chapter))) {
          entries.push({ id, m, chapter: Number(chapter), time });
        }
      });
    });
    entries.sort((a,b) => b.time - a.time);
    target.replaceChildren();
    entries.slice(0, 12).forEach(item => {
      const link = document.createElement("a");
      link.className = "newest-chapter-item";
      link.href = readerLink(item.id, item.chapter);
      const title = document.createElement("strong"); title.textContent = item.m.titleFa;
      const en = document.createElement("span"); en.className = "newest-chapter-en"; en.textContent = item.m.titleEn || "";
      const chapter = document.createElement("b"); chapter.textContent = `چپتر ${new Intl.NumberFormat("fa-IR").format(item.chapter)}`;
      const age = document.createElement("small"); age.textContent = fullTimeAgo(item.time);
      link.append(title, en, chapter, age); target.append(link);
    });
    if (empty) empty.hidden = entries.length > 0;
  }

  async function renderPopularWorks() {
    const section = $("#popular-section"), target = $("#popular-manhwa-list"), empty = $("#popular-empty");
    if (!section || !target) return;
    target.replaceChildren();
    if (!window.MHBackend?.isConfigured) {
      if (empty) { empty.hidden = false; empty.textContent = "آمار بازدید سراسری هنوز پیکربندی نشده است."; }
      return;
    }
    try {
      const popularIds = await window.MHBackend.getPopularIds(8);
      renderCards(target, popularIds.filter(id => catalog()[id]), { empty: "هنوز بازدیدی برای آثار ثبت نشده است." });
      if (empty) empty.hidden = popularIds.length > 0;
    } catch (error) {
      console.warn("ManhwaHub popularity unavailable:", error);
      if (empty) { empty.hidden = false; empty.textContent = "آمار بازدید در دسترس نیست؛ تنظیمات سرویس را بررسی کن."; }
    }
  }
  function initHome() {
    initSearch();
    const updates = $("#updated-manhwa-list");
    if (updates) {
      // Keep every work with a valid timestamp in the updates slider.
      // The 12-hour rule controls only the visible relative-time label.
      const ids = Object.keys(catalog()).filter(id => lastUpdateStamp(catalog()[id]) !== null)
        .sort((a,b) => (lastUpdateStamp(catalog()[b])||0)-(lastUpdateStamp(catalog()[a])||0));
      renderCards(updates, ids);
      const empty = $("#updates-empty"); if (empty) empty.hidden = ids.length > 0;
      // In an RTL scroller, the next items are revealed by decreasing scrollLeft.
      $("#updates-prev")?.addEventListener("click", () => updates.scrollBy({ left: updates.clientWidth * .8, behavior: "smooth" }));
      $("#updates-next")?.addEventListener("click", () => updates.scrollBy({ left: -updates.clientWidth * .8, behavior: "smooth" }));
      let drag = null, suppressCardClick = false, clickResetTimer = 0;
      updates.addEventListener("click", event => {
        if (suppressCardClick) { event.preventDefault(); event.stopPropagation(); suppressCardClick = false; clearTimeout(clickResetTimer); }
      }, true);
      updates.addEventListener("dragstart", event => event.preventDefault());
      updates.addEventListener("mousedown", event => {
        if (event.button !== 0) return;
        drag = { startX: event.clientX, startScrollLeft: updates.scrollLeft, moved: false };
        updates.classList.add("is-dragging");
      });
      window.addEventListener("mousemove", event => {
        if (!drag) return;
        const delta = event.clientX - drag.startX;
        if (Math.abs(delta) > 5) drag.moved = true;
        if (drag.moved) { updates.scrollLeft = drag.startScrollLeft + delta; event.preventDefault(); }
      }, { passive: false });
      window.addEventListener("mouseup", () => {
        if (!drag) return;
        if (drag.moved) {
          suppressCardClick = true;
          clearTimeout(clickResetTimer);
          clickResetTimer = setTimeout(() => { suppressCardClick = false; }, 500);
        }
        drag = null; updates.classList.remove("is-dragging");
      });
    }
    renderContinueSection();
    renderNewestChapters();
    renderPopularWorks();
  }

  function initDetails() {
    const root = $("#details-root"); if (!root) return;
    const id = new URLSearchParams(location.search).get("manhwa"), m = catalog()[id];
    if (!m) { root.innerHTML = '<div class="not-found"><h1>اثر پیدا نشد</h1><p>این اثر در اطلاعات محلی ثبت نشده است.</p><a href="index.html">بازگشت به کتابخانه</a></div>'; return; }
    document.title = `${m.titleFa} | ${m.titleEn} | ManhwaHub`;
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) metaDescription.content = String(m.description || `معرفی و مطالعه ${m.titleFa}`).slice(0, 155);
    const setMeta = (selector, value) => { const node = document.querySelector(selector); if (node) node.content = value; };
    setMeta('meta[property="og:title"]', document.title);
    setMeta('meta[property="og:description"]', String(m.description || "").slice(0, 155));
    setMeta('meta[property="og:image"]', m.cover || "images/cover-placeholder.svg");
    window.MHBackend?.trackView?.(id).catch(error => console.warn("ManhwaHub view tracking:", error));
    const setText = (selector, text) => { const node = $(selector); if (node) node.textContent = text || ""; };
    setText("#details-title", m.titleFa); setText("#details-english", m.titleEn);
    const chapters = [...new Set((m.chapters || []).map(Number).filter(value => Number.isInteger(value) && value > 0))].sort((a,b) => a-b);
    const statusNode = $("#details-status");
    statusNode.textContent = statusFa(m.status); statusNode.className = `details-status status status-${m.status === "completed" ? "completed" : "ongoing"}`;
    setText("#details-description", m.description || "خلاصه داستان معتبری برای این اثر ثبت نشده است.");
    const cover = $("#manhwa-cover"); cover.src = m.cover || "images/cover-placeholder.svg"; cover.alt = `${m.titleFa} | ${m.titleEn}`;
    cover.addEventListener("error", () => { cover.onerror = null; cover.src = "images/cover-placeholder.svg"; cover.alt = "کاور در پوشه تصاویر موجود نیست"; }, { once: true });
    const genres = $("#details-genres"); genres.replaceChildren(); (m.genres || []).forEach(value => { const chip = document.createElement("span"); chip.textContent = genreFa(value); genres.append(chip); });

    const stats = $("#details-stats"); stats.replaceChildren();
    const statItems = [
      ["نوع", typeFa(m.type)],
      ["چپتر منتشرشده", Number.isInteger(Number(m.publishedChapterCount)) && Number(m.publishedChapterCount) > 0 ? new Intl.NumberFormat("fa-IR").format(Number(m.publishedChapterCount)) : "ثبت نشده"],
      ["در کتابخانه", new Intl.NumberFormat("fa-IR").format(chapters.length)],
      ["سال انتشار", m.releaseYear ? new Intl.NumberFormat("fa-IR").format(Number(m.releaseYear)) : "ثبت نشده"],
      ["آخرین آپدیت", fullTimeAgo(lastUpdateStamp(m)) || "ثبت نشده"]
    ];
    statItems.push(["بازدید ۳۰ روز", "در انتظار اتصال"]);
    statItems.forEach(([label, value]) => { const item = document.createElement("div"); item.className = "details-stat"; const small = document.createElement("span"); small.textContent = label; const strong = document.createElement("strong"); strong.textContent = value; item.append(small,strong); stats.append(item); });
    const viewValue = stats.lastElementChild?.querySelector("strong");
    window.MHBackend?.getViewCount?.(id).then(count => {
      if (viewValue && count !== null) viewValue.textContent = new Intl.NumberFormat("fa-IR").format(count);
    }).catch(error => console.warn("ManhwaHub view count:", error));

    const start = $("#start-reading");
    if (chapters.length) { start.href = readerLink(id, chapters[0]); start.hidden = false; } else { start.hidden = true; }
    const fav = $("#favorite-toggle");
    const sync = () => {
      const active = getFavorites().includes(id);
      fav.classList.toggle("is-favorite", active); fav.setAttribute("aria-pressed", String(active));
      fav.setAttribute("aria-label", active ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها");
      fav.title = active ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها";
      renderContinueSection();
    };
    fav?.addEventListener("click", () => { const items = getFavorites(); writeStore(STORE.favorites, items.includes(id) ? items.filter(item => item !== id) : [...items, id]); sync(); }); sync();

    const list = $("#chapters-list"), input = $("#chapter-search"), order = $("#chapter-sort"), status = $("#chapter-search-status"), groupsBox = $("#chapter-groups");
    const groupSize = 50;
    const groupIds = [...new Set(chapters.map(number => Math.floor((number - 1) / groupSize)))].sort((a,b) => b-a);
    let activeGroup = groupIds[0] ?? 0;
    const format = value => new Intl.NumberFormat("fa-IR").format(value);
    function renderGroups() {
      groupsBox.replaceChildren();
      if (!groupIds.length) return;
      groupIds.forEach(group => {
        const button = document.createElement("button"); button.type = "button"; button.className = `chapter-group${group === activeGroup ? " active" : ""}`;
        button.textContent = `${format(group * groupSize + 1)} تا ${format((group + 1) * groupSize)}`;
        button.setAttribute("aria-pressed", String(group === activeGroup));
        button.addEventListener("click", () => { activeGroup = group; if (input) input.value = ""; renderGroups(); renderChapters(); });
        groupsBox.append(button);
      });
      const all = document.createElement("button"); all.type = "button"; all.className = `chapter-group${activeGroup === -1 ? " active" : ""}`; all.textContent = "همه";
      all.setAttribute("aria-pressed", String(activeGroup === -1)); all.addEventListener("click", () => { activeGroup = -1; if (input) input.value = ""; renderGroups(); renderChapters(); }); groupsBox.append(all);
    }
    function renderChapters() {
      const raw = toLatinDigits(input?.value || "").trim();
      const valid = raw === "" || /^\d+$/.test(raw);
      let found = [];
      if (valid && raw) {
        const exact = Number(raw);
        found = chapters.filter(number => number === exact);
        if (found.length) activeGroup = Math.floor((exact - 1) / groupSize);
      } else if (valid) {
        found = activeGroup === -1 ? [...chapters] : chapters.filter(number => Math.floor((number - 1) / groupSize) === activeGroup);
      }
      if (order?.value !== "asc") found.reverse();
      list.replaceChildren();
      const fragment = document.createDocumentFragment();
      found.forEach(number => {
        const link = document.createElement("a"); link.className = "chapter-item"; link.href = readerLink(id, number);
        const num = document.createElement("span"); num.className = "chapter-number-badge"; num.textContent = format(number);
        const main = document.createElement("span"); main.className = "chapter-item-main";
        const label = document.createElement("strong"); label.textContent = `چپتر ${format(number)}`;
        const stamp = chapterStamp(m, number);
        const age = document.createElement("small"); age.className = "chapter-update-age"; age.textContent = stamp === null ? "" : fullTimeAgo(stamp);
        main.append(label); if (age.textContent) main.append(age);
        const open = document.createElement("span"); open.className = "chapter-open-icon"; open.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
        link.append(num, main, open); fragment.append(link);
      });
      list.append(fragment);
      renderGroups();
      if (!valid) status.textContent = "شماره چپتر را به‌صورت عدد وارد کن.";
      else if (raw) status.textContent = found.length ? `چپتر ${format(Number(raw))} پیدا شد.` : `چپتر ${format(Number(raw))} در فهرست ثبت نشده است.`;
      else status.textContent = `${format(found.length)} چپتر در این بخش`;
      if (!chapters.length) { const empty = document.createElement("p"); empty.className = "empty-state"; empty.textContent = "هنوز چپتری برای این اثر ثبت نشده است."; list.append(empty); }
    }
    input?.addEventListener("input", debounce(renderChapters, 100));
    order?.addEventListener("change", renderChapters);
    renderGroups(); renderChapters();
  }

    async function probePages(pathFor, knownCount) {
    const count = Number(knownCount);
    if (!Number.isInteger(count) || count < 1) return [];
    if (count > 5000) throw new Error("تعداد صفحات ثبت‌شده برای این چپتر از حد مجاز بیشتر است.");
    return Array.from({ length: count }, (_, index) => index + 1);
  }

  function visibleImageAnchor(images) {
    const pointY = Math.min(150, Math.max(1, innerHeight - 1));
    const point = document.elementFromPoint(16, pointY);
    const selected = point?.closest?.(".chapter-image") || images.find(img => { const rect = img.getBoundingClientRect(); return rect.bottom > 0 && rect.top < innerHeight; }) || images[0];
    if (!selected) return { page: 1, pageOffset: 0 };
    const absoluteTop = selected.getBoundingClientRect().top + window.scrollY;
    return { page: Number(selected.dataset.page) || 1, pageOffset: window.scrollY - absoluteTop };
  }
  async function decodeImage(img) {
    if (img.complete && img.naturalWidth > 0) return;
    if (typeof img.decode === "function") {
      try { await img.decode(); return; } catch (error) { /* handled by load/error fallback */ }
    }
    await new Promise(resolve => { if (img.complete) return resolve(); img.addEventListener("load", resolve, { once: true }); img.addEventListener("error", resolve, { once: true }); });
  }
    async function initReader() {
    const imageBox = $("#reader-images"), errorBox = $("#reader-error");
    if (!imageBox) return;
    const params = new URLSearchParams(location.search);
    const id = params.get("manhwa"), chapter = Number(params.get("chapter"));
    const m = catalog()[id], title = $("#reader-manhwa-title");
    if (!m || !Number.isInteger(chapter) || !(m.chapters || []).map(Number).includes(chapter)) {
      title.textContent = "اثر یا چپتر پیدا نشد";
      errorBox.hidden = false;
      errorBox.textContent = "شناسه اثر یا شماره چپتر در داده‌های کتابخانه ثبت نشده است.";
      return;
    }

    document.title = `${m.titleFa} - چپتر ${chapter} | ManhwaHub`;
    window.MHBackend?.trackView?.(id).catch(error => console.warn("ManhwaHub reader view:", error));
    title.textContent = `${m.titleFa}  |  ${m.titleEn}`;
    $("#reader-details-link").href = detailsLink(id);
    $("#reader-return-details").href = detailsLink(id);

    const sorted = [...m.chapters].map(Number).sort((a,b) => a-b);
    const index = sorted.indexOf(chapter);
    const previous = $("#previous-chapter"), next = $("#next-chapter");
    const fmt = value => new Intl.NumberFormat("fa-IR").format(value);
    if (index > 0) {
      previous.href = readerLink(id, sorted[index - 1]);
      previous.classList.remove("is-disabled");
      previous.removeAttribute("aria-disabled");
    } else {
      previous.href = "#";
      previous.classList.add("is-disabled");
      previous.setAttribute("aria-disabled", "true");
    }
    if (index < sorted.length - 1) {
      next.href = CONFIG.adsEnabled ? interstitialLink(id, sorted[index + 1]) : readerLink(id, sorted[index + 1]);
      next.classList.remove("is-disabled");
      next.removeAttribute("aria-disabled");
    } else {
      next.href = "#";
      next.classList.add("is-disabled");
      next.setAttribute("aria-disabled", "true");
    }
    previous.addEventListener("click", event => { if (previous.getAttribute("aria-disabled") === "true") event.preventDefault(); });
    next.addEventListener("click", event => { if (next.getAttribute("aria-disabled") === "true") event.preventDefault(); });

    const history = getHistory().find(item => item.id === id);
    const saved = history && Number(history.chapter) === chapter ? history : null;
    const pageCount = Number(m.pageCounts?.[String(chapter)]);
    const pathFor = page => m.chapterPath.replace("{chapter}", String(chapter)).replace("{page}", String(Math.max(0, Number(page) - 1)).padStart(2, "0"));
    if (!Number.isInteger(pageCount) || pageCount < 1) {
      errorBox.hidden = false;
      errorBox.textContent = `برای چپتر ${fmt(chapter)} هنوز تعداد صفحات در اطلاعات اثر ثبت نشده است. تصاویر را از پنل مدیریت اضافه کن تا Reader آن‌ها را با ترتیب درست بارگذاری کند. مسیر مورد انتظار: ${pathFor(1)}`;
      // Never overwrite a saved reading position with zero when pages are not uploaded yet.
      return;
    }

    const pageNumbers = await probePages(pathFor, pageCount);
    const images = [];
    const fragment = document.createDocumentFragment();
    pageNumbers.forEach(number => {
      const img = document.createElement("img");
      img.className = "chapter-image";
      img.src = pathFor(number);
      img.alt = `${m.titleEn} - Chapter ${chapter} - Page ${number}`;
      img.loading = number <= 2 ? "eager" : "lazy";
      img.decoding = "async";
      img.fetchPriority = number <= 2 ? "high" : "auto";
      img.dataset.page = String(number);
      const dimensions = m.pageDimensions?.[String(chapter)]?.[String(number)];
      if (dimensions && Number(dimensions.width) > 0 && Number(dimensions.height) > 0) {
        img.width = Number(dimensions.width);
        img.height = Number(dimensions.height);
        img.style.aspectRatio = `${img.width} / ${img.height}`;
      }
      img.addEventListener("error", () => {
        // Some supplied pages use PNG while the chapter template defaults to JPG.
        if (!img.dataset.pngFallbackTried && /\.jpg$/i.test(img.src)) {
          img.dataset.pngFallbackTried = "true";
          img.src = img.src.replace(/\.jpg$/i, ".png");
          return;
        }
        img.classList.add("image-failed");
        img.alt = `تصویر صفحه ${number} بارگذاری نشد: ${pathFor(number)}`;
        img.setAttribute("aria-label", img.alt);
      });
      fragment.append(img);
      images.push(img);
    });
    imageBox.append(fragment);

    if (saved && Number(saved.position) > 0) {
      const targetPage = Math.max(1, Number(saved.page) || 1);
      const preceding = images.filter(img => Number(img.dataset.page) <= targetPage);
      preceding.forEach(img => { img.loading = "eager"; });
      await Promise.all(preceding.map(decodeImage));
      const target = images.find(img => Number(img.dataset.page) === targetPage) || images[0];
      if (target) {
        const absoluteTop = target.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: Math.max(0, absoluteTop + (Number(saved.pageOffset) || 0)), behavior: "auto" });
      }
    } else if (!history) {
      saveHistory(id, chapter, 0, 1, 0);
    }

    const preloadNext = () => {
      const anchor = visibleImageAnchor(images);
      const current = anchor.page;
      images.filter(img => {
        const page = Number(img.dataset.page);
        return page > current && page <= current + 2;
      }).forEach(img => { img.loading = "eager"; img.fetchPriority = "high"; });
    };
    const save = () => {
      const anchor = visibleImageAnchor(images);
      saveHistory(id, chapter, window.scrollY, anchor.page, anchor.pageOffset);
      preloadNext();
    };
    let timer = 0;
    const scheduleSave = () => { clearTimeout(timer); timer = setTimeout(save, 220); };
    window.addEventListener("scroll", scheduleSave, { passive: true });
    window.addEventListener("pagehide", () => { clearTimeout(timer); save(); }, { once: true });
    preloadNext();

    // Reader toolbar controls
    const header = $(".reader-header");
    let previousY = window.scrollY;
    window.addEventListener("scroll", () => {
      const currentY = window.scrollY;
      if (header && currentY > 110) {
        header.classList.toggle("reader-header-hidden", currentY > previousY + 3);
      } else if (header) header.classList.remove("reader-header-hidden");
      previousY = currentY;
    }, { passive: true });

    $("#reader-fullscreen")?.addEventListener("click", async () => {
      try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
        else await document.exitFullscreen();
      } catch (error) {
        const button = $("#reader-fullscreen");
        if (button) button.title = "حالت تمام‌صفحه در این مرورگر در دسترس نیست.";
      }
    });
    $("#reader-brightness")?.addEventListener("input", event => {
      const value = Math.min(1.25, Math.max(.55, Number(event.target.value) || 1));
      document.documentElement.style.setProperty("--reader-image-brightness", String(value));
    });
  }

  function initInterstitial() {
    const button = $("#continue-button"); if (!button) return;
    const params = new URLSearchParams(location.search), id = params.get("manhwa"), chapter = Number(params.get("chapter"));
    const m = catalog()[id];
    const valid = !!m && Number.isInteger(chapter) && (m.chapters || []).map(Number).includes(chapter);
    const title = $("#transfer-title"), text = $("#transfer-text"), disclosure = $("#ad-disclosure"), slot = $("#ad-slot");
    if (!valid) { title.textContent = "مقصد انتقال معتبر نیست"; text.textContent = "اثر یا شماره چپتر در فهرست محلی پیدا نشد."; button.hidden = true; return; }
    const destination = readerLink(id, chapter); button.href = destination;
    if (!CONFIG.adsEnabled) {
      title.textContent = "آماده انتقال"; text.textContent = `مقصد انتخاب‌شده: ${m.titleFa} · چپتر ${chapter}`;
      disclosure.textContent = "تبلیغات برای توسعه و تست غیرفعال است؛ سرویس تبلیغاتی واقعی متصل نیست.";
      slot.classList.add("ad-disabled"); return;
    }
    const duration = Math.max(1, Number(CONFIG.adDurationSeconds) || 10);
    $("#progress-container").hidden = false; title.textContent = "جایگاه تبلیغات"; disclosure.textContent = "تا پایان زمان تبلیغ، مقصد چپتر حفظ می‌شود.";
    button.classList.add("disabled"); button.setAttribute("aria-disabled", "true"); button.addEventListener("click", event => { if (button.getAttribute("aria-disabled") === "true") event.preventDefault(); });
    let remaining = duration; const progress = $("#progress"), loader = $("#transfer-loader");
    text.textContent = `لطفاً ${remaining} ثانیه صبر کنید`;
    const timer = setInterval(() => {
      remaining -= 1; progress.style.width = `${((duration - remaining) / duration) * 100}%`;
      if (remaining <= 0) {
        clearInterval(timer); loader.hidden = true; text.textContent = "انتقال آماده است.";
        button.classList.remove("disabled"); button.removeAttribute("aria-disabled"); button.textContent = "ورود به چپتر انتخاب‌شده";
      } else text.textContent = `لطفاً ${remaining} ثانیه صبر کنید`;
    }, 1000);
  }

  async function loadCatalog() {
    const response = await fetch("data/manhwas.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`خطای دریافت اطلاعات (${response.status})`);
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("ساختار داده‌های مانهوا معتبر نیست.");
    Object.entries(data).forEach(([id, m]) => {
      if (!m.id) m.id = id;
      if (!Array.isArray(m.chapters)) m.chapters = [];
      if (!Array.isArray(m.genres)) m.genres = [];
      if (!m.chapterPath || !m.chapterPath.includes("{chapter}") || !m.chapterPath.includes("{page}")) throw new Error(`chapterPath برای ${id} معتبر نیست.`);
    });
    window.MANHWAS = data;
  }
  document.addEventListener("DOMContentLoaded", async () => {
    try { await loadCatalog(); }
    catch (error) {
      console.error("ManhwaHub catalog load failed:", error);
      const readerError = $("#reader-error");
      if (readerError) { readerError.hidden = false; readerError.textContent = "اطلاعات مانهوا بارگذاری نشد. سایت را از طریق GitHub Pages یا سرور محلی اجرا کنید."; }
      const catalogTarget = $("#all-manhwa-list");
      if (catalogTarget) { catalogTarget.innerHTML = '<p class="empty-state">اطلاعات آثار در دسترس نیست.</p>'; }
      return;
    }
    try { await window.MHBackend?.pullLibrary?.(); } catch (error) { console.warn("ManhwaHub library sync:", error); }
    initHome(); initCatalog(); initDetails(); initFloatingMenu(); initReader(); initInterstitial();
  });

  window.ManhwaHub = { getHistory, getFavorites, timeAgo, fullTimeAgo, statusFa, typeFa, detailsLink, readerLink, interstitialLink };
})();
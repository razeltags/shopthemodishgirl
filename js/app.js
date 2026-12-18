/**
 * Main storefront logic for The Modish Girl digital lookbook.
 */
(function () {
  "use strict";

  const CFG = window.TMG_CONFIG;
  const CSV = window.TMG_CSV;

  const state = {
    items: [],
    events: [],
    activeCollection: "All",
    activeCategory: "All",
    searchQuery: "",
    availableOnly: false,
    sortBy: "featured",
    selectedItem: null,
  };

  // DOM References
  const el = {
    announcementText: document.getElementById("announcement-text"),
    heroVideo: document.getElementById("hero-video"),
    heroVideoToggle: document.getElementById("hero-video-toggle"),
    resultsCount: document.getElementById("results-count"),
    collectionPills: document.getElementById("collection-pills"),
    searchInput: document.getElementById("search-input"),
    categorySelect: document.getElementById("category-select"),
    sortSelect: document.getElementById("sort-select"),
    availableToggle: document.getElementById("available-only-toggle"),
    productGrid: document.getElementById("product-grid"),
    catalogError: document.getElementById("catalog-error"),
    catalogErrorMsg: document.getElementById("catalog-error-msg"),
    retryBtn: document.getElementById("retry-btn"),
    catalogEmpty: document.getElementById("catalog-empty"),
    resetFiltersBtn: document.getElementById("reset-filters-btn"),
    eventsGrid: document.getElementById("events-grid"),
    refreshBtn: document.getElementById("refresh-inventory-btn"),
    headerIgBtn: document.getElementById("header-ig-btn"),
    footerIgLink: document.getElementById("footer-ig-link"),
    footerFbLink: document.getElementById("footer-fb-link"),
    modal: document.getElementById("product-modal"),
    modalCloseBtn: document.getElementById("modal-close-btn"),
    modalImg: document.getElementById("modal-img"),
    modalImgFallback: document.getElementById("modal-img-fallback"),
    modalStatusBadge: document.getElementById("modal-status-badge"),
    modalId: document.getElementById("modal-id"),
    modalCollection: document.getElementById("modal-collection"),
    modalTitle: document.getElementById("modal-title"),
    modalPrice: document.getElementById("modal-price"),
    modalOriginalPrice: document.getElementById("modal-original-price"),
    modalSaveBadge: document.getElementById("modal-save-badge"),
    modalSize: document.getElementById("modal-size"),
    modalCategory: document.getElementById("modal-category"),
    modalNotesRow: document.getElementById("modal-notes-row"),
    modalNotes: document.getElementById("modal-notes"),
    modalOrderMessage: document.getElementById("modal-order-message"),
    modalIgBtn: document.getElementById("modal-ig-btn"),
    modalFbBtn: document.getElementById("modal-fb-btn"),
    modalCopyOnlyBtn: document.getElementById("modal-copy-only-btn"),
    toast: document.getElementById("toast"),
    toastMessage: document.getElementById("toast-message"),
  };

  let toastTimer = null;

  function formatMoney(amount) {
    if (amount === null || amount === undefined || !Number.isFinite(amount)) {
      return "DM for price";
    }
    const hasDecimals = amount % 1 !== 0;
    const formatted = amount.toLocaleString("en-PH", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    });
    return `${CFG.CURRENCY_SYMBOL}${formatted}`;
  }

  function classifyStatus(rawStatus) {
    const normalized = (rawStatus || "Available").trim().toLowerCase();
    if (normalized.includes("sold")) {
      return { key: "sold", label: rawStatus || "Sold", className: "status-sold" };
    }
    if (normalized.includes("reserve")) {
      return { key: "reserved", label: rawStatus || "Reserved", className: "status-reserved" };
    }
    if (normalized.includes("1 left") || normalized.includes("last") || normalized.includes("low")) {
      return { key: "low", label: rawStatus || "1 Left", className: "status-low" };
    }
    return { key: "available", label: rawStatus || "Available", className: "status-available" };
  }

  function normalizeInventoryRow(row, index) {
    const price = CSV.parsePrice(row["Price"]);
    const salePrice = CSV.parsePrice(row["Sale Price"]);
    const hasSale = price !== null && salePrice !== null && salePrice > 0 && salePrice < price;
    const effectivePrice = hasSale ? salePrice : price;
    const savings = hasSale ? price - salePrice : 0;
    const statusInfo = classifyStatus(row["Status"]);
    const photo = CSV.normalizePhotoUrl(row["Photo URL"]);

    return {
      orderIndex: index,
      id: row["ID"] || `TMG-${index + 1}`,
      name: row["Item Name"] || "Untitled Piece",
      collection: row["Collection"] || "New Drops",
      category: row["Category"] || "RTW",
      price,
      salePrice,
      hasSale,
      effectivePrice,
      savings,
      size: row["Size"] || "Free Size",
      statusInfo,
      photo,
      notes: row["Notes"] || "",
    };
  }

  function normalizeEventRow(row) {
    const activeVal = (row["Active"] || "").trim().toLowerCase();
    const isActive = activeVal === "yes" || activeVal === "true" || activeVal === "1";
    return {
      type: (row["Type"] || "Event").trim(),
      title: (row["Title"] || "").trim(),
      date: (row["Date"] || "").trim(),
      location: (row["Location"] || "").trim(),
      details: (row["Details"] || "").trim(),
      isActive,
    };
  }

  function showToast(message) {
    el.toastMessage.textContent = message;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 3200);
  }

  function copyTextImmediate(text) {
    let copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => {});
      copied = true;
    }

    if (!copied) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand("copy");
      } catch (_) {
        copied = false;
      }
      document.body.removeChild(textarea);
    }

    return copied;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fall through to legacy textarea copy
      }
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  function buildOrderMessage(item) {
    const priceText = item.effectivePrice !== null ? ` (${formatMoney(item.effectivePrice)})` : "";
    if (item.statusInfo.key === "sold") {
      return `Hi The Modish Girl! I saw ${item.name} [${item.id}]${priceText} is sold—do you have similar pieces coming in?`;
    }
    return `Hi The Modish Girl! Is ${item.name} [${item.id}]${priceText} still available?`;
  }

  function attachImageWithFallback(imgEl, fallbackEl, photo) {
    imgEl.classList.remove("is-hidden");
    fallbackEl.classList.add("is-hidden");

    if (!photo.primary) {
      imgEl.classList.add("is-hidden");
      fallbackEl.classList.remove("is-hidden");
      return;
    }

    let triedFallback = false;
    imgEl.onerror = () => {
      if (!triedFallback && photo.fallback) {
        triedFallback = true;
        imgEl.src = photo.fallback;
      } else {
        imgEl.classList.add("is-hidden");
        fallbackEl.classList.remove("is-hidden");
      }
    };
    imgEl.src = photo.primary;
  }

  function renderAnnouncementBar() {
    const active = state.events.filter((e) => e.isActive);
    const banner =
      active.find((e) => e.type.toLowerCase() === "banner") ||
      active.find((e) => e.type.toLowerCase() === "promo") ||
      active[0];

    if (!banner) return;

    const parts = [banner.title];
    if (banner.date) parts.push(banner.date);
    if (banner.location) parts.push(banner.location);
    el.announcementText.textContent = parts.join(" • ");
  }

  function renderCollectionPills() {
    const collections = [];
    const seen = new Set();

    for (const item of state.items) {
      if (item.collection && !seen.has(item.collection)) {
        seen.add(item.collection);
        collections.push(item.collection);
      }
    }

    const hasSales = state.items.some((i) => i.hasSale);
    const pillNames = ["All"];
    if (hasSales) pillNames.push("On Sale");
    pillNames.push(...collections);

    if (!pillNames.includes(state.activeCollection)) {
      state.activeCollection = "All";
    }

    el.collectionPills.innerHTML = "";
    for (const name of pillNames) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pill-btn${state.activeCollection === name ? " is-active" : ""}`;
      btn.textContent = name;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(state.activeCollection === name));
      btn.addEventListener("click", () => {
        state.activeCollection = name;
        renderCollectionPills();
        renderCatalog();
      });
      el.collectionPills.appendChild(btn);
    }
  }

  function renderCategoryOptions() {
    const categories = Array.from(new Set(state.items.map((i) => i.category).filter(Boolean)));
    el.categorySelect.innerHTML = '<option value="All">All Categories</option>';
    for (const cat of categories) {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      el.categorySelect.appendChild(opt);
    }
    el.categorySelect.value = categories.includes(state.activeCategory) ? state.activeCategory : "All";
  }

  function getFilteredItems() {
    const q = state.searchQuery.trim().toLowerCase();

    const filtered = state.items.filter((item) => {
      if (state.activeCollection === "On Sale" && !item.hasSale) return false;
      if (
        state.activeCollection !== "All" &&
        state.activeCollection !== "On Sale" &&
        item.collection !== state.activeCollection
      ) {
        return false;
      }

      if (state.activeCategory !== "All" && item.category !== state.activeCategory) {
        return false;
      }

      if (
        state.availableOnly &&
        item.statusInfo.key !== "available" &&
        item.statusInfo.key !== "low"
      ) {
        return false;
      }

      if (q) {
        const haystack = [item.id, item.name, item.collection, item.category, item.size, item.notes]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    if (state.sortBy === "price-asc") {
      filtered.sort((a, b) => (a.effectivePrice ?? Infinity) - (b.effectivePrice ?? Infinity));
    } else if (state.sortBy === "price-desc") {
      filtered.sort((a, b) => (b.effectivePrice ?? -Infinity) - (a.effectivePrice ?? -Infinity));
    } else {
      filtered.sort((a, b) => a.orderIndex - b.orderIndex);
    }

    return filtered;
  }

  function renderCatalog() {
    const items = getFilteredItems();
    el.resultsCount.textContent = `Showing ${items.length} of ${state.items.length} pieces`;

    el.productGrid.innerHTML = "";
    el.catalogEmpty.classList.toggle("is-hidden", items.length > 0 || state.items.length === 0);

    for (const item of items) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `product-card${item.statusInfo.key === "sold" ? " is-sold" : ""}`;
      card.addEventListener("click", () => openModal(item));

      // Media
      const media = document.createElement("div");
      media.className = "product-media";

      const img = document.createElement("img");
      img.alt = item.name;
      img.loading = "lazy";

      const fallback = document.createElement("div");
      fallback.className = "img-fallback is-hidden";
      fallback.textContent = item.name;

      attachImageWithFallback(img, fallback, item.photo);

      const badgesTop = document.createElement("div");
      badgesTop.className = "card-badges-top";

      const statusBadge = document.createElement("span");
      statusBadge.className = `status-badge ${item.statusInfo.className}`;
      statusBadge.textContent = item.statusInfo.label;
      badgesTop.appendChild(statusBadge);

      if (item.hasSale && item.savings > 0) {
        const saveBadge = document.createElement("span");
        saveBadge.className = "save-badge";
        saveBadge.textContent = `SAVE ${formatMoney(item.savings)}`;
        badgesTop.appendChild(saveBadge);
      }

      media.appendChild(img);
      media.appendChild(fallback);
      media.appendChild(badgesTop);

      // Body
      const body = document.createElement("div");
      body.className = "product-body";

      const meta = document.createElement("div");
      meta.className = "product-meta";

      const colSpan = document.createElement("span");
      colSpan.className = "product-collection";
      colSpan.textContent = item.collection;

      const idSpan = document.createElement("span");
      idSpan.textContent = item.id;

      meta.appendChild(colSpan);
      meta.appendChild(idSpan);

      const title = document.createElement("h3");
      title.className = "product-title";
      title.textContent = item.name;

      const size = document.createElement("p");
      size.className = "product-size";
      size.textContent = item.size;

      const footer = document.createElement("div");
      footer.className = "product-footer";

      const priceGroup = document.createElement("div");
      priceGroup.className = "price-group";

      const currentPrice = document.createElement("span");
      currentPrice.className = "price-current";
      currentPrice.textContent = formatMoney(item.effectivePrice);
      priceGroup.appendChild(currentPrice);

      if (item.hasSale) {
        const origPrice = document.createElement("span");
        origPrice.className = "price-original";
        origPrice.textContent = formatMoney(item.price);
        priceGroup.appendChild(origPrice);
      }

      const hint = document.createElement("span");
      hint.className = "card-action-hint";
      hint.textContent = item.statusInfo.key === "sold" ? "View →" : "Reserve →";

      footer.appendChild(priceGroup);
      footer.appendChild(hint);

      body.appendChild(meta);
      body.appendChild(title);
      body.appendChild(size);
      body.appendChild(footer);

      card.appendChild(media);
      card.appendChild(body);
      el.productGrid.appendChild(card);
    }
  }

  function renderEvents() {
    const activeEvents = state.events.filter((e) => e.isActive);
    el.eventsGrid.innerHTML = "";

    if (activeEvents.length === 0) {
      const empty = document.createElement("div");
      empty.className = "event-card";
      empty.innerHTML = `
        <span class="event-type-pill">Stay Tuned</span>
        <h3 class="event-title">New Cebu Pop-Up Dates Coming Soon</h3>
        <p class="event-details">Follow @${CFG.INSTAGRAM_HANDLE} on Instagram for our next schedule at The Hub, Ukay ta Bai, or Papi and Friends.</p>
      `;
      el.eventsGrid.appendChild(empty);
      return;
    }

    for (const ev of activeEvents) {
      const isPromo = ev.type.toLowerCase() === "promo" || ev.type.toLowerCase() === "banner";
      const card = document.createElement("article");
      card.className = `event-card${isPromo ? " is-promo" : ""}`;

      const pill = document.createElement("span");
      pill.className = "event-type-pill";
      pill.textContent = ev.type || "Event";

      const title = document.createElement("h3");
      title.className = "event-title";
      title.textContent = ev.title;

      const meta = document.createElement("div");
      meta.className = "event-meta";

      if (ev.date) {
        const dateRow = document.createElement("div");
        dateRow.className = "event-meta-item";
        dateRow.innerHTML = `
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
            <line x1="16" y1="2" x2="16" y2="6"></line>
            <line x1="8" y1="2" x2="8" y2="6"></line>
            <line x1="3" y1="10" x2="21" y2="10"></line>
          </svg>
        `;
        const dateSpan = document.createElement("span");
        dateSpan.textContent = ev.date;
        dateRow.appendChild(dateSpan);
        meta.appendChild(dateRow);
      }

      if (ev.location) {
        const locRow = document.createElement("div");
        locRow.className = "event-meta-item";
        locRow.innerHTML = `
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
        `;
        const locSpan = document.createElement("span");
        locSpan.textContent = ev.location;
        locRow.appendChild(locSpan);
        meta.appendChild(locRow);
      }

      const details = document.createElement("p");
      details.className = "event-details";
      details.textContent = ev.details;

      card.appendChild(pill);
      card.appendChild(title);
      if (meta.childElementCount > 0) card.appendChild(meta);
      if (ev.details) card.appendChild(details);

      el.eventsGrid.appendChild(card);
    }
  }

  function openModal(item) {
    state.selectedItem = item;
    attachImageWithFallback(el.modalImg, el.modalImgFallback, item.photo);
    el.modalImg.alt = item.name;

    el.modalStatusBadge.className = `status-badge ${item.statusInfo.className}`;
    el.modalStatusBadge.textContent = item.statusInfo.label;

    el.modalId.textContent = item.id;
    el.modalCollection.textContent = item.collection;
    el.modalTitle.textContent = item.name;
    el.modalPrice.textContent = formatMoney(item.effectivePrice);

    if (item.hasSale) {
      el.modalOriginalPrice.textContent = formatMoney(item.price);
      el.modalOriginalPrice.classList.remove("is-hidden");
      el.modalSaveBadge.textContent = `SAVE ${formatMoney(item.savings)}`;
      el.modalSaveBadge.classList.remove("is-hidden");
    } else {
      el.modalOriginalPrice.classList.add("is-hidden");
      el.modalSaveBadge.classList.add("is-hidden");
    }

    el.modalSize.textContent = item.size;
    el.modalCategory.textContent = item.category;

    if (item.notes) {
      el.modalNotes.textContent = item.notes;
      el.modalNotesRow.classList.remove("is-hidden");
    } else {
      el.modalNotesRow.classList.add("is-hidden");
    }

    const msg = buildOrderMessage(item);
    el.modalOrderMessage.textContent = msg;
    el.modalFbBtn.href = `${CFG.MESSENGER_URL}?text=${encodeURIComponent(msg)}`;

    if (item.statusInfo.key === "sold") {
      el.modalFbBtn.textContent = "Ask for Similar Pieces on Messenger";
      el.modalIgBtn.textContent = "Ask on Instagram";
    } else {
      el.modalFbBtn.textContent = "Message on Messenger";
      el.modalIgBtn.textContent = "Copy & Open Instagram";
    }

    el.modal.hidden = false;
    document.body.style.overflow = "hidden";
    el.modalCloseBtn.focus();
  }

  function closeModal() {
    el.modal.hidden = true;
    document.body.style.overflow = "";
    state.selectedItem = null;
  }

  async function fetchSheetCsv(url, bustCache) {
    const requestUrl = bustCache ? `${url}&_t=${Date.now()}` : url;
    const response = await fetch(requestUrl, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Sheet returned HTTP ${response.status}`);
    }
    return response.text();
  }

  async function loadAllData(bustCache = false) {
    el.catalogError.classList.add("is-hidden");
    el.resultsCount.textContent = "Syncing with Google Sheets…";

    try {
      const [inventoryText, eventsText] = await Promise.all([
        fetchSheetCsv(CFG.INVENTORY_CSV_URL, bustCache),
        fetchSheetCsv(CFG.EVENTS_CSV_URL, bustCache),
      ]);

      const rawInventory = CSV.parseCSV(inventoryText);
      const rawEvents = CSV.parseCSV(eventsText);

      state.items = rawInventory.map(normalizeInventoryRow);
      state.events = rawEvents.map(normalizeEventRow);

      renderAnnouncementBar();
      renderCollectionPills();
      renderCategoryOptions();
      renderCatalog();
      renderEvents();
    } catch (err) {
      el.productGrid.innerHTML = "";
      el.resultsCount.textContent = "Unable to load catalog";
      el.catalogErrorMsg.textContent = `Could not sync Google Sheets (${err.message}).`;
      el.catalogError.classList.remove("is-hidden");
    }
  }

  function bindEvents() {
    el.headerIgBtn.href = CFG.INSTAGRAM_URL;
    el.footerIgLink.href = CFG.INSTAGRAM_URL;
    el.footerFbLink.href = CFG.FACEBOOK_URL;
    el.modalIgBtn.href = CFG.INSTAGRAM_DM_URL;
    el.modalFbBtn.href = CFG.MESSENGER_URL;

    el.searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderCatalog();
    });

    el.categorySelect.addEventListener("change", (e) => {
      state.activeCategory = e.target.value;
      renderCatalog();
    });

    el.sortSelect.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderCatalog();
    });

    el.availableToggle.addEventListener("change", (e) => {
      state.availableOnly = e.target.checked;
      renderCatalog();
    });

    el.resetFiltersBtn.addEventListener("click", () => {
      state.activeCollection = "All";
      state.activeCategory = "All";
      state.searchQuery = "";
      state.availableOnly = false;
      state.sortBy = "featured";

      el.searchInput.value = "";
      el.categorySelect.value = "All";
      el.sortSelect.value = "featured";
      el.availableToggle.checked = false;

      renderCollectionPills();
      renderCatalog();
    });

    el.retryBtn.addEventListener("click", () => loadAllData(true));
    el.refreshBtn.addEventListener("click", async () => {
      showToast("Refreshing live inventory…");
      await loadAllData(true);
      showToast("Inventory synced!");
    });

    el.modalCloseBtn.addEventListener("click", closeModal);
    el.modal.addEventListener("click", (e) => {
      if (e.target === el.modal) closeModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !el.modal.hidden) {
        closeModal();
      }
    });

    el.modalIgBtn.addEventListener("click", () => {
      if (!state.selectedItem) return;
      const msg = buildOrderMessage(state.selectedItem);
      const copied = copyTextImmediate(msg);
      showToast(
        copied
          ? "Copied! Tap Message & paste in IG."
          : "Opening @shopthemodishgirl—mention item ID to reserve."
      );
    });

    el.modalFbBtn.addEventListener("click", () => {
      if (!state.selectedItem) return;
      const msg = buildOrderMessage(state.selectedItem);
      const copied = copyTextImmediate(msg);
      showToast(
        copied
          ? "Opening Messenger—message also copied!"
          : "Opening Messenger—mention item ID to reserve."
      );
    });

    el.modalCopyOnlyBtn.addEventListener("click", async () => {
      if (!state.selectedItem) return;
      const msg = buildOrderMessage(state.selectedItem);
      const copied = await copyText(msg);
      showToast(copied ? "Order message copied to clipboard!" : "Select and copy the text above.");
    });

    if (el.heroVideo && el.heroVideoToggle) {
      el.heroVideo.muted = true;
      const prefersReducedMotion =
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const syncVideoButton = (isPaused) => {
        el.heroVideoToggle.textContent = isPaused ? "Play film" : "Pause film";
        el.heroVideoToggle.setAttribute(
          "aria-label",
          isPaused ? "Play background film" : "Pause background film"
        );
      };

      if (prefersReducedMotion) {
        el.heroVideo.pause();
        syncVideoButton(true);
      }

      el.heroVideoToggle.addEventListener("click", () => {
        if (el.heroVideo.paused) {
          el.heroVideo.play().catch(() => {});
          syncVideoButton(false);
        } else {
          el.heroVideo.pause();
          syncVideoButton(true);
        }
      });
    }
  }

  bindEvents();
  loadAllData(false);
})();

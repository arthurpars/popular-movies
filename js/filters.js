// filters.js — manages the sidebar filter panel and emits a filtersChanged event
// when the user clicks Search. app.js listens for that event to reload movies.

const MOBILE_BREAKPOINT = 960;

// Single source of truth for all filter values.
// Mutated by individual controls, then snapshotted when Search is clicked.
const filterState = {
  sortBy: "popularity.desc",
  genres: [],
  releaseDateFrom: "",
  releaseDateTo: "",
  searchAllReleases: true,
  releaseTypes: [], // 1=Premiere 2=Theatrical(Ltd) 3=Theatrical 4=Digital 5=Physical 6=TV
  scoreMin: 0,
  scoreMax: 10,
  minVotes: 0,
  runtimeMin: 0,
  runtimeMax: 400,
  language: "all",
  country: "",
  keywords: [], // each entry is { id, name }
};

// Snapshot of the last applied state. isDirty() compares filterState against
// this so the Search button activates whenever the UI differs from what is
// currently displayed — not just from the hardcoded defaults.
let appliedState = {
  sortBy: "popularity.desc",
  genres: [],
  releaseDateFrom: "",
  releaseDateTo: "",
  searchAllReleases: true,
  releaseTypes: [],
  scoreMin: 0,
  scoreMax: 10,
  minVotes: 0,
  runtimeMin: 0,
  runtimeMax: 400,
  language: "all",
  country: "",
  keywords: [],
};

// ── Custom Kendo-like slider ──────────────────────────────────────────────────
// Matches the DOM structure and visual style of TMDB's real Kendo UI sliders.
// Supports both single-handle and dual-handle (range) modes.

class CustomSlider {
  constructor(config) {
    this.cfg = {
      min: 0,
      max: 10,
      step: 1,
      startValue: 0,
      endValue: 10,
      dual: true,
      grayTrack: false,
      labelValues: null,
      formatTooltip: null,
      onStartChange: null,
      onEndChange: null,
      ...config,
    };

    this.startVal = this.cfg.startValue;
    this.endVal = this.cfg.endValue;
    this.container = document.getElementById(this.cfg.containerId);
    if (!this.container) return;

    this._build();
    this._updateVisuals();
  }

  _build() {
    const c = this.cfg;
    const steps = Math.round((c.max - c.min) / c.step);

    this.container.innerHTML = "";

    const slider = document.createElement("div");
    slider.className = "k-slider k-slider-horizontal";

    const wrap = document.createElement("div");
    wrap.className = "k-slider-track-wrap";
    this._wrap = wrap;

    // Tick list comes before the track in Kendo's actual DOM structure
    const ul = document.createElement("ul");
    ul.className = "k-reset k-slider-items";
    ul.setAttribute("role", "presentation");

    for (let i = 0; i <= steps; i++) {
      const val = c.min + i * c.step;
      const isFirst = i === 0;
      const isLast = i === steps;
      const isLarge = c.labelValues
        ? c.labelValues.includes(val)
        : isFirst || isLast;

      const li = document.createElement("li");
      let cls = "k-tick";
      if (isLarge) cls += " k-tick-large";
      if (isFirst) cls += " k-first";
      if (isLast) cls += " k-last";
      li.className = cls;
      li.setAttribute("title", val);

      if (isLarge) {
        const lbl = document.createElement("span");
        lbl.className = "k-label";
        lbl.textContent = val;
        li.appendChild(lbl);
      }

      ul.appendChild(li);
    }
    wrap.appendChild(ul);

    // Track bar with selection fill
    const track = document.createElement("div");
    track.className =
      "k-slider-track" + (c.grayTrack ? " k-slider-track--gray" : "");
    this._track = track;

    const sel = document.createElement("div");
    sel.className = "k-slider-selection";
    this._sel = sel;
    track.appendChild(sel);

    // Start (or only) handle
    const sh = document.createElement("span");
    sh.className = "k-draghandle";
    sh.setAttribute("tabindex", "0");
    sh.setAttribute("title", "drag");
    sh.setAttribute("role", "slider");
    sh.setAttribute("aria-valuemin", c.min);
    sh.setAttribute("aria-valuemax", c.max);
    sh.setAttribute("aria-valuenow", this.startVal);
    sh.setAttribute("data-role", "draggable");
    this._startHandle = sh;
    track.appendChild(sh);

    if (c.dual) {
      const eh = document.createElement("span");
      eh.className = "k-draghandle";
      eh.setAttribute("tabindex", "0");
      eh.setAttribute("title", "drag");
      eh.setAttribute("role", "slider");
      eh.setAttribute("aria-valuemin", c.min);
      eh.setAttribute("aria-valuemax", c.max);
      eh.setAttribute("aria-valuenow", this.endVal);
      eh.setAttribute("data-role", "draggable");
      this._endHandle = eh;
      track.appendChild(eh);
    }

    wrap.appendChild(track);

    if (this.cfg.formatTooltip) {
      const tooltip = document.createElement("div");
      tooltip.className = "k-slider-tooltip";
      tooltip.style.display = "none";
      this._tooltip = tooltip;
      wrap.appendChild(tooltip);
    }

    slider.appendChild(wrap);
    this.container.appendChild(slider);

    this._setupDrag();
    this._setupKeyboard();
  }

  // Converts a value to a percentage position along the track
  _pct(val) {
    return ((val - this.cfg.min) / (this.cfg.max - this.cfg.min)) * 100;
  }

  // Snaps a raw value to the nearest step
  _snap(val) {
    const c = this.cfg;
    const snapped = Math.round((val - c.min) / c.step) * c.step + c.min;
    return Math.max(c.min, Math.min(c.max, snapped));
  }

  // Converts a mouse/touch X coordinate to a slider value
  _valFromX(clientX) {
    const rect = this._track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return this._snap(this.cfg.min + ratio * (this.cfg.max - this.cfg.min));
  }

  _updateVisuals() {
    const startPct = this._pct(this.startVal);
    this._startHandle.style.left = startPct + "%";
    this._startHandle.setAttribute("aria-valuenow", this.startVal);

    if (this.cfg.dual) {
      const endPct = this._pct(this.endVal);
      this._endHandle.style.left = endPct + "%";
      this._endHandle.setAttribute("aria-valuenow", this.endVal);
      this._sel.style.left = startPct + "%";
      this._sel.style.width = endPct - startPct + "%";

      // When both handles overlap at max, start handle on top so it can be dragged left.
      // When both overlap at min, end handle on top so it can be dragged right.
      if (this.startVal === this.endVal) {
        const atMin = this.startVal === this.cfg.min;
        this._startHandle.style.zIndex = atMin ? "1" : "2";
        this._endHandle.style.zIndex = atMin ? "2" : "1";
      } else {
        this._startHandle.style.zIndex = "";
        this._endHandle.style.zIndex = "";
      }
    } else {
      this._sel.style.left = "0%";
      this._sel.style.width = startPct + "%";
    }

    if (this._tooltip && this.cfg.formatTooltip) {
      this._tooltip.textContent = this.cfg.formatTooltip(
        this.startVal,
        this.endVal,
      );
      const midPct = this.cfg.dual
        ? (this._pct(this.startVal) + this._pct(this.endVal)) / 2
        : this._pct(this.startVal);
      this._tooltip.style.left = midPct + "%";
    }
  }

  _setupDrag() {
    const dragHandle = (handle, isStart) => {
      const onMove = (clientX) => {
        const newVal = this._valFromX(clientX);
        if (isStart) {
          this.startVal = newVal;
          if (this.cfg.dual && this.startVal > this.endVal) {
            this.endVal = this.startVal;
            this.cfg.onEndChange?.(this.endVal);
          }
          this.cfg.onStartChange?.(this.startVal);
        } else {
          this.endVal = newVal;
          if (this.endVal < this.startVal) {
            this.startVal = this.endVal;
            this.cfg.onStartChange?.(this.startVal);
          }
          this.cfg.onEndChange?.(this.endVal);
        }
        this._updateVisuals();
      };

      handle.addEventListener("mousedown", (e) => {
        e.preventDefault();
        if (this._tooltip) this._tooltip.style.display = "block";
        const mm = (e) => onMove(e.clientX);
        const mu = () => {
          if (this._tooltip) this._tooltip.style.display = "none";
          document.removeEventListener("mousemove", mm);
          document.removeEventListener("mouseup", mu);
        };
        document.addEventListener("mousemove", mm);
        document.addEventListener("mouseup", mu);
      });

      handle.addEventListener(
        "touchstart",
        (e) => {
          e.preventDefault();
          if (this._tooltip) this._tooltip.style.display = "block";
          const tm = (e) => onMove(e.touches[0].clientX);
          const te = () => {
            if (this._tooltip) this._tooltip.style.display = "none";
            document.removeEventListener("touchmove", tm);
            document.removeEventListener("touchend", te);
          };
          document.addEventListener("touchmove", tm, { passive: false });
          document.addEventListener("touchend", te);
        },
        { passive: false },
      );
    };

    dragHandle(this._startHandle, true);
    if (this.cfg.dual && this._endHandle) dragHandle(this._endHandle, false);
  }

  _setupKeyboard() {
    const keyHandle = (handle, isStart) => {
      handle.addEventListener("keydown", (e) => {
        let val = isStart ? this.startVal : this.endVal;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") val += this.cfg.step;
        if (e.key === "ArrowLeft" || e.key === "ArrowDown")
          val -= this.cfg.step;
        val = this._snap(val);

        if (isStart) {
          this.startVal = val;
          if (this.cfg.dual && this.startVal > this.endVal) {
            this.endVal = this.startVal;
            this.cfg.onEndChange?.(this.endVal);
          }
          this.cfg.onStartChange?.(this.startVal);
        } else {
          this.endVal = val;
          if (this.endVal < this.startVal) {
            this.startVal = this.endVal;
            this.cfg.onStartChange?.(this.startVal);
          }
          this.cfg.onEndChange?.(this.endVal);
        }
        this._updateVisuals();
        e.preventDefault();
      });
    };

    keyHandle(this._startHandle, true);
    if (this.cfg.dual && this._endHandle) keyHandle(this._endHandle, false);
  }
}

// ── Panel collapse / expand ───────────────────────────────────────────────────

function initPanelToggles() {
  document.querySelectorAll(".filter-panel__header").forEach((header) => {
    header.addEventListener("click", () => {
      const body = header.nextElementSibling;
      const chevron = header.querySelector(".filter-panel__chevron");
      const isOpen = body.classList.toggle("filter-panel__body--open");
      chevron?.classList.toggle("filter-panel__chevron--open", isOpen);
      header.setAttribute("aria-expanded", isOpen);
    });
  });
}

// ── Sort dropdown ─────────────────────────────────────────────────────────────

function initSortControl() {
  new CustomSelect({
    targetId: "js-sort-select",
    searchable: false,
    options: [
      { value: "popularity.desc", label: "Popularity Descending" },
      { value: "popularity.asc", label: "Popularity Ascending" },
      { value: "vote_average.desc", label: "Rating Descending" },
      { value: "vote_average.asc", label: "Rating Ascending" },
      { value: "primary_release_date.desc", label: "Release Date Descending" },
      { value: "primary_release_date.asc", label: "Release Date Ascending" },
      { value: "title.asc", label: "Title (A–Z)" },
      { value: "title.desc", label: "Title (Z–A)" },
    ],
    placeholder: "Popularity Descending",
    onChange: (value) => {
      filterState.sortBy = value;
      markDirty();
    },
  });
}

// ── Genre pills ───────────────────────────────────────────────────────────────

function toggleGenre(genreId) {
  const active = new Set(filterState.genres);
  active.has(genreId) ? active.delete(genreId) : active.add(genreId);
  filterState.genres = Array.from(active);
  markDirty();

  document.querySelectorAll(".genre-list__item").forEach((pill) => {
    const id = parseInt(pill.dataset.genreId, 10);
    const isActive = active.has(id);
    pill.classList.toggle("genre-list__item--active", isActive);
    pill.setAttribute("aria-pressed", isActive);
  });
}

// ── Release dates ─────────────────────────────────────────────────────────────

function initDateRangeControls() {
  const fromInput = document.getElementById("js-date-from");
  const toInput = document.getElementById("js-date-to");
  const allReleasesChk = document.getElementById("js-search-all-releases");
  const releaseTypesDiv = document.getElementById("js-release-types");
  const allCountriesChk = document.getElementById("js-search-all-countries");
  const countrySelector = document.getElementById("js-country-selector");

  // Toggling "Search all releases?" shows/hides the whole release-type section
  allReleasesChk?.addEventListener("change", () => {
    filterState.searchAllReleases = allReleasesChk.checked;
    if (releaseTypesDiv)
      releaseTypesDiv.style.display = allReleasesChk.checked ? "none" : "block";
    updateReleaseTypes();
  });

  // Toggling "Search all countries?" shows/hides the country selector but keeps type checkboxes
  allCountriesChk?.addEventListener("change", () => {
    const allCountries = allCountriesChk.checked;
    if (countrySelector)
      countrySelector.style.display = allCountries ? "none" : "block";
    if (allCountries) filterState.country = "";
    updateReleaseTypes();
    markDirty();
  });

  releaseTypesDiv
    ?.querySelectorAll(".filter-checkbox__input[value]")
    .forEach((chk) => {
      chk.addEventListener("change", updateReleaseTypes);
    });

  function updateReleaseTypes() {
    if (filterState.searchAllReleases) {
      filterState.releaseTypes = [];
      markDirty();
      return;
    }
    filterState.releaseTypes = [];
    releaseTypesDiv
      ?.querySelectorAll(".filter-checkbox__input[value]:checked")
      .forEach((chk) => {
        filterState.releaseTypes.push(parseInt(chk.value, 10));
      });
    markDirty();
  }

  fromInput?.addEventListener("change", () => {
    if (toInput?.value && fromInput.value > toInput.value) {
      fromInput.value = toInput.value;
    }
    if (toInput) toInput.min = fromInput.value;
    filterState.releaseDateFrom = fromInput.value;
    markDirty();
  });
  toInput?.addEventListener("change", () => {
    if (fromInput?.value && toInput.value < fromInput.value) {
      toInput.value = fromInput.value;
    }
    if (fromInput) fromInput.max = toInput.value;
    filterState.releaseDateTo = toInput.value;
    markDirty();
  });
}

// ── Sliders ───────────────────────────────────────────────────────────────────

function initScoreSlider() {
  new CustomSlider({
    containerId: "js-score-slider",
    min: 0,
    max: 10,
    step: 1,
    startValue: 0,
    endValue: 10,
    dual: true,
    grayTrack: false,
    labelValues: [0, 5, 10],
    formatTooltip: (s, e) => `Rated ${s} - ${e}`,
    onStartChange: (v) => {
      filterState.scoreMin = v;
      markDirty();
    },
    onEndChange: (v) => {
      filterState.scoreMax = v;
      markDirty();
    },
  });
}

function initMinVotesSlider() {
  new CustomSlider({
    containerId: "js-votes-slider",
    min: 0,
    max: 500,
    step: 50,
    startValue: 0,
    dual: false,
    grayTrack: true,
    labelValues: [0, 100, 200, 300, 400, 500],
    formatTooltip: (v) => `${v}`,
    onStartChange: (v) => {
      filterState.minVotes = v;
      markDirty();
    },
  });
}

function initRuntimeSlider() {
  // Max is 400 to match TMDB — the last labeled tick is 360, but the track goes to 400
  new CustomSlider({
    containerId: "js-runtime-slider",
    min: 0,
    max: 400,
    step: 15,
    startValue: 0,
    endValue: 400,
    dual: true,
    grayTrack: false,
    labelValues: [0, 120, 240, 360],
    formatTooltip: (s, e) => `${s} - ${e} mins`,
    onStartChange: (v) => {
      filterState.runtimeMin = v;
      markDirty();
    },
    onEndChange: (v) => {
      filterState.runtimeMax = v;
      markDirty();
    },
  });
}

// ── Keyword search with autocomplete ─────────────────────────────────────────

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function addKeyword(keyword) {
  if (filterState.keywords.some((kw) => kw.id === keyword.id)) return;
  filterState.keywords.push(keyword);
  renderKeywordTags();
  markDirty();
}

function removeKeyword(keywordId) {
  filterState.keywords = filterState.keywords.filter(
    (kw) => kw.id !== keywordId,
  );
  renderKeywordTags();
  markDirty();
}

function renderKeywordTags() {
  const container = document.getElementById("js-keyword-tags");
  if (!container) return;
  container.innerHTML = "";
  filterState.keywords.forEach((kw) => {
    const tag = document.createElement("span");
    tag.className = "keyword-tags__tag";
    tag.innerHTML = `${kw.name}<span class="keyword-tags__remove" data-keyword-id="${kw.id}" aria-label="Remove ${kw.name}" role="button">✕</span>`;
    tag
      .querySelector(".keyword-tags__remove")
      .addEventListener("click", () => removeKeyword(kw.id));
    container.appendChild(tag);
  });
}

function initKeywordSearch() {
  const input = document.getElementById("js-keyword-input");
  const suggestions = document.getElementById("js-keyword-suggestions");
  if (!input || !suggestions) return;

  const doSearch = debounce(async (query) => {
    if (query.trim().length < 2) {
      closeSuggestions();
      return;
    }
    try {
      renderSuggestions(await window.TMDBApi.searchKeywords(query));
    } catch {
      closeSuggestions();
    }
  }, 350);

  input.addEventListener("input", () => doSearch(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSuggestions();
  });
  document.addEventListener("click", (e) => {
    if (!input.contains(e.target) && !suggestions.contains(e.target))
      closeSuggestions();
  });

  function renderSuggestions(keywords) {
    suggestions.innerHTML = "";
    if (!keywords.length) {
      closeSuggestions();
      return;
    }
    keywords.forEach((kw) => {
      const item = document.createElement("div");
      item.className = "keyword-search__suggestion";
      item.textContent = kw.name;
      item.setAttribute("role", "option");
      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        addKeyword(kw);
        input.value = "";
        closeSuggestions();
      });
      suggestions.appendChild(item);
    });
    suggestions.classList.add("keyword-search__suggestions--open");
  }

  function closeSuggestions() {
    suggestions.classList.remove("keyword-search__suggestions--open");
    suggestions.innerHTML = "";
  }
}

// ── Search button state ───────────────────────────────────────────────────────

function isDirty() {
  return (
    filterState.sortBy !== appliedState.sortBy ||
    filterState.releaseDateFrom !== appliedState.releaseDateFrom ||
    filterState.releaseDateTo !== appliedState.releaseDateTo ||
    filterState.scoreMin !== appliedState.scoreMin ||
    filterState.scoreMax !== appliedState.scoreMax ||
    filterState.minVotes !== appliedState.minVotes ||
    filterState.runtimeMin !== appliedState.runtimeMin ||
    filterState.runtimeMax !== appliedState.runtimeMax ||
    filterState.language !== appliedState.language ||
    filterState.country !== appliedState.country ||
    filterState.searchAllReleases !== appliedState.searchAllReleases ||
    JSON.stringify([...filterState.genres].sort()) !==
      JSON.stringify([...appliedState.genres].sort()) ||
    JSON.stringify([...filterState.releaseTypes].sort()) !==
      JSON.stringify([...appliedState.releaseTypes].sort()) ||
    JSON.stringify(filterState.keywords.map((k) => k.id).sort()) !==
      JSON.stringify(appliedState.keywords.map((k) => k.id).sort())
  );
}

let hasUnappliedChanges = false;

function markDirty() {
  hasUnappliedChanges = true;
  updateSearchButtonState();
}

function markClean() {
  appliedState = {
    ...filterState,
    genres: [...filterState.genres],
    releaseTypes: [...filterState.releaseTypes],
    keywords: [...filterState.keywords],
  };
  hasUnappliedChanges = false;
  updateSearchButtonState();
}

function updateSearchButtonState() {
  const dirty = isDirty();
  const btn = document.getElementById("js-search-btn");
  if (btn) btn.classList.toggle("filter-panel__search-btn--inactive", !dirty);
  updateStickyBar();
}

function updateStickyBar() {
  const bar = document.getElementById("js-sticky-search-bar");
  if (!bar) return;
  bar.classList.toggle(
    "sticky-search-bar--visible",
    hasUnappliedChanges && isDirty() && !searchBtnVisible,
  );
}

let searchBtnVisible = true;

function initStickySearchBar() {
  const sidebarBtn = document.getElementById("js-search-btn");
  const stickyBtn = document.getElementById("js-sticky-search-btn");
  if (!sidebarBtn || !stickyBtn) return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      searchBtnVisible = entry.isIntersecting;
      updateStickyBar();
    },
    { threshold: 0 },
  );
  observer.observe(sidebarBtn);

  stickyBtn.addEventListener("click", () => {
    markClean();
    closePanels();
    document.dispatchEvent(
      new CustomEvent("filtersChanged", {
        detail: { ...filterState, keywords: [...filterState.keywords] },
        bubbles: true,
      }),
    );
  });
}

// ── Search button ─────────────────────────────────────────────────────────────

function closePanels() {
  if (window.innerWidth > MOBILE_BREAKPOINT) return;
  ["sort-panel-body", "filter-panel-body"].forEach((id) => {
    const body = document.getElementById(id);
    const header = body?.previousElementSibling;
    const chevron = header?.querySelector(".filter-panel__chevron");
    body?.classList.remove("filter-panel__body--open");
    chevron?.classList.remove("filter-panel__chevron--open");
    header?.setAttribute("aria-expanded", "false");
  });
}

function initSearchButton() {
  const btn = document.getElementById("js-search-btn");
  if (!btn) return;
  btn.addEventListener("click", () => {
    markClean();
    closePanels();
    document.dispatchEvent(
      new CustomEvent("filtersChanged", {
        detail: { ...filterState, keywords: [...filterState.keywords] },
        bubbles: true,
      }),
    );
  });
}

// ── Language and country dropdowns ────────────────────────────────────────────
// Both use CustomSelect for the searchable dropdown with flag support

function populateLanguages(languages) {
  new CustomSelect({
    targetId: "js-language-select",
    options: [
      { value: "all", label: "None Selected" },
      ...languages.map((l) => ({ value: l.iso_639_1, label: l.english_name })),
    ],
    placeholder: "None Selected",
    onChange: (value) => {
      filterState.language = value;
      markDirty();
    },
  });
}

function populateCountries(countries) {
  new CustomSelect({
    targetId: "js-country-select",
    options: countries.map((c) => ({
      value: c.iso_3166_1,
      label: c.english_name,
      flag: CustomSelect.toFlag(c.iso_3166_1),
    })),
    placeholder: "Select a country...",
    onChange: (value) => {
      filterState.country = value;
      markDirty();
    },
  });
}

// ── Public init ───────────────────────────────────────────────────────────────

function initFilters(genres) {
  initPanelToggles();
  initSortControl();
  initDateRangeControls();
  initScoreSlider();
  initMinVotesSlider();
  initRuntimeSlider();
  initKeywordSearch();
  initSearchButton();

  const genreContainer = document.getElementById("js-genre-list");
  if (genreContainer) {
    window.TMDBUI.renderGenrePills(
      genreContainer,
      genres,
      new Set(filterState.genres),
      toggleGenre,
    );
  }

  updateSearchButtonState();
  initStickySearchBar();
}

window.TMDBFilters = {
  initFilters,
  populateLanguages,
  populateCountries,
  getState: () => ({ ...filterState, keywords: [...filterState.keywords] }),
};

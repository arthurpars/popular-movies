// custom-select.js — replaces native <select> elements with a searchable dropdown
// that matches the Kendo UI style used on the real TMDB site

class CustomSelect {
  constructor(config) {
    this.cfg = {
      targetId: "",
      options: [],
      placeholder: "Select...",
      searchable: true,
      onChange: null,
      ...config,
    };

    this.selectedValue = "";
    this.selectedLabel = this.cfg.placeholder;
    this.isOpen = false;
    this.filteredOpts = [...this.cfg.options];

    this._build();
    this._bindEvents();
  }

  // ISO 3166-1 alpha-2 codes map directly to Unicode flag emoji via regional indicators
  static toFlag(code) {
    if (!code || code.length !== 2) return "";
    return code
      .toUpperCase()
      .replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
  }

  _build() {
    // Hide the real <select> — we keep it in the DOM so filterState can read its value
    const native = document.getElementById(this.cfg.targetId);
    if (native) native.style.display = "none";

    this._wrapper = document.createElement("div");
    this._wrapper.className = "cselect";
    this._wrapper.setAttribute("role", "combobox");
    this._wrapper.setAttribute("aria-expanded", "false");

    // The visible button that shows the current selection
    this._trigger = document.createElement("button");
    this._trigger.type = "button";
    this._trigger.className = "cselect__trigger";
    this._trigger.innerHTML = `
      <span class="cselect__value">${this.selectedLabel}</span>
      <svg class="cselect__arrow" viewBox="0 0 24 24" width="14" height="14"
        fill="none" stroke="currentColor" stroke-width="2.5">
        <polyline points="6 9 12 15 18 9"/>
      </svg>
    `;
    this._wrapper.appendChild(this._trigger);

    // Dropdown panel — hidden until the trigger is clicked
    this._panel = document.createElement("div");
    this._panel.className = "cselect__panel";
    this._panel.style.display = "none";

    if (this.cfg.searchable) {
      const searchWrap = document.createElement("div");
      searchWrap.className = "cselect__search-wrap";
      searchWrap.innerHTML = `
        <svg class="cselect__search-icon" viewBox="0 0 24 24" width="14" height="14"
          fill="none" stroke="currentColor" stroke-width="2.5">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
      `;

      this._searchInput = document.createElement("input");
      this._searchInput.type = "text";
      this._searchInput.className = "cselect__search-input";
      this._searchInput.placeholder = "Filter";
      this._searchInput.autocomplete = "off";
      searchWrap.appendChild(this._searchInput);
      this._panel.appendChild(searchWrap);
    }

    this._list = document.createElement("ul");
    this._list.className = "cselect__list";
    this._list.setAttribute("role", "listbox");
    this._panel.appendChild(this._list);

    this._wrapper.appendChild(this._panel);

    if (native?.parentNode) {
      native.parentNode.insertBefore(this._wrapper, native.nextSibling);
    }

    this._renderOptions(this.cfg.options);
  }

  _renderOptions(options) {
    this._list.innerHTML = "";

    if (options.length === 0) {
      const empty = document.createElement("li");
      empty.className = "cselect__option cselect__option--empty";
      empty.textContent = "No results";
      this._list.appendChild(empty);
      return;
    }

    options.forEach((opt) => {
      const li = document.createElement("li");
      li.className =
        "cselect__option" +
        (opt.value === this.selectedValue ? " cselect__option--selected" : "");
      li.setAttribute("role", "option");
      li.setAttribute("data-value", opt.value);
      li.setAttribute("aria-selected", opt.value === this.selectedValue);
      li.innerHTML = opt.flag
        ? `<span class="cselect__flag">${opt.flag}</span><span>${opt.label}</span>`
        : `<span>${opt.label}</span>`;

      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        this._select(
          opt.value,
          opt.flag ? `${opt.flag} ${opt.label}` : opt.label,
        );
      });

      this._list.appendChild(li);
    });
  }

  _select(value, label) {
    this.selectedValue = value;
    this.selectedLabel = label;
    this._trigger.querySelector(".cselect__value").textContent = label;

    // Keep the hidden native select in sync so filterState.language reads correctly
    const native = document.getElementById(this.cfg.targetId);
    if (native) native.value = value;

    this._renderOptions(this.filteredOpts);
    this._close();

    if (typeof this.cfg.onChange === "function") this.cfg.onChange(value);
  }

  _open() {
    this.isOpen = true;
    this._panel.style.display = "block";
    this._wrapper.classList.add("cselect--open");
    this._wrapper.setAttribute("aria-expanded", "true");
    if (this._searchInput) {
      this._searchInput.value = "";
      setTimeout(() => this._searchInput.focus(), 0);
    }
    this._filterOptions("");
  }

  _close() {
    this.isOpen = false;
    this._panel.style.display = "none";
    this._wrapper.classList.remove("cselect--open");
    this._wrapper.setAttribute("aria-expanded", "false");
  }

  _filterOptions(query) {
    const q = query.toLowerCase().trim();
    this.filteredOpts = q
      ? this.cfg.options.filter((o) => o.label.toLowerCase().includes(q))
      : [...this.cfg.options];
    this._renderOptions(this.filteredOpts);
  }

  _bindEvents() {
    this._trigger.addEventListener("click", () => {
      this.isOpen ? this._close() : this._open();
    });

    if (this._searchInput) {
      this._searchInput.addEventListener("input", () => {
        this._filterOptions(this._searchInput.value);
      });

      this._searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Escape") this._close();
      });
    }

    this._outsideClickHandler = (e) => {
      if (!this._wrapper.contains(e.target)) this._close();
    };
    document.addEventListener("click", this._outsideClickHandler);
  }

  destroy() {
    document.removeEventListener("click", this._outsideClickHandler);
    this._wrapper?.remove();
  }

  updateOptions(options) {
    this.cfg.options = options;
    this.filteredOpts = [...options];
    this._renderOptions(options);
  }
}

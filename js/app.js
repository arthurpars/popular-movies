// app.js — boots the page, coordinates between api/ui/filters

// Keeps track of which page we're on so Load More knows what to fetch next
const paginationState = {
  currentPage: 1,
  totalPages: 1,
  isLoading: false,
};

// Cached on DOMContentLoaded so we're not querying the DOM on every render
let movieGrid;
let loadMoreBtn;
let loadMoreSection;

// Fetches a page of movies and either replaces or appends the grid
async function loadMovies(filters, page, mode = "replace") {
  if (paginationState.isLoading) return;
  paginationState.isLoading = true;
  setLoadMoreLoading(true);

  // Show skeletons right away on a fresh search — not on Load More
  if (mode === "replace") {
    paginationState.currentPage = 1;
    paginationState.totalPages = 1;
    hideLoadMore();
    window.TMDBUI.renderSkeletons(movieGrid, 20);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  try {
    const data = await window.TMDBApi.fetchMovies(filters, page);

    paginationState.currentPage = data.page;
    paginationState.totalPages = data.total_pages;

    if (mode === "replace") {
      if (!data.results || data.results.length === 0) {
        window.TMDBUI.renderEmptyState(movieGrid);
        hideLoadMore();
        return;
      }
      window.TMDBUI.renderMovieCards(movieGrid, data.results);
    } else {
      window.TMDBUI.appendMovieCards(movieGrid, data.results);
    }

    // Hide the button when we've reached the last page
    paginationState.currentPage < paginationState.totalPages
      ? showLoadMore()
      : hideLoadMore();
  } catch (error) {
    console.error("[TMDB] Movie fetch failed:", error);
    if (mode === "replace") {
      window.TMDBUI.renderErrorState(movieGrid, error.message, () => {
        loadMovies(filters, page, mode);
      });
    } else {
      showLoadMoreError();
    }
    hideLoadMore();
  } finally {
    paginationState.isLoading = false;
    setLoadMoreLoading(false);
  }
}

function showLoadMore() {
  if (loadMoreSection) loadMoreSection.style.display = "flex";
  if (loadMoreBtn) loadMoreBtn.disabled = false;
}

function hideLoadMore() {
  if (loadMoreSection) loadMoreSection.style.display = "none";
}

function setLoadMoreLoading(isLoading) {
  if (!loadMoreBtn) return;
  loadMoreBtn.disabled = isLoading;
  loadMoreBtn.textContent = isLoading ? "Loading…" : "Load More";
}

// Shows a small inline error for 3 seconds if Load More fails,
// rather than wiping out the cards already on screen
function showLoadMoreError() {
  if (!loadMoreSection) return;
  const msg = document.createElement("p");
  msg.textContent = "Failed to load more movies. Please try again.";
  msg.className = "load-more__error";
  loadMoreSection.appendChild(msg);
  setTimeout(() => msg.remove(), 3000);
  showLoadMore();
}

// Filters panel fires this custom event when the user clicks Search
function initFilterListener() {
  document.addEventListener("filtersChanged", (event) => {
    paginationState.currentPage = 1;
    paginationState.totalPages = 1;
    loadMovies(event.detail, 1, "replace");
  });
}

function initLoadMoreButton() {
  loadMoreBtn = document.getElementById("js-load-more-btn");
  loadMoreSection = document.getElementById("js-load-more");
  if (!loadMoreBtn) return;

  loadMoreBtn.addEventListener("click", () => {
    const nextPage = paginationState.currentPage + 1;
    loadMovies(window.TMDBFilters.getState(), nextPage, "append");
  });
}

// Main startup — fetches reference data, then loads the first page of movies
async function init() {
  movieGrid = document.getElementById("js-movie-grid");
  if (!movieGrid) {
    console.error("[TMDB] Could not find #js-movie-grid in the DOM");
    return;
  }

  window.TMDBUI.renderSkeletons(movieGrid, 20);

  try {
    // Genres, languages, and countries all load together to save time
    const [genres, languages, countries] = await Promise.all([
      window.TMDBApi.fetchGenres(),
      window.TMDBApi.fetchLanguages().catch(() => []),
      window.TMDBApi.fetchCountries().catch(() => []),
    ]);

    window.TMDBFilters.initFilters(genres);
    window.TMDBFilters.populateLanguages(languages);
    window.TMDBFilters.populateCountries(countries);
  } catch (error) {
    console.error("[TMDB] Failed to load filter data:", error);
    window.TMDBFilters.initFilters([]);
  }

  initFilterListener();
  initLoadMoreButton();
  loadMovies(window.TMDBFilters.getState(), 1, "replace");
}

// Hides the header as you scroll down, brings it back when you scroll up.
// The 8px threshold stops it from flickering on tiny scrolls.
function initScrollHeader() {
  const header = document.querySelector(".header");
  if (!header) return;

  let lastScrollY = window.scrollY;
  const THRESHOLD = 8;

  window.addEventListener(
    "scroll",
    () => {
      const currentScrollY = window.scrollY;
      const diff = currentScrollY - lastScrollY;

      if (Math.abs(diff) < THRESHOLD) return;

      if (diff > 0 && currentScrollY > 80) {
        header.classList.add("header--hidden");
      } else {
        header.classList.remove("header--hidden");
      }

      lastScrollY = currentScrollY;
    },
    { passive: true },
  );
}

// On mobile the sidebar takes up too much room open, so we collapse both panels.
// We also swap to the square logo since the horizontal one doesn't fit.
function initMobileAdjustments() {
  function applyMobileState() {
    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;
    const logo = document.querySelector(".header__logo-img");

    if (logo) {
      logo.src = isMobile
        ? "https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg"
        : "https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg";
      logo.width = isMobile ? 40 : 154;
      logo.height = isMobile ? 40 : 20;
    }

    if (isMobile) {
      ["sort-panel-body", "filter-panel-body"].forEach((id) => {
        const body = document.getElementById(id);
        const header = body?.previousElementSibling;
        const chevron = header?.querySelector(".filter-panel__chevron");
        body?.classList.remove("filter-panel__body--open");
        chevron?.classList.remove("filter-panel__chevron--open");
        header?.setAttribute("aria-expanded", "false");
      });
    }
  }

  applyMobileState();

  // Debounced so it doesn't fire on every pixel while resizing
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyMobileState, 150);
  });
}

function initHamburgerMenu() {
  const btn = document.getElementById("js-hamburger");
  const nav = document.getElementById("js-mobile-nav");
  if (!btn || !nav) return;

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = nav.classList.toggle("mobile-nav--open");
    btn.classList.toggle("header__hamburger--open", isOpen);
    btn.setAttribute("aria-expanded", isOpen);
  });

  document.addEventListener("click", () => {
    nav.classList.remove("mobile-nav--open");
    btn.classList.remove("header__hamburger--open");
    btn.setAttribute("aria-expanded", "false");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  init();
  initScrollHeader();
  initMobileAdjustments();
  initHamburgerMenu();
});

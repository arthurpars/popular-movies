// ui.js — everything that touches the DOM for rendering cards, skeletons, and states

// Maps a 0-10 vote average to the right color pair for the score ring
function getScoreColors(score) {
  if (score === 0) return { stroke: "#666666", track: "#333333" };
  if (score >= 7.0) return { stroke: "#21d07a", track: "#204529" };
  if (score >= 4.0) return { stroke: "#d2d531", track: "#423d0f" };
  return { stroke: "#db2360", track: "#571435" };
}

// Builds the circular score ring as an SVG element.
// The ring sits at the bottom-left of the poster, partially overlapping the card body.
function buildScoreRingElement(voteAverage) {
  const score = Math.round(voteAverage * 10);
  const percent = score / 100;
  const radius = 16;
  const cx = 20;
  const cy = 20;
  const circum = 2 * Math.PI * radius;
  const offset = circum * (1 - percent);
  const { stroke, track } = getScoreColors(voteAverage);
  const displayScore = score === 0 ? "NR" : String(score);
  const showPercent = score !== 0;

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "movie-card__score");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute(
    "aria-label",
    `User score: ${displayScore}${showPercent ? "%" : ""}`,
  );

  // Dark background disc
  const bg = document.createElementNS(ns, "circle");
  bg.setAttribute("cx", cx);
  bg.setAttribute("cy", cy);
  bg.setAttribute("r", "20");
  bg.setAttribute("fill", "#081c22");
  svg.appendChild(bg);

  // Gray track (the part of the circle that isn't filled)
  const trackEl = document.createElementNS(ns, "circle");
  trackEl.setAttribute("cx", cx);
  trackEl.setAttribute("cy", cy);
  trackEl.setAttribute("r", radius);
  trackEl.setAttribute("fill", "none");
  trackEl.setAttribute("stroke", track);
  trackEl.setAttribute("stroke-width", "3");
  svg.appendChild(trackEl);

  // Colored arc showing the actual score
  const arc = document.createElementNS(ns, "circle");
  arc.setAttribute("cx", cx);
  arc.setAttribute("cy", cy);
  arc.setAttribute("r", radius);
  arc.setAttribute("fill", "none");
  arc.setAttribute("stroke", stroke);
  arc.setAttribute("stroke-width", "3");
  arc.setAttribute("stroke-linecap", "round");
  arc.setAttribute("stroke-dasharray", circum);
  arc.setAttribute("stroke-dashoffset", offset);
  arc.setAttribute("transform", `rotate(-90 ${cx} ${cy})`);
  svg.appendChild(arc);

  const isHundred = score === 100;
  const text = document.createElementNS(ns, "text");
  text.setAttribute("x", cx - 2);
  text.setAttribute("y", score === 0 ? cy + 6 : cy + 5);
  text.setAttribute("text-anchor", "middle");
  text.setAttribute("fill", "#ffffff");
  text.setAttribute("font-size", score === 0 ? "12" : isHundred ? "12" : "15");
  text.setAttribute("font-weight", "700");
  text.setAttribute("font-family", "Source Sans Pro, Arial, sans-serif");
  text.textContent = displayScore;
  svg.appendChild(text);

  if (showPercent) {
    const sup = document.createElementNS(ns, "text");
    sup.setAttribute("x", isHundred ? cx + 9 : cx + 8);
    sup.setAttribute("y", isHundred ? cy - 3 : cy - 2);
    sup.setAttribute("text-anchor", "middle");
    sup.setAttribute("fill", "#ffffff");
    sup.setAttribute("font-size", isHundred ? "8" : "7");
    sup.setAttribute("font-weight", "700");
    sup.setAttribute("font-family", "Source Sans Pro, Arial, sans-serif");
    sup.textContent = "%";
    svg.appendChild(sup);
  }

  return svg;
}

// Converts "2024-05-14" → "May 14, 2024" using short month names like TMDB does
function formatDate(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr + "T00:00:00");
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function createMovieCard(movie) {
  const { title, release_date, poster_path, vote_average, id } = movie;
  const posterUrl = window.TMDBApi.buildImageUrl(poster_path, "poster");
  const formattedDate = formatDate(release_date);

  const card = document.createElement("article");
  card.className = "movie-card";
  card.setAttribute("data-movie-id", id);
  card.setAttribute("role", "listitem");
  card.setAttribute("aria-label", `${title} movie card`);

  const posterWrap = document.createElement("div");
  posterWrap.className = "movie-card__poster-wrap";

  // Three-dot button — always visible, turns teal on hover
  const menuBtn = document.createElement("button");
  menuBtn.className = "movie-card__menu-btn";
  menuBtn.setAttribute("type", "button");
  menuBtn.setAttribute("aria-label", "More options");
  menuBtn.innerHTML = "&#8943;";

  menuBtn.addEventListener("click", (e) => {
    e.stopPropagation();

    // Close any popup that might be open on another card first
    closeAllPopups();

    // If this card already has a popup open, just close it
    if (card.querySelector(".movie-card__popup")) {
      card.classList.remove("movie-card--blurred");
      return;
    }

    menuBtn.classList.add("movie-card__menu-btn--active");
    card.classList.add("movie-card--blurred");

    const popup = document.createElement("div");
    popup.className = "movie-card__popup";
    popup.innerHTML = `
      <p class="movie-card__popup-heading">Want to rate or add this item to a list?</p>
      <a href="#" class="movie-card__popup-link">Login <span>&#8250;</span></a>
      <div class="movie-card__popup-divider"></div>
      <p class="movie-card__popup-heading">Not a member?</p>
      <a href="#" class="movie-card__popup-link">Sign up and join the community <span>&#8250;</span></a>
    `;
    card.appendChild(popup);
  });

  posterWrap.appendChild(menuBtn);

  const imgWrap = document.createElement("div");
  imgWrap.className = "movie-card__poster-img-wrap";

  if (posterUrl) {
    const img = document.createElement("img");
    img.className = "movie-card__poster";
    img.src = posterUrl;
    img.alt = `${title} poster`;
    img.loading = "lazy";
    img.onerror = () => img.replaceWith(createPlaceholderPoster(title));
    imgWrap.appendChild(img);
  } else {
    imgWrap.appendChild(createPlaceholderPoster(title));
  }

  posterWrap.appendChild(imgWrap);
  posterWrap.appendChild(buildScoreRingElement(vote_average || 0));

  const body = document.createElement("div");
  body.className = "movie-card__body";

  const titleEl = document.createElement("h3");
  titleEl.className = "movie-card__title";
  titleEl.textContent = title;
  titleEl.title = title;

  const dateEl = document.createElement("p");
  dateEl.className = "movie-card__date";
  dateEl.textContent = formattedDate;

  body.appendChild(titleEl);
  body.appendChild(dateEl);
  card.appendChild(posterWrap);
  card.appendChild(body);

  return card;
}

// Shown when a movie has no poster on TMDB
function createPlaceholderPoster(title) {
  const wrap = document.createElement("div");
  wrap.className = "movie-card__poster--placeholder";
  wrap.setAttribute("aria-label", `No poster available for ${title}`);
  wrap.innerHTML = `
    <svg viewBox="0 0 150 225" xmlns="http://www.w3.org/2000/svg" width="60%" opacity="0.5">
      <rect width="150" height="225" fill="#c0c0c0"/>
      <path d="M55 80 Q75 55 95 80 L110 110 Q75 130 40 110 Z" fill="#a0a0a0"/>
      <circle cx="75" cy="68" r="18" fill="#a0a0a0"/>
      <text x="75" y="165" text-anchor="middle" fill="#888" font-size="11" font-family="Arial,sans-serif">No Image</text>
    </svg>
  `;
  return wrap;
}

function createSkeletonCard() {
  const card = document.createElement("article");
  card.className = "movie-card movie-card--skeleton";
  card.setAttribute("aria-hidden", "true");

  const posterWrap = document.createElement("div");
  posterWrap.className = "movie-card__poster-wrap";

  const body = document.createElement("div");
  body.className = "movie-card__body";
  body.style.paddingTop = "8px";

  const titleSkeleton = document.createElement("div");
  titleSkeleton.className = "movie-card__title";
  titleSkeleton.textContent = "\u00A0";

  const dateSkeleton = document.createElement("div");
  dateSkeleton.className = "movie-card__date";
  dateSkeleton.textContent = "\u00A0";

  body.appendChild(titleSkeleton);
  body.appendChild(dateSkeleton);
  card.appendChild(posterWrap);
  card.appendChild(body);
  return card;
}

function renderSkeletons(container, count = 20) {
  container.innerHTML = "";
  for (let i = 0; i < count; i++) {
    container.appendChild(createSkeletonCard());
  }
}

function appendMovieCards(container, movies) {
  movies.forEach((movie) => container.appendChild(createMovieCard(movie)));
}

function renderMovieCards(container, movies) {
  container.innerHTML = "";
  if (!movies || movies.length === 0) return;
  appendMovieCards(container, movies);
}

function renderErrorState(container, message, onRetry) {
  container.innerHTML = `
    <div class="state-message" role="alert" aria-live="polite">
      <div class="state-message__icon">⚠️</div>
      <h3 class="state-message__title">Something went wrong</h3>
      <p class="state-message__text">${escapeHtml(message)}</p>
      <button class="state-message__retry-btn" id="js-retry-btn">Try Again</button>
    </div>
  `;
  const btn = container.querySelector("#js-retry-btn");
  if (btn && typeof onRetry === "function")
    btn.addEventListener("click", onRetry);
}

function renderEmptyState(container) {
  container.innerHTML = `
    <div class="state-message">
      <div class="state-message__icon">🎬</div>
      <h3 class="state-message__title">No movies found</h3>
      <p class="state-message__text">Try adjusting your filters or search terms.</p>
    </div>
  `;
}

function renderGenrePills(container, genres, activeGenres, onToggle) {
  container.innerHTML = "";
  genres.forEach((genre) => {
    const btn = document.createElement("button");
    btn.className =
      "genre-list__item" +
      (activeGenres.has(genre.id) ? " genre-list__item--active" : "");
    btn.textContent = genre.name;
    btn.dataset.genreId = genre.id;
    btn.setAttribute("aria-pressed", activeGenres.has(genre.id));
    btn.setAttribute("type", "button");
    btn.addEventListener("click", () => onToggle(genre.id));
    container.appendChild(btn);
  });
}

// Prevent XSS when inserting user-facing strings with innerHTML
function escapeHtml(str) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return String(str).replace(/[&<>"']/g, (m) => map[m]);
}

function closeAllPopups() {
  document.querySelectorAll(".movie-card__popup").forEach((p) => p.remove());
  document
    .querySelectorAll(".movie-card--blurred")
    .forEach((c) => c.classList.remove("movie-card--blurred"));
  document
    .querySelectorAll(".movie-card__menu-btn--active")
    .forEach((b) => b.classList.remove("movie-card__menu-btn--active"));
}

// Close any open card popup when clicking anywhere outside a card
document.addEventListener("click", closeAllPopups);

window.TMDBUI = {
  renderSkeletons,
  renderMovieCards,
  appendMovieCards,
  renderGenrePills,
  renderErrorState,
  renderEmptyState,
  formatDate,
};

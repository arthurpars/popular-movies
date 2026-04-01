// api.js — all TMDB API calls live here, nothing else

const API_CONFIG = {
  baseUrl: "https://api.themoviedb.org/3",
  imageBase: "https://image.tmdb.org/t/p",
  posterSize: "w342",
  backdropSize: "w780",
  // Using Bearer token instead of an API key param — TMDB prefers this
  bearerToken:
    "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJmMzAzZmE1MjM4YjI0YmUxM2RiOGRkNTNlZTFjYjA4YiIsIm5iZiI6MTc3NDUzNDIzNy42NTY5OTk4LCJzdWIiOiI2OWM1M2U1ZGY3MmIzOWE0ZTQ2MmNjZmEiLCJzY29wZXMiOlsiYXBpX3JlYWQiXSwidmVyc2lvbiI6MX0.zAsfiHXX4il7qYiT53kHuXdlbvdDxLy7bGHDIyueKKE",
};

// Shared fetch wrapper — adds auth header, strips empty params, throws on bad status
async function tmdbFetch(endpoint, params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ),
  );

  const query = new URLSearchParams(cleanParams).toString();
  const url = `${API_CONFIG.baseUrl}${endpoint}${query ? "?" + query : ""}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${API_CONFIG.bearerToken}`,
      "Content-Type": "application/json;charset=utf-8",
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = body.status_message || `HTTP error ${response.status}`;
    throw new Error(message);
  }

  return response.json();
}

// Uses /discover/movie so we can pass all the filter params the sidebar controls
async function fetchMovies(filters = {}, page = 1) {
  const params = {
    page,
    language: "en-US",
    include_adult: false,
    include_video: false,
    sort_by: filters.sortBy || "popularity.desc",
  };

  if (filters.minVotes > 0) params["vote_count.gte"] = filters.minVotes;

  if (filters.releaseTypes?.length > 0)
    params.with_release_type = filters.releaseTypes.join("|");

  if (filters.genres?.length > 0) params.with_genres = filters.genres.join(",");

  if (filters.releaseDateFrom)
    params["primary_release_date.gte"] = filters.releaseDateFrom;

  if (filters.releaseDateTo)
    params["primary_release_date.lte"] = filters.releaseDateTo;

  // Only send score params when the user has actually moved the sliders
  if (filters.scoreMin > 0) params["vote_average.gte"] = filters.scoreMin;

  if (filters.scoreMax < 10) params["vote_average.lte"] = filters.scoreMax;

  if (filters.runtimeMin > 0) params["with_runtime.gte"] = filters.runtimeMin;

  if (filters.runtimeMax < 400) params["with_runtime.lte"] = filters.runtimeMax;

  if (filters.language && filters.language !== "all")
    params.with_original_language = filters.language;

  if (filters.country) params.with_origin_country = filters.country;

  // Keywords come as objects {id, name} — the API only wants the IDs
  if (filters.keywords?.length > 0)
    params.with_keywords = filters.keywords.map((kw) => kw.id).join(",");

  return tmdbFetch("/discover/movie", params);
}

async function fetchGenres() {
  const data = await tmdbFetch("/genre/movie/list", { language: "en-US" });
  return data.genres;
}

async function searchKeywords(query) {
  if (!query || query.trim().length < 2) return [];
  const data = await tmdbFetch("/search/keyword", { query: query.trim() });
  return (data.results || []).slice(0, 10);
}

// These two power the language and country dropdowns in the filter panel
async function fetchLanguages() {
  const data = await tmdbFetch("/configuration/languages");
  return data
    .filter((l) => l.english_name)
    .sort((a, b) => a.english_name.localeCompare(b.english_name));
}

async function fetchCountries() {
  const data = await tmdbFetch("/configuration/countries");
  return data
    .filter((c) => c.english_name)
    .sort((a, b) => a.english_name.localeCompare(b.english_name));
}

// Poster path from the API is just "/abc123.jpg" — we prepend the CDN base + size
function buildImageUrl(path, type = "poster") {
  if (!path) return null;
  const size =
    type === "backdrop" ? API_CONFIG.backdropSize : API_CONFIG.posterSize;
  return `${API_CONFIG.imageBase}/${size}${path}`;
}

window.TMDBApi = {
  fetchMovies,
  fetchGenres,
  fetchLanguages,
  fetchCountries,
  searchKeywords,
  buildImageUrl,
};

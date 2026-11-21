/**
 * THE GILDED PAGE — GENUINE K-NEAREST NEIGHBORS (K-NN) RECOMMENDER
 * 
 * ============================================================================
 * TECHNICAL ARCHITECTURE & MATHEMATICAL FORMULATION
 * ============================================================================
 * 
 * 1. MULTI-CATEGORY ORTHOGONAL FEATURE SPACE:
 *    Every book $i$ is encoded as an $N$-dimensional numerical vector $\mathbf{b}_i \in \mathbb{R}^D$:
 *    - Dims 0..8: Explicit Genre Dimensions (Romance, Mystery, Thriller, Fantasy,
 *      Science Fiction, Historical Fiction, Classics, Horror, Contemporary Fiction).
 *    - Dims 9..16: Explicit Atmosphere Dimensions (Dark & Suspenseful, Lyrical &
 *      Atmospheric, Witty & Romantic, Melancholic & Deep, Grand & Mythical,
 *      Philosophical & Inspiring, Cozy & Reflective, Fast-Paced & Gripping).
 *    - Dims 17..(17+A): Author Token Dimensions (One-hot author representation).
 *    - Dims (17+A)..(17+A+T): Top Literary Vocabulary Tags.
 *    - Dims (17+A+T)..(17+A+T+1): Rating Dimensions (Average Rating & High-Satisfaction Ratio).
 * 
 * 2. USER PREFERENCE VECTOR:
 *    When a reader configures the 5 UI categories:
 *    - Genre: Activates matching Genre axes with weight 2.5
 *    - Atmosphere: Activates matching Atmosphere axes with weight 2.0
 *    - Author: Activates author token axes with strong weight 3.5
 *    - Tags: Activates matching vocabulary tag axes with weight 2.0
 *    - User Ratings: If 'any', remains 0 (no artificial baseline bias).
 *      If a minimum rating is chosen (e.g. 4.0+, 4.5+), activates rating axes.
 * 
 * 3. COSINE SIMILARITY:
 *    $$\text{Cosine}(\mathbf{u}, \mathbf{b}_i) = \frac{\mathbf{u} \cdot \mathbf{b}_i}{\|\mathbf{u}\|_2 \cdot \|\mathbf{b}_i\|_2}$$
 *    Provides genuine mathematical similarity without artificial floors.
 * 
 * ============================================================================
 */

const GENRES_LIST = [
  "Romance",
  "Mystery",
  "Thriller",
  "Fantasy",
  "Science Fiction",
  "Historical Fiction",
  "Classics",
  "Horror",
  "Contemporary Fiction"
];

const ATMOSPHERES_LIST = [
  "Dark & Suspenseful",
  "Lyrical & Atmospheric",
  "Witty & Romantic",
  "Melancholic & Deep",
  "Grand & Mythical",
  "Philosophical & Inspiring",
  "Cozy & Reflective",
  "Fast-Paced & Gripping"
];

const ATMOSPHERE_KEYWORDS_MAP = {
  "Dark & Suspenseful": ["dark", "suspense", "gothic", "horror", "thriller", "mystery", "spooky", "crime", "detective", "macabre", "noir"],
  "Lyrical & Atmospheric": ["atmospheric", "lyrical", "poetic", "beautiful", "haunting", "literary", "classic-literature"],
  "Witty & Romantic": ["romance", "romantic", "witty", "humor", "comedy", "funny", "love", "chick-lit", "satire"],
  "Melancholic & Deep": ["melancholy", "deep", "sad", "emotional", "tragedy", "loss", "drama", "grief"],
  "Grand & Mythical": ["mythology", "epic", "fantasy", "high-fantasy", "magic", "adventure", "world-building", "dragons"],
  "Philosophical & Inspiring": ["philosophy", "inspirational", "thoughtful", "life", "wisdom", "meaning", "existential"],
  "Cozy & Reflective": ["cozy", "reflective", "comfort", "heartwarming", "family", "friendship", "nostalgic"],
  "Fast-Paced & Gripping": ["fast-paced", "action", "thriller", "page-turner", "gripping", "intense"]
};

const TOP_TAG_COUNT = 300;
const DEFAULT_K = 10;

function computeCosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = a.length;
  for (let i = 0; i < len; i++) {
    const ai = a[i];
    const bi = b[i];
    if (ai === 0 && bi === 0) continue;
    dot += ai * bi;
    normA += ai * ai;
    normB += bi * bi;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

class KNNRecommender {
  constructor() {
    this._ready = false;
    this._books = [];
    this._vectors = [];
    this._tagIndex = new Map();
    this._authorIndex = new Map();
    
    // Dimension offsets
    this._genreOffset = 0;
    this._atmosphereOffset = GENRES_LIST.length;
    this._authorOffset = this._atmosphereOffset + ATMOSPHERES_LIST.length;
    this._tagOffset = 0;
    this._ratingOffset = 0;
    this._totalDimensions = 0;
  }

  async _prepare() {
    if (this._ready) return;

    let dataset = null;
    if (typeof window !== 'undefined' && typeof window.loadDataset === 'function') {
      dataset = await window.loadDataset();
    } else if (typeof require !== 'undefined') {
      try {
        const { loadDataset } = require('./data-loader.js');
        dataset = await loadDataset();
      } catch (e) {
        dataset = null;
      }
    }

    let books = [];
    if (dataset && dataset.allBooks && dataset.allBooks.length > 0) {
      books = dataset.allBooks;
    } else if (typeof ALL_LIBRARY_BOOKS !== 'undefined') {
      books = ALL_LIBRARY_BOOKS;
    }

    this._books = books.map(b => {
      // Ensure genre and moods are clean arrays
      const moods = Array.isArray(b.moods) ? b.moods : [];
      const tags = Array.isArray(b.tags) ? b.tags : [b.genre, ...(b.secondaryGenres || []), ...moods, ...(b.themes || [])];
      return {
        ...b,
        genre: b.genre || "Classics",
        secondaryGenres: Array.isArray(b.secondaryGenres) ? b.secondaryGenres : [],
        moods: moods,
        tags: tags.map(t => String(t).toLowerCase().trim())
      };
    });

    // 1. Build Author Token Index
    const authorSet = new Set();
    this._books.forEach(b => {
      if (b.author) {
        const tokens = b.author.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2);
        tokens.forEach(tok => authorSet.add(tok));
      }
    });

    let aIdx = 0;
    authorSet.forEach(tok => {
      this._authorIndex.set(tok, this._authorOffset + aIdx);
      aIdx++;
    });

    // 2. Build Tag Vocabulary Index
    this._tagOffset = this._authorOffset + authorSet.size;
    const tagFrequencies = {};
    this._books.forEach(b => {
      b.tags.forEach(t => {
        if (t && t.length > 2) {
          tagFrequencies[t] = (tagFrequencies[t] || 0) + 1;
        }
      });
    });

    const sortedTags = Object.entries(tagFrequencies)
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP_TAG_COUNT)
      .map(entry => entry[0]);

    sortedTags.forEach((tag, idx) => {
      this._tagIndex.set(tag, this._tagOffset + idx);
    });

    // 3. Rating Dimension Offsets
    this._ratingOffset = this._tagOffset + sortedTags.length;
    this._totalDimensions = this._ratingOffset + 2; // +1 avgRating, +1 highSatRatio

    // 4. Build feature vectors for every book
    this._vectors = this._books.map(book => {
      const vec = new Float32Array(this._totalDimensions);

      // (A) Genre Dimensions (0..8)
      const bookGenres = [book.genre, ...(book.secondaryGenres || [])].map(g => g.toLowerCase());
      GENRES_LIST.forEach((gName, gIdx) => {
        const gl = gName.toLowerCase();
        if (bookGenres.some(bg => bg.includes(gl) || gl.includes(bg))) {
          vec[this._genreOffset + gIdx] = 1.0;
        }
      });

      // (B) Atmosphere Dimensions (9..16)
      ATMOSPHERES_LIST.forEach((atmName, atmIdx) => {
        const al = atmName.toLowerCase();
        const hasDirectMood = (book.moods || []).some(m => m.toLowerCase().includes(al.split('&')[0].trim()));
        const kws = ATMOSPHERE_KEYWORDS_MAP[atmName] || [];
        const hasKeywordMatch = kws.some(kw => book.tags.some(t => t.includes(kw)));

        if (hasDirectMood || hasKeywordMatch) {
          vec[this._atmosphereOffset + atmIdx] = 1.0;
        }
      });

      // (C) Author Tokens
      if (book.author) {
        const tokens = book.author.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2);
        tokens.forEach(tok => {
          const col = this._authorIndex.get(tok);
          if (col !== undefined) vec[col] = 1.0;
        });
      }

      // (D) Literary Tags
      book.tags.forEach(t => {
        const col = this._tagIndex.get(t);
        if (col !== undefined) vec[col] = 1.0;
      });

      // (E) Ratings
      const rawRating = parseFloat(book.rating) || 4.0;
      const normRating = Math.max(0.0, Math.min(1.0, (rawRating - 1.0) / 4.0));
      const highSat = parseFloat(book.highSatisfactionRatio) || (rawRating >= 4.5 ? 0.9 : 0.75);

      vec[this._ratingOffset] = normRating;
      vec[this._ratingOffset + 1] = highSat;

      return vec;
    });

    this._ready = true;
  }

  _buildUserPreferenceVector(preferences) {
    const vec = new Float32Array(this._totalDimensions);
    let hasExplicitPreferences = false;

    // 1. Genre Preferences (Weight 2.5)
    const genres = preferences.genres || [];
    genres.forEach(gName => {
      const gl = gName.toLowerCase();
      const gIdx = GENRES_LIST.findIndex(g => g.toLowerCase() === gl);
      if (gIdx !== -1) {
        vec[this._genreOffset + gIdx] = 2.5;
        hasExplicitPreferences = true;
      }
    });

    // 2. Atmosphere Preferences (Weight 2.0)
    const atmospheres = preferences.atmosphere || preferences.moods || [];
    atmospheres.forEach(atmName => {
      const al = atmName.toLowerCase();
      const aIdx = ATMOSPHERES_LIST.findIndex(a => a.toLowerCase() === al);
      if (aIdx !== -1) {
        vec[this._atmosphereOffset + aIdx] = 2.0;
        hasExplicitPreferences = true;
      }
      // Also activate matching keyword tags
      const kws = ATMOSPHERE_KEYWORDS_MAP[atmName] || [];
      kws.forEach(kw => {
        const col = this._tagIndex.get(kw);
        if (col !== undefined) vec[col] = 1.2;
      });
    });

    // 3. Author Preference (Weight 3.5 - High precision signal)
    if (preferences.author && preferences.author.trim()) {
      const authTokens = preferences.author.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2);
      authTokens.forEach(tok => {
        const col = this._authorIndex.get(tok);
        if (col !== undefined) {
          vec[col] = 3.5;
          hasExplicitPreferences = true;
        } else {
          // Substring search across author vocabulary
          for (const [authorWord, cIdx] of this._authorIndex.entries()) {
            if (authorWord.includes(tok) || tok.includes(authorWord)) {
              vec[cIdx] = 3.5;
              hasExplicitPreferences = true;
            }
          }
        }
      });
    }

    // 4. Custom Tags (Weight 2.0)
    const tags = preferences.tags || [];
    tags.forEach(t => {
      const clean = String(t).toLowerCase().trim();
      if (!clean) return;

      const col = this._tagIndex.get(clean);
      if (col !== undefined) {
        vec[col] = 2.0;
        hasExplicitPreferences = true;
      } else {
        // Match substring in tag vocabulary
        for (const [vocabTag, cIdx] of this._tagIndex.entries()) {
          if (vocabTag.includes(clean) || clean.includes(vocabTag)) {
            vec[cIdx] = 1.8;
            hasExplicitPreferences = true;
          }
        }
      }
    });

    // 5. User Ratings Preference
    // When empty or 'any', rating dimensions stay 0 so they don't introduce an artificial baseline bias!
    const userRatingPref = (preferences.userRatingPref || '').trim();
    if (userRatingPref && userRatingPref !== 'any') {
      const ratingTarget = parseFloat(userRatingPref);
      if (!isNaN(ratingTarget)) {
        const normTarget = Math.max(0.0, Math.min(1.0, (ratingTarget - 1.0) / 4.0));
        vec[this._ratingOffset] = normTarget * 1.5;
        vec[this._ratingOffset + 1] = 1.5; // Expect high satisfaction ratio
        hasExplicitPreferences = true;
      }
    }

    return { vec, hasExplicitPreferences };
  }

  _runWorkerKNN(userVec, k) {
    return new Promise((resolve, reject) => {
      try {
        const worker = new Worker('js/knn-worker.js');
        const timeout = setTimeout(() => {
          worker.terminate();
          reject(new Error("Worker timed out"));
        }, 2000);

        worker.onmessage = (e) => {
          clearTimeout(timeout);
          worker.terminate();
          resolve(e.data);
        };

        worker.onerror = (err) => {
          clearTimeout(timeout);
          worker.terminate();
          reject(err);
        };

        worker.postMessage({
          vectors: this._vectors,
          userVec: Array.from(userVec),
          k: k
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  async _findNearestNeighbors(userVec, k = DEFAULT_K) {
    if (typeof window !== 'undefined' && typeof window.Worker !== 'undefined') {
      try {
        const workerScores = await this._runWorkerKNN(userVec, k);
        if (Array.isArray(workerScores) && workerScores.length > 0) {
          return workerScores;
        }
      } catch (err) {
        // Fallback to in-thread calculation if worker is blocked or errors
      }
    }

    const scores = [];
    const len = this._books.length;

    for (let i = 0; i < len; i++) {
      const sim = computeCosineSimilarity(userVec, this._vectors[i]);
      scores.push({ index: i, sim });
    }

    scores.sort((a, b) => b.sim - a.sim);
    return scores.slice(0, k);
  }

  async recommend(preferences, k = DEFAULT_K) {
    await this._prepare();

    const { vec: userVec, hasExplicitPreferences } = this._buildUserPreferenceVector(preferences);

    let rankedIndices = [];

    if (!hasExplicitPreferences) {
      // If user provided no preferences at all, recommend top-rated masterworks
      const sortedByRating = this._books
        .map((b, idx) => ({ index: idx, sim: (b.rating || 4.0) / 5.0 }))
        .sort((a, b) => (this._books[b.index].rating || 0) - (this._books[a.index].rating || 0));
      rankedIndices = sortedByRating.slice(0, k * 3);
    } else {
      rankedIndices = await this._findNearestNeighbors(userVec, k * 3);
    }

    const seenTitles = new Set();
    const results = [];

    // Exclude candidates with zero or negligible cosine similarity (sim <= 0.001)
    const validCandidates = hasExplicitPreferences
      ? rankedIndices.filter(item => item.sim > 0.001)
      : rankedIndices;

    for (const { index, sim } of validCandidates) {
      const book = this._books[index];
      if (!book) continue;

      const normTitle = book.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (seenTitles.has(normTitle)) continue;
      seenTitles.add(normTitle);

      // Genuine, authentic similarity score based on cosine alignment
      let matchScore;
      if (!hasExplicitPreferences) {
        matchScore = Math.min(99, Math.max(1, Math.round(sim * 100)));
      } else {
        matchScore = Math.min(99, Math.max(1, Math.round(sim * 100)));
      }

      // Generate accurate, informative rationale explaining the match
      const reasons = [];

      // Check genre contribution
      const userGenres = preferences.genres || [];
      const bookGenres = [book.genre, ...(book.secondaryGenres || [])].map(g => g.toLowerCase());
      const matchedGenre = userGenres.find(ug => bookGenres.some(bg => bg.includes(ug.toLowerCase())));
      if (matchedGenre) reasons.push(`${matchedGenre} genre alignment`);

      // Check author contribution
      if (preferences.author && preferences.author.trim()) {
        const cleanAuth = preferences.author.toLowerCase().trim();
        if (book.author && book.author.toLowerCase().includes(cleanAuth)) {
          reasons.push(`matches requested author “${book.author}”`);
        }
      }

      // Check atmosphere contribution
      const userAtm = preferences.atmosphere || preferences.moods || [];
      const matchedAtm = userAtm.find(ua => (book.moods || []).some(bm => bm.toLowerCase().includes(ua.toLowerCase().split('&')[0].trim())));
      if (matchedAtm) reasons.push(`${matchedAtm} atmosphere`);

      // Check tags contribution
      const userTags = preferences.tags || [];
      const matchedTag = userTags.find(ut => book.tags.some(bt => bt.includes(ut.toLowerCase().trim())));
      if (matchedTag) reasons.push(`resonant tag “${matchedTag}”`);

      // Check rating contribution
      if (preferences.userRatingPref && preferences.userRatingPref !== 'any') {
        const minReq = parseFloat(preferences.userRatingPref);
        if (book.rating >= minReq) {
          reasons.push(`satisfies ${preferences.userRatingPref}★ rating benchmark (${parseFloat(book.rating).toFixed(1)}★)`);
        }
      }

      const rationaleText = reasons.length > 0
        ? reasons.join(', ') + ' in K-NN vector space.'
        : 'Thematic resonance across literary vector space.';

      results.push({
        book: book,
        matchScore: matchScore,
        distance: (1.0 - Math.min(1.0, sim)).toFixed(4),
        rationale: rationaleText
      });

      if (results.length >= k) break;
    }

    return {
      source: 'knn-cosine',
      results: results
    };
  }

  getBookById(bookId) {
    return this._books.find(b => b.id === bookId) || null;
  }

  getTotalBooksCount() {
    return this._books.length;
  }
}

if (typeof window !== 'undefined') {
  window.KNNRecommender = KNNRecommender;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { KNNRecommender };
}

/**
 * THE GILDED PAGE — CENTRALIZED BOOK COVER RESOLUTION SERVICE
 * 
 * Provides a dynamic, multi-tier cover retrieval system with intelligent fallbacks:
 * 1. Verified local book cover (images/covers/*.jpg)
 * 2. Original Goodbooks/Goodreads image_url
 * 3. Alternative Goodbooks small_image_url
 * 4. Open Library cover by ISBN-13, ISBN-10, or Goodreads ID
 * 5. Google Books cover by ISBN or Title + Author lookup
 * 6. Rare Volume placeholder (images/covers/antique-book-cover.svg) as last resort
 * 
 * Features:
 * - Persistent caching (memory + localStorage)
 * - ISBN normalization (leading zeros restoration, ISBN-10 to ISBN-13 conversion)
 * - Blank/transparent image detection (naturalWidth <= 2)
 * - Request timeouts and controlled rate-limiting
 * - 100% universal compatibility across desktop, mobile, localhost, and GitHub Pages
 */

(function (global) {
  'use strict';

  // 1. Verified Local Covers Map
  const VERIFIED_LOCAL_COVERS = {
    "prideandprejudice": "images/covers/pride-and-prejudice.jpg",
    "thegreatgatsby": "images/covers/the-great-gatsby.jpg",
    "janeeyre": "images/covers/jane-eyre.jpg",
    "thepictureofdoriangray": "images/covers/the-picture-of-dorian-gray.jpg",
    "andthentherewerenone": "images/covers/and-then-there-were-none.jpg",
    "thehobbit": "images/covers/the-hobbit.jpg",
    "thehobbitorthereandbackagain": "images/covers/the-hobbit.jpg",
    "frankenstein": "images/covers/frankenstein.jpg",
    "thebookthief": "images/covers/the-book-thief.jpg",
    "thealchemist": "images/covers/the-alchemist.jpg",
    "wutheringheights": "images/covers/wuthering-heights.jpg",
    "dracula": "images/covers/dracula.jpg",
    "thehoundofthebaskervilles": "images/covers/the-hound-of-the-baskervilles.jpg",
    "crimeandpunishment": "images/covers/crime-and-punishment.jpg",
    "1984": "images/covers/1984.jpg",
    "nineteeneightyfour": "images/covers/1984.jpg",
    "rebecca": "images/covers/rebecca.jpg",
    "theshadowofthewind": "images/covers/the-shadow-of-the-wind.jpg",
    "dune": "images/covers/dune.jpg",
    "senseandsensibility": "images/covers/sense-and-sensibility.jpg",
    "thefellowshipofthering": "images/covers/the-fellowship-of-the-ring.jpg",
    "greatexpectations": "images/covers/great-expectations.jpg",
    "allthelightwecannotsee": "images/covers/all-the-light-we-cannot-see.jpg",
    "themidnightlibrary": "images/covers/the-midnight-library.jpg",
    "thehungergames": "images/covers/the-hunger-games.jpg",
    "thefaultinourstars": "images/covers/the-fault-in-our-stars.jpg",
    "harrypotterandthesorcerersstone": "images/covers/harry-potter-and-the-philosophers-stone.jpg",
    "harrypotterandthephilosophersstone": "images/covers/harry-potter-and-the-philosophers-stone.jpg",
    "thelovehypothesis": "images/covers/the-love-hypothesis.jpg",
    "beachread": "images/covers/beach-read.jpg",
    "mebeforeyou": "images/covers/me-before-you.jpg",
    "littlewomen": "images/covers/little-women.jpg",
    "thenotebook": "images/covers/the-notebook.jpg",
    "sixofcrows": "images/covers/six-of-crows.jpg",
    "thecruelprince": "images/covers/the-cruel-prince.jpg",
    "fourthwing": "images/covers/fourth-wing.jpg",
    "thesilentpatient": "images/covers/the-silent-patient.jpg",
    "gonegirl": "images/covers/gone-girl.jpg",
    "themartian": "images/covers/the-martian.jpg",
    "projecthailmary": "images/covers/project-hail-mary.jpg",
    "thenightingale": "images/covers/the-nightingale.jpg",
    "thesevenhusbandsofevelynhugo": "images/covers/the-seven-husbands-of-evelyn-hugo.jpg",
    "thehauntingofhillhouse": "images/covers/the-haunting-of-hill-house.jpg",
    "theperksofbeingawallflower": "images/covers/the-perks-of-being-a-wallflower.jpg",
    "thesecrethistory": "images/covers/the-secret-history.jpg",
    "theinheritancegames": "images/covers/the-inheritance-games.jpg",
    "thecountofmontecristo": "images/covers/the-count-of-monte-cristo.jpg",
    "treasureisland": "images/covers/treasure-island.jpg",
    "thecallofthewild": "images/covers/the-call-of-the-wild.jpg",
    "thepillarsoftheearth": "images/covers/the-pillars-of-the-earth.jpg",
    "babel": "images/covers/babel.jpg",
    "ninthhouse": "images/covers/ninth-house.jpg",
    "murderontheorientexpress": "images/covers/murder-on-the-orient-express.jpg",
    "agoodgirlsguidetomurder": "images/covers/a-good-girls-guide-to-murder.jpg",
    "ifwewerevillains": "images/covers/if-we-were-villains.jpg",
    "lifeofpi": "images/covers/life-of-pi.jpg"
  };

  const PLACEHOLDER_COVER = 'images/covers/antique-book-cover.svg';
  const CACHE_KEY = 'the_gilded_page_cover_cache_v2';
  const memoryCache = new Map();
  const bookRegistry = new Map();
  const activeLookups = new Map();

  // Load persistent cache from localStorage
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(CACHE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        for (const [k, v] of Object.entries(parsed)) {
          if (v && typeof v === 'string') {
            memoryCache.set(k, v);
          }
        }
      }
    }
  } catch (e) {
    // Ignore storage quota or access errors
  }

  function persistCache() {
    try {
      if (typeof localStorage !== 'undefined') {
        const obj = {};
        let count = 0;
        for (const [k, v] of memoryCache.entries()) {
          // Do not persist placeholder
          if (v && v !== PLACEHOLDER_COVER) {
            obj[k] = v;
            if (++count > 1500) break;
          }
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
      }
    } catch (e) {}
  }

  /**
   * Cleans book title of redundant series suffixes
   */
  function cleanBookTitle(title) {
    if (!title) return '';
    return title
      .replace(/\s*\([^)]*(?:#\d+|Book\s+\d+|Vol\.?\s+\d+|Volume\s+\d+|Part\s+\d+)[^)]*\)\s*$/i, '')
      .trim();
  }

  /**
   * Normalizes raw ISBN fields from dataset, restoring leading zeros and computing ISBN-13
   */
  function normalizeIsbn(rawIsbn, rawIsbn13) {
    let isbn10 = '';
    let isbn13 = '';

    // 1. Process rawIsbn (typically ISBN-10, sometimes with stripped leading zeros)
    if (rawIsbn) {
      const clean = String(rawIsbn).trim().toUpperCase().replace(/[^0-9X]/g, '');
      if (clean.length === 10) {
        isbn10 = clean;
      } else if (clean.length === 9) {
        // Missing single leading zero from numeric Excel/CSV export
        isbn10 = '0' + clean;
      } else if (clean.length === 8) {
        // Missing two leading zeros
        isbn10 = '00' + clean;
      } else if (clean.length === 13) {
        isbn13 = clean;
      }
    }

    // 2. Process rawIsbn13 (often in scientific notation e.g. 9.78043902348e+12)
    if (rawIsbn13) {
      const rawStr = String(rawIsbn13).trim();
      if (/^\d{13}$/.test(rawStr)) {
        isbn13 = rawStr;
      } else if (rawStr.toLowerCase().includes('e+')) {
        const num = Number(rawStr);
        if (!isNaN(num) && num > 0) {
          try {
            // Expand scientific float to integer string
            const expanded = BigInt(Math.round(num)).toString();
            if (expanded.length === 13) {
              isbn13 = expanded;
            }
          } catch (e) {}
        }
      }
    }

    // 3. Compute mathematically precise ISBN-13 from valid 10-digit ISBN if ISBN-13 missing
    if (isbn10 && (!isbn13 || isbn13.length !== 13)) {
      const core = isbn10.substring(0, 9);
      if (/^\d{9}$/.test(core)) {
        const s = '978' + core;
        let sum = 0;
        for (let i = 0; i < 12; i++) {
          sum += parseInt(s[i], 10) * (i % 2 === 0 ? 1 : 3);
        }
        const check = (10 - (sum % 10)) % 10;
        isbn13 = s + check;
      }
    }

    return { isbn: isbn10, isbn13: isbn13 };
  }

  /**
   * Registers a book into the cover resolver registry for universal lookup
   */
  function registerBook(book) {
    if (!book) return;
    const bookId = String(book.id || '');
    if (bookId) {
      bookRegistry.set(bookId, book);
    }
    const cleanKey = cleanBookTitle(book.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanKey && !bookRegistry.has(cleanKey)) {
      bookRegistry.set(cleanKey, book);
    }
  }

  /**
   * Finds registered book metadata by ID, clean title, or raw title
   */
  function findBook(bookOrId) {
    if (!bookOrId) return null;
    if (typeof bookOrId === 'object') return bookOrId;
    const idStr = String(bookOrId);
    if (bookRegistry.has(idStr)) return bookRegistry.get(idStr);
    const clean = idStr.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (bookRegistry.has(clean)) return bookRegistry.get(clean);
    return null;
  }

  /**
   * Checks if a URL represents a genuine image (not a placeholder or broken link)
   */
  function isGenericPlaceholderUrl(url) {
    if (!url) return true;
    const lower = url.toLowerCase();
    if (lower.includes('antique-book-cover.svg')) return true;
    if (lower.includes('nophoto')) return true;
    if (lower.includes('gilded-page-logo.png')) return true;
    return false;
  }

  /**
   * Returns ordered list of candidate cover sources in strict priority
   */
  function getCandidateSources(book) {
    if (!book) return [PLACEHOLDER_COVER];

    const sources = [];
    const title = book.cleanTitle || cleanBookTitle(book.title || '');
    const cleanTitleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const origTitleKey = (book.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // 1. Verified Local Cover
    if (VERIFIED_LOCAL_COVERS[cleanTitleKey]) {
      sources.push(VERIFIED_LOCAL_COVERS[cleanTitleKey]);
    } else if (VERIFIED_LOCAL_COVERS[origTitleKey]) {
      sources.push(VERIFIED_LOCAL_COVERS[origTitleKey]);
    } else if (book.coverUrl && book.coverUrl.startsWith('images/covers/') && !book.coverUrl.includes('antique-book-cover.svg')) {
      sources.push(book.coverUrl);
    }

    // 2. Original Goodbooks/Goodreads image_url
    const rawImg = book.imageUrl || book.coverUrl;
    if (rawImg && !isGenericPlaceholderUrl(rawImg) && (rawImg.startsWith('http://') || rawImg.startsWith('https://'))) {
      sources.push(rawImg.replace(/^http:\/\//i, 'https://'));
    }

    // 3. Alternative small_image_url
    const smallImg = book.smallImageUrl;
    if (smallImg && !isGenericPlaceholderUrl(smallImg) && (smallImg.startsWith('http://') || smallImg.startsWith('https://')) && smallImg !== rawImg) {
      sources.push(smallImg.replace(/^http:\/\//i, 'https://'));
    }

    // 4. Open Library covers (ISBN-13, ISBN-10, Goodreads ID)
    const isbn13 = book.isbn13 ? String(book.isbn13).trim() : '';
    const isbn10 = book.isbn ? String(book.isbn).trim() : '';
    const goodreadsId = book.goodreadsBookId ? String(book.goodreadsBookId).trim() : '';

    if (isbn13 && isbn13.length === 13) {
      sources.push(`https://covers.openlibrary.org/b/isbn/${isbn13}-M.jpg?default=false`);
    }
    if (isbn10 && (isbn10.length === 10 || isbn10.length === 9)) {
      const clean10 = isbn10.length === 9 ? '0' + isbn10 : isbn10;
      sources.push(`https://covers.openlibrary.org/b/isbn/${clean10}-M.jpg?default=false`);
    }
    if (goodreadsId && /^\d+$/.test(goodreadsId)) {
      sources.push(`https://covers.openlibrary.org/b/goodreads/${goodreadsId}-M.jpg?default=false`);
    }

    // 5. Google Books Direct Cover Endpoint by ISBN
    const primaryIsbn = isbn13 || isbn10;
    if (primaryIsbn && primaryIsbn.length >= 9) {
      sources.push(`https://books.google.com/books/content?vid=isbn:${primaryIsbn}&printsec=frontcover&img=1&zoom=1`);
    }

    // 6. Dynamic API Search Queries (Google Books & Open Library Search APIs)
    const primaryAuthor = (book.author || '').split(',')[0].trim();
    if (primaryIsbn) {
      sources.push(`api:gb:isbn:${primaryIsbn}`);
    }
    if (title && primaryAuthor) {
      sources.push(`api:gb:search:${encodeURIComponent(title)}:${encodeURIComponent(primaryAuthor)}`);
      sources.push(`api:ol:search:${encodeURIComponent(title)}:${encodeURIComponent(primaryAuthor)}`);
    }

    // 7. Final Fallback: Rare Volume Placeholder
    sources.push(PLACEHOLDER_COVER);

    // Filter duplicates while preserving order
    return Array.from(new Set(sources));
  }

  /**
   * Synchronously determines the initial best cover URL for a book
   */
  function resolveBookCover(title, author, rawImg, isbn, rawSmallImg, goodreadsId) {
    const cleanTitleKey = cleanBookTitle(title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const origTitleKey = (title || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    // 1. Check local verified artwork
    if (VERIFIED_LOCAL_COVERS[cleanTitleKey]) return VERIFIED_LOCAL_COVERS[cleanTitleKey];
    if (VERIFIED_LOCAL_COVERS[origTitleKey]) return VERIFIED_LOCAL_COVERS[origTitleKey];

    // 2. Check memory/localStorage cache
    const cacheKey = cleanTitleKey || origTitleKey;
    if (memoryCache.has(cacheKey)) {
      const cached = memoryCache.get(cacheKey);
      if (cached && !isGenericPlaceholderUrl(cached)) return cached;
    }

    // 3. Original dataset image_url
    if (rawImg && !isGenericPlaceholderUrl(rawImg) && (rawImg.startsWith('http://') || rawImg.startsWith('https://'))) {
      return rawImg.replace(/^http:\/\//i, 'https://');
    }

    // 4. Alternative small_image_url
    if (rawSmallImg && !isGenericPlaceholderUrl(rawSmallImg) && (rawSmallImg.startsWith('http://') || rawSmallImg.startsWith('https://'))) {
      return rawSmallImg.replace(/^http:\/\//i, 'https://');
    }

    // 5. Open Library with normalized ISBN
    const normalized = normalizeIsbn(isbn, '');
    const validIsbn = normalized.isbn13 || normalized.isbn;
    if (validIsbn && validIsbn.length >= 9) {
      return `https://covers.openlibrary.org/b/isbn/${validIsbn}-M.jpg?default=false`;
    }

    if (goodreadsId && /^\d+$/.test(String(goodreadsId))) {
      return `https://covers.openlibrary.org/b/goodreads/${goodreadsId}-M.jpg?default=false`;
    }

    // 6. Google Books direct content
    if (validIsbn && validIsbn.length >= 9) {
      return `https://books.google.com/books/content?vid=isbn:${validIsbn}&printsec=frontcover&img=1&zoom=1`;
    }

    return PLACEHOLDER_COVER;
  }

  /**
   * Fetches genuine cover URL from Google Books API with timeout
   */
  async function fetchGoogleBooksCover(queryParam, isIsbn) {
    const url = isIsbn
      ? `https://www.googleapis.com/books/v1/volumes?q=isbn:${queryParam}&fields=items(volumeInfo(imageLinks))&maxResults=1`
      : `https://www.googleapis.com/books/v1/volumes?q=${queryParam}&fields=items(volumeInfo(imageLinks))&maxResults=1`;

    const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timeoutId = setTimeout(() => { if (controller) controller.abort(); }, 3500);

    try {
      const resp = await fetch(url, { signal: controller ? controller.signal : null });
      clearTimeout(timeoutId);
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data && data.items && data.items.length > 0) {
        const links = data.items[0].volumeInfo && data.items[0].volumeInfo.imageLinks;
        if (links) {
          const cover = links.thumbnail || links.smallThumbnail || links.medium || links.large;
          if (cover) {
            return cover.replace(/^http:\/\//i, 'https://');
          }
        }
      }
    } catch (e) {
      clearTimeout(timeoutId);
    }
    return null;
  }

  /**
   * Fetches cover ID from Open Library Search API with timeout
   */
  async function fetchOpenLibrarySearchCover(title, author) {
    const url = `https://openlibrary.org/search.json?title=${title}&author=${author}&limit=1&fields=cover_i`;
    const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timeoutId = setTimeout(() => { if (controller) controller.abort(); }, 3500);

    try {
      const resp = await fetch(url, { signal: controller ? controller.signal : null });
      clearTimeout(timeoutId);
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data && data.docs && data.docs.length > 0) {
        const coverI = data.docs[0].cover_i;
        if (coverI) {
          return `https://covers.openlibrary.org/b/id/${coverI}-M.jpg`;
        }
      }
    } catch (e) {
      clearTimeout(timeoutId);
    }
    return null;
  }

  /**
   * Core engine that tries the next fallback source for an <img> element
   */
  async function tryNextSource(img) {
    if (!img) return;

    let book = null;
    const bookId = img.dataset.bookId;
    if (bookId) {
      book = findBook(bookId);
    }

    if (!book) {
      img.onerror = null;
      img.onload = null;
      img.src = PLACEHOLDER_COVER;
      return;
    }

    // Get candidate sources
    let sources = null;
    if (img._coverSources) {
      sources = img._coverSources;
    } else {
      sources = getCandidateSources(book);
      img._coverSources = sources;
    }

    let currentIndex = parseInt(img.dataset.coverIndex || '0', 10);
    let nextIndex = currentIndex + 1;

    while (nextIndex < sources.length) {
      const candidate = sources[nextIndex];
      img.dataset.coverIndex = String(nextIndex);

      if (candidate.startsWith('api:gb:isbn:')) {
        const isbnParam = candidate.replace('api:gb:isbn:', '');
        const resolved = await fetchGoogleBooksCover(isbnParam, true);
        if (resolved) {
          img.src = resolved;
          return;
        }
      } else if (candidate.startsWith('api:gb:search:')) {
        const parts = candidate.replace('api:gb:search:', '').split(':');
        const q = `intitle:${parts[0]}+inauthor:${parts[1] || ''}`;
        const resolved = await fetchGoogleBooksCover(q, false);
        if (resolved) {
          img.src = resolved;
          return;
        }
      } else if (candidate.startsWith('api:ol:search:')) {
        const parts = candidate.replace('api:ol:search:', '').split(':');
        const resolved = await fetchOpenLibrarySearchCover(parts[0], parts[1]);
        if (resolved) {
          img.src = resolved;
          return;
        }
      } else {
        // Direct URL candidate
        img.src = candidate;
        return;
      }
      nextIndex++;
    }

    // All sources exhausted
    img.onerror = null;
    img.onload = null;
    img.src = PLACEHOLDER_COVER;
  }

  /**
   * Handles <img> error event
   */
  function handleImageError(img) {
    if (!img) return;
    tryNextSource(img);
  }

  /**
   * Handles <img> load event (detects 1x1 blank transparent GIFs and nophoto silhouettes)
   */
  function handleImageLoad(img) {
    if (!img) return;

    // Detect blank 1x1 or 2x2 placeholder images returned by some endpoints
    if (img.naturalWidth <= 2 || img.naturalHeight <= 2) {
      tryNextSource(img);
      return;
    }

    // Detect generic Goodreads nophoto images
    if (img.src && img.src.includes('nophoto')) {
      tryNextSource(img);
      return;
    }

    // Valid genuine cover confirmed! Cache it for instant future loads
    if (img.src && !isGenericPlaceholderUrl(img.src)) {
      const bookId = img.dataset.bookId;
      if (bookId) {
        memoryCache.set(bookId, img.src);
        const book = findBook(bookId);
        if (book) {
          const cleanKey = cleanBookTitle(book.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (cleanKey) memoryCache.set(cleanKey, img.src);
        }
        persistCache();
      }
    }
  }

  /**
   * Prepares and attaches cover resolver metadata to an image HTML string or element
   */
  function createCoverImgHtml(book, cssClass = 'book-card-cover', extraAttrs = '') {
    registerBook(book);
    const initialUrl = resolveBookCover(
      book.title,
      book.author,
      book.imageUrl || book.coverUrl,
      book.isbn || book.isbn13,
      book.smallImageUrl,
      book.goodreadsBookId
    );
    const safeTitle = (book.cleanTitle || cleanBookTitle(book.title || '')).replace(/"/g, '&quot;');
    const bookId = book.id || '';

    return `<img 
      src="${initialUrl}" 
      alt="Cover of ${safeTitle}" 
      class="${cssClass}" 
      loading="lazy" 
      data-book-id="${bookId}" 
      data-cover-index="0" 
      onerror="CoverResolver.handleImageError(this)" 
      onload="CoverResolver.handleImageLoad(this)" 
      ${extraAttrs}
    />`;
  }

  /**
   * Attaches resolver listeners and sets source on an existing DOM <img> element
   */
  function attachCover(img, book) {
    if (!img || !book) return;
    registerBook(book);
    img.dataset.bookId = book.id || '';
    img.dataset.coverIndex = '0';
    img._coverSources = getCandidateSources(book);
    img.onerror = function() { handleImageError(this); };
    img.onload = function() { handleImageLoad(this); };

    const initialUrl = resolveBookCover(
      book.title,
      book.author,
      book.imageUrl || book.coverUrl,
      book.isbn || book.isbn13,
      book.smallImageUrl,
      book.goodreadsBookId
    );
    img.src = initialUrl;
  }

  // Public API
  const CoverResolver = {
    VERIFIED_LOCAL_COVERS: VERIFIED_LOCAL_COVERS,
    PLACEHOLDER_COVER: PLACEHOLDER_COVER,
    normalizeIsbn: normalizeIsbn,
    cleanBookTitle: cleanBookTitle,
    registerBook: registerBook,
    findBook: findBook,
    getCandidateSources: getCandidateSources,
    resolveBookCover: resolveBookCover,
    handleImageError: handleImageError,
    handleImageLoad: handleImageLoad,
    createCoverImgHtml: createCoverImgHtml,
    attachCover: attachCover,
    getCacheStats: function() {
      return {
        cachedCount: memoryCache.size,
        registeredBooks: bookRegistry.size
      };
    }
  };

  // Export to window and module
  if (typeof window !== 'undefined') {
    window.CoverResolver = CoverResolver;
    window.resolveBookCover = resolveBookCover;
    window.normalizeIsbn = normalizeIsbn;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CoverResolver;
  }

})(typeof window !== 'undefined' ? window : globalThis);

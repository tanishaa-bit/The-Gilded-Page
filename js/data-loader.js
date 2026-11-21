/**
 * THE GILDED PAGE — DATA LOADER & PREPROCESSOR
 * 
 * Efficiently loads, parses, and normalizes the Goodbooks-10k dataset
 * (books.csv, tags.csv, book_tags.csv) and merges it seamlessly with
 * the curated 22 handcrafted library volumes.
 * 
 * Features:
 * - Robust CSV parsing handling quoted commas and escapes.
 * - Filters out non-literary Goodreads shelf noise tags (to-read, owned, etc.).
 * - Captures individual user ratings (ratings_1..5) for high-satisfaction ratio.
 * - Explicitly populates Genre, Secondary Genres, and Atmosphere on every volume.
 * - Deduplicates: Handcrafted 22 books take priority and retain their rich synopses,
 *   memorable quotes, and local artwork.
 */

let cachedDataset = null;

// Six rotating demo rating platforms (decorative demo labels)
const DEFAULT_DEMO_PLATFORMS = (typeof DEMO_RATING_PLATFORMS !== 'undefined')
  ? DEMO_RATING_PLATFORMS
  : [
      "Goodreads",
      "Google Books",
      "Amazon Books",
      "Open Library",
      "StoryGraph",
      "LibraryThing"
    ];

// Goodreads shelf noise tags to discard so only genuine literary tags populate the vector space
const NOISE_TAGS = new Set([
  'to-read', 'favorites', 'currently-reading', 'books-i-own', 'owned', 
  'favourites', 'owned-books', 're-read', 'default', 'wishlist', 
  'my-books', 'kindle', 'audiobook', 'i-own', 'ebook', 'read-in-2015',
  'read-in-2016', 'read-in-2017', 'read-in-2014', 'read-in-2013', 'read-in-2012',
  'all-time-favorites', 'library', 'ebooks', 'shelfari-favorites', 'my-library',
  'audiobooks', 'favorite', 'read-2015', 'read-2016', 'read-2014', 'read-2017',
  'own-it', 'general', 'other', 'have', 'borrowed'
]);

// Atmosphere mapping keywords for deriving Atmosphere from tags & text
const ATMOSPHERE_KEYWORDS = {
  "Dark & Suspenseful": ["dark", "suspense", "gothic", "horror", "thriller", "mystery", "spooky", "detective", "crime", "macabre", "eerie", "noir"],
  "Lyrical & Atmospheric": ["atmospheric", "lyrical", "poetic", "beautiful", "haunting", "literary", "classic-literature", "evocative", "artistic"],
  "Witty & Romantic": ["romance", "romantic", "witty", "humor", "comedy", "funny", "love", "chick-lit", "satire", "playful"],
  "Melancholic & Deep": ["melancholy", "deep", "sad", "emotional", "tragedy", "loss", "drama", "grief", "poignant", "heartbreaking"],
  "Grand & Mythical": ["mythology", "epic", "fantasy", "high-fantasy", "magic", "adventure", "world-building", "dragons", "heroic", "legend"],
  "Philosophical & Inspiring": ["philosophy", "inspirational", "thoughtful", "life", "wisdom", "meaning", "existential", "intellectual", "reflection"],
  "Cozy & Reflective": ["cozy", "reflective", "comfort", "heartwarming", "family", "friendship", "nostalgic", "gentle", "wholesome"],
  "Fast-Paced & Gripping": ["fast-paced", "action", "thriller", "page-turner", "gripping", "intense", "survival", "adrenalin", "adventure"]
};

/**
 * Robust CSV Line Parser supporting quoted fields, escaped quotes, and interior commas.
 */
function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/**
 * Derives atmosphere categories for a book from its assigned tags and text.
 */
function deriveAtmosphere(tags, title, description) {
  const text = `${title} ${description || ''} ${(tags || []).join(' ')}`.toLowerCase();
  const matchedAtmospheres = [];

  for (const [atmosphere, keywords] of Object.entries(ATMOSPHERE_KEYWORDS)) {
    for (const kw of keywords) {
      if (text.includes(kw)) {
        matchedAtmospheres.push(atmosphere);
        break;
      }
    }
  }

  return matchedAtmospheres.length > 0 
    ? matchedAtmospheres 
    : ["Lyrical & Atmospheric"];
}

/**
 * Helper to infer primary genre from literary tags.
 */
function inferGenre(tags, title) {
  const text = `${title} ${(tags || []).join(' ')}`.toLowerCase();

  const genreMap = [
    { name: "Mystery", keywords: ["mystery", "detective", "crime", "sherlock", "whodunit", "investigation"] },
    { name: "Thriller", keywords: ["thriller", "suspense", "psychological-thriller", "espionage"] },
    { name: "Romance", keywords: ["romance", "love", "romantic", "contemporary-romance", "courtship"] },
    { name: "Fantasy", keywords: ["fantasy", "magic", "epic-fantasy", "high-fantasy", "dragons", "wizards"] },
    { name: "Science Fiction", keywords: ["science-fiction", "sci-fi", "dystopia", "dystopian", "space", "alien", "time-travel"] },
    { name: "Historical Fiction", keywords: ["historical-fiction", "history", "historical", "wwii", "victorian", "medieval"] },
    { name: "Horror", keywords: ["horror", "scary", "ghosts", "vampires", "zombies", "spooky"] },
    { name: "Classics", keywords: ["classics", "classic", "literature", "school", "canon"] },
    { name: "Contemporary Fiction", keywords: ["contemporary", "fiction", "literary-fiction", "drama"] }
  ];

  for (const g of genreMap) {
    if (g.keywords.some(kw => text.includes(kw))) {
      return g.name;
    }
  }
  return "Classics";
}

/**
 * Main dataset loading and preprocessing function.
 */
async function loadDataset() {
  if (cachedDataset) return cachedDataset;

  const base = "goodbooks-10k/";
  let goodbooks = [];
  const tagIdToName = new Map();
  const bookIdToTags = new Map();

  try {
    let tagsText = null;
    let booksText = null;
    let bookTagsText = null;

    if (typeof window === 'undefined' && typeof require !== 'undefined') {
      const fs = require('fs');
      const path = require('path');
      const dir = path.resolve(__dirname, '..', base);
      try { tagsText = fs.readFileSync(path.join(dir, 'tags.csv'), 'utf8'); } catch (e) {}
      try { booksText = fs.readFileSync(path.join(dir, 'books.csv'), 'utf8'); } catch (e) {}
      try { bookTagsText = fs.readFileSync(path.join(dir, 'book_tags.csv'), 'utf8'); } catch (e) {}
    } else {
      // 1. Fetch tags.csv and books.csv in browser
      let fetchErrors = [];
      const [tagsResp, booksResp, bookTagsResp] = await Promise.all([
        fetch(base + "tags.csv").catch(err => { fetchErrors.push("tags.csv: " + err.message); return null; }),
        fetch(base + "books.csv").catch(err => { fetchErrors.push("books.csv: " + err.message); return null; }),
        fetch(base + "book_tags.csv").catch(err => { fetchErrors.push("book_tags.csv: " + err.message); return null; })
      ]);
      if (tagsResp && tagsResp.ok) tagsText = await tagsResp.text();
      else if (tagsResp && !tagsResp.ok) fetchErrors.push(`tags.csv HTTP ${tagsResp.status}`);
      if (booksResp && booksResp.ok) booksText = await booksResp.text();
      else if (booksResp && !booksResp.ok) fetchErrors.push(`books.csv HTTP ${booksResp.status}`);
      if (bookTagsResp && bookTagsResp.ok) bookTagsText = await bookTagsResp.text();
      else if (bookTagsResp && !bookTagsResp.ok) fetchErrors.push(`book_tags.csv HTTP ${bookTagsResp.status}`);

      if (fetchErrors.length > 0) {
        console.warn("The Gilded Page: Goodbooks CSV dataset fetch notices:\n  - " + fetchErrors.join("\n  - "));
      }
    }

    // 2. Parse tags.csv
    if (tagsText) {
      const tagLines = tagsText.split(/\r?\n/);
      for (let i = 1; i < tagLines.length; i++) {
        const line = tagLines[i].trim();
        if (!line) continue;
        const comma = line.indexOf(',');
        if (comma === -1) continue;
        const tagId = line.substring(0, comma);
        const tagName = line.substring(comma + 1).replace(/^"|"$/g, '').trim().toLowerCase();
        tagIdToName.set(tagId, tagName);
      }
    }

    // 3. Parse book_tags.csv (fast line scanner filtering out shelf noise)
    if (bookTagsText) {
      const btLines = bookTagsText.split(/\r?\n/);
      for (let i = 1; i < btLines.length; i++) {
        const line = btLines[i].trim();
        if (!line) continue;
        const comma1 = line.indexOf(',');
        if (comma1 === -1) continue;
        const comma2 = line.indexOf(',', comma1 + 1);
        const bookId = line.substring(0, comma1);
        const tagId = comma2 === -1 ? line.substring(comma1 + 1) : line.substring(comma1 + 1, comma2);

        const tagName = tagIdToName.get(tagId);
        if (!tagName || NOISE_TAGS.has(tagName)) continue;

        let tagsArr = bookIdToTags.get(bookId);
        if (!tagsArr) {
          tagsArr = [];
          bookIdToTags.set(bookId, tagsArr);
        }
        if (tagsArr.length < 25) {
          tagsArr.push(tagName);
        }
      }
    }

    // 4. Parse books.csv with full quote-aware parsing
    if (booksText) {
      const lines = booksText.split(/\r?\n/).filter(l => l.trim() !== "");
      if (lines.length > 1) {
        const header = parseCsvLine(lines[0]);
        const colIdx = {};
        header.forEach((h, idx) => { colIdx[h.trim()] = idx; });

        for (let i = 1; i < lines.length; i++) {
          const cols = parseCsvLine(lines[i]);
          if (cols.length < header.length - 2) continue;

          const getCol = (name) => {
            const idx = colIdx[name];
            return idx !== undefined && idx < cols.length ? cols[idx].trim() : '';
          };

          const bookId = getCol('book_id') || getCol('id') || String(i);
          const title = getCol('title') || getCol('original_title') || 'Untitled Volume';
          const author = getCol('authors') || 'Unknown Author';
          const year = parseFloat(getCol('original_publication_year')) || 1900;
          const avgRating = parseFloat(getCol('average_rating')) || 4.0;
          const ratingsCount = parseFloat(getCol('ratings_count')) || 0;
          
          // User rating distribution
          const r1 = parseFloat(getCol('ratings_1')) || 0;
          const r2 = parseFloat(getCol('ratings_2')) || 0;
          const r3 = parseFloat(getCol('ratings_3')) || 0;
          const r4 = parseFloat(getCol('ratings_4')) || 0;
          const r5 = parseFloat(getCol('ratings_5')) || 0;
          const totalDist = r1 + r2 + r3 + r4 + r5 || ratingsCount || 1;
          const highSatisfactionRatio = (r4 + r5) / totalDist;

          const rawTags = bookIdToTags.get(bookId) || [];
          const rawImg = getCol('image_url') || getCol('small_image_url') || '';
          const hasValidImg = rawImg && !rawImg.includes('nophoto') && (rawImg.startsWith('http://') || rawImg.startsWith('https://'));
          const coverUrl = hasValidImg ? rawImg : 'images/covers/antique-book-cover.svg';

          const primaryGenre = inferGenre(rawTags, title);
          const atmospheres = deriveAtmosphere(rawTags, title, '');

          const bookNum = parseInt(bookId, 10) || i;
          const demoPlatform = DEFAULT_DEMO_PLATFORMS[Math.abs(bookNum - 1) % DEFAULT_DEMO_PLATFORMS.length];

          // Ensure tags contains genre, atmosphere, and literary keywords
          const unifiedTags = Array.from(new Set([
            primaryGenre.toLowerCase(),
            ...rawTags,
            ...atmospheres.map(a => a.toLowerCase())
          ]));

          goodbooks.push({
            id: `goodbooks-${bookId}`,
            title: title,
            author: author,
            year: Math.round(year),
            genre: primaryGenre,
            secondaryGenres: rawTags.slice(0, 3),
            coverUrl: coverUrl,
            rating: avgRating,
            ratingsCount: ratingsCount,
            ratingsCountStr: ratingsCount >= 1000000 
              ? `${(ratingsCount / 1000000).toFixed(1)}M` 
              : (ratingsCount >= 1000 ? `${(ratingsCount / 1000).toFixed(0)}k` : String(ratingsCount)),
            ratingSource: "Goodreads",
            demoPlatform: demoPlatform,
            highSatisfactionRatio: highSatisfactionRatio,
            tags: unifiedTags,
            moods: atmospheres,
            shortDesc: `A distinguished ${primaryGenre.toLowerCase()} literary work by ${author}, preserved with ${ratingsCount.toLocaleString()} reader records.`,
            fullSynopsis: `“${title}” by ${author} represents a significant achievement in ${primaryGenre.toLowerCase()} literature. Inscribed in the Goodbooks-10k repository with an average rating of ${avgRating.toFixed(2)}/5.0 across ${ratingsCount.toLocaleString()} readers, this volume continues to resonate with lovers of timeless storytelling.`,
            memorableQuote: `“A book is a dream that you hold in your hand.”`,
            pages: Math.max(120, Math.min(1200, Math.round(300 + (title.length * 7) % 250))),
            era: year < 1900 ? "Victorian & 19th Century" : (year < 1940 ? "Early 20th Century" : "Contemporary Classic"),
            themes: rawTags.slice(0, 4)
          });
        }
      }
    }
    if (goodbooks.length > 0) {
      console.log(`The Gilded Page: Successfully loaded ${goodbooks.length} volumes from Goodbooks-10k repository.`);
    } else {
      console.warn("The Gilded Page: Goodbooks-10k dataset is not active (0 volumes loaded). Operating with handcrafted literary collection.");
    }
  } catch (err) {
    console.warn("The Gilded Page: Goodbooks CSV dataset load error:", err);
  }

  // 5. Deduplicate and merge with handcrafted books
  let customBooks = [];
  if (typeof ALL_LIBRARY_BOOKS !== 'undefined') {
    customBooks = ALL_LIBRARY_BOOKS;
  } else if (typeof require !== 'undefined') {
    try {
      customBooks = require('./books-data.js').ALL_LIBRARY_BOOKS || [];
    } catch (e) {}
  }
  
  // Ensure every handcrafted book has its full genre, moods, and themes inside tags, plus rotating demoPlatform
  customBooks.forEach((b, idx) => {
    const combined = [
      b.genre,
      ...(b.secondaryGenres || []),
      ...(b.moods || []),
      ...(b.themes || [])
    ].filter(Boolean).map(t => String(t).toLowerCase().trim());
    b.tags = Array.from(new Set(combined));
    b.highSatisfactionRatio = b.highSatisfactionRatio || (b.rating >= 4.5 ? 0.92 : 0.82);
    if (!b.demoPlatform) {
      b.demoPlatform = DEFAULT_DEMO_PLATFORMS[idx % DEFAULT_DEMO_PLATFORMS.length];
    }
  });

  const customNormalizedTitles = new Map();
  customBooks.forEach(b => {
    const norm = b.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    customNormalizedTitles.set(norm, b);
  });

  const uniqueGoodbooks = goodbooks.filter(gb => {
    const norm = gb.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (customNormalizedTitles.has(norm)) {
      const customMatch = customNormalizedTitles.get(norm);
      if (customMatch) {
        if (gb.tags && gb.tags.length) {
          customMatch.tags = Array.from(new Set([...customMatch.tags, ...gb.tags]));
        }
        // Verified Goodreads source from Goodbooks-10k repository
        customMatch.ratingSource = "Goodreads";
        if (!customMatch.ratingsCountStr && gb.ratingsCountStr) {
          customMatch.ratingsCountStr = gb.ratingsCountStr;
        }
        if (!customMatch.demoPlatform && gb.demoPlatform) {
          customMatch.demoPlatform = gb.demoPlatform;
        }
      }
      return false;
    }
    return true;
  });

  // Assign "Source unavailable" to any handcrafted volumes that lack a verified Goodbooks-10k record
  customBooks.forEach(b => {
    if (!b.ratingSource) {
      b.ratingSource = "Source unavailable";
    }
  });

  const unifiedLibrary = [...customBooks, ...uniqueGoodbooks];

  cachedDataset = {
    allBooks: unifiedLibrary,
    goodbooks: uniqueGoodbooks,
    customBooks: customBooks,
    tagIdToName: tagIdToName,
    bookIdToTags: bookIdToTags
  };

  return cachedDataset;
}

if (typeof window !== 'undefined') {
  window.loadDataset = loadDataset;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { loadDataset };
}

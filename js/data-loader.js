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
  "Witty & Romantic": ["witty", "humor", "comedy", "funny", "chick-lit", "satire", "playful", "banter", "charming", "lighthearted", "rom-com", "romantic-comedy"],
  "Melancholic & Deep": ["melancholy", "deep", "sad", "emotional", "tragedy", "loss", "drama", "grief", "poignant", "heartbreaking"],
  "Grand & Mythical": ["mythology", "epic", "fantasy", "high-fantasy", "magic", "adventure", "world-building", "dragons", "heroic", "legend"],
  "Philosophical & Inspiring": ["philosophy", "inspirational", "thoughtful", "life", "wisdom", "meaning", "existential", "intellectual", "reflection"],
  "Cozy & Reflective": ["cozy", "reflective", "comfort", "heartwarming", "family", "friendship", "nostalgic", "gentle", "wholesome"],
  "Fast-Paced & Gripping": ["fast-paced", "action", "thriller", "page-turner", "gripping", "intense", "survival", "adrenalin", "adventure"]
};

// Verified local high-res covers for canonical and popular volumes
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

/**
 * Strips redundant series tags from book titles while preserving the core volume title.
 * e.g., "Ouran High School Host Club, Vol. 15 (Ouran High School Host Club, #15)" -> "Ouran High School Host Club, Vol. 15"
 */
function cleanBookTitle(title) {
  if (!title) return '';
  return title
    .replace(/\s*\([^)]*(?:#\d+|Book\s+\d+|Vol\.?\s+\d+|Volume\s+\d+|Part\s+\d+)[^)]*\)\s*$/i, '')
    .trim();
}

/**
 * Extracts a normalized series identifier from title to prevent multiple volumes of the same series
 * from monopolizing top recommendation slots.
 */
function extractSeriesKey(title, author) {
  if (!title) return null;
  const primaryAuth = author ? author.split(',')[0].toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const authPrefix = primaryAuth ? primaryAuth + '_' : '';

  // 1. Parenthetical series notation, e.g. "(Ouran High School Host Club, #15)", "(Harry Potter, #1)"
  const parenMatch = title.match(/\(([^,)]+?)(?:,\s*|\s+)(?:#\d+|Book\s+\d+|Vol\.?\s+\d+|Volume\s+\d+|Part\s+\d+)[^)]*\)/i);
  if (parenMatch && parenMatch[1]) {
    const clean = parenMatch[1].trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean.length >= 3) return authPrefix + clean;
  }

  // 2. Volume/Book notation, e.g. "Ouran High School Host Club, Vol. 1"
  const volMatch = title.match(/^(.*?)(?:,\s*|\s+)(?:Vol\.?|Volume|Book)\s*\d+/i);
  if (volMatch && volMatch[1]) {
    const clean = volMatch[1].trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean.length >= 3) return authPrefix + clean;
  }

  // 3. Prominent series titles that don't always have parentheses in goodbooks:
  const lowerTitle = title.toLowerCase();
  if (lowerTitle.includes('harry potter') && (primaryAuth.includes('rowling') || lowerTitle.includes('philosopher') || lowerTitle.includes('sorcerer') || lowerTitle.includes('azkaban') || lowerTitle.includes('chamber') || lowerTitle.includes('goblet') || lowerTitle.includes('phoenix') || lowerTitle.includes('hallows') || lowerTitle.includes('halfblood'))) {
    return 'jkrowling_harrypotter';
  }
  if ((lowerTitle.includes('the lord of the rings') || lowerTitle.includes('fellowship of the ring') || lowerTitle.includes('two towers') || lowerTitle.includes('return of the king')) && primaryAuth.includes('tolkien')) {
    return 'jrrtolkien_thelordoftherings';
  }
  if (lowerTitle.includes('song of ice and fire') || (primaryAuth.includes('martin') && (lowerTitle.includes('game of thrones') || lowerTitle.includes('clash of kings') || lowerTitle.includes('storm of swords') || lowerTitle.includes('feast for crows') || lowerTitle.includes('dance with dragons')))) {
    return 'georgerrmartin_asongoficeandfire';
  }
  if (primaryAuth.includes('collins') && (lowerTitle.includes('hunger games') || lowerTitle.includes('catching fire') || lowerTitle.includes('mockingjay'))) {
    return 'suzannecollins_thehungergames';
  }
  if (primaryAuth.includes('meyer') && (lowerTitle.includes('twilight') || lowerTitle.includes('new moon') || lowerTitle.includes('eclipse') || lowerTitle.includes('breaking dawn'))) {
    return 'stepheniemeyer_twilight';
  }

  // 4. Colon prefix, e.g. "Series Name: Subtitle"
  if (title.includes(':')) {
    const beforeColon = title.split(':')[0].trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (beforeColon.length >= 4 && !beforeColon.startsWith('thestoryof') && !beforeColon.startsWith('abriefhistory')) {
      return authPrefix + beforeColon;
    }
  }

  return null;
}

/**
 * Normalizes raw ISBN fields from dataset, restoring leading zeros and computing ISBN-13
 */
function normalizeIsbn(rawIsbn, rawIsbn13) {
  if (typeof CoverResolver !== 'undefined' && CoverResolver.normalizeIsbn) {
    return CoverResolver.normalizeIsbn(rawIsbn, rawIsbn13);
  }
  let isbn10 = '';
  let isbn13 = '';

  if (rawIsbn) {
    const clean = String(rawIsbn).trim().toUpperCase().replace(/[^0-9X]/g, '');
    if (clean.length === 10) {
      isbn10 = clean;
    } else if (clean.length === 9) {
      isbn10 = '0' + clean;
    } else if (clean.length === 8) {
      isbn10 = '00' + clean;
    } else if (clean.length === 13) {
      isbn13 = clean;
    }
  }

  if (rawIsbn13) {
    const rawStr = String(rawIsbn13).trim();
    if (/^\d{13}$/.test(rawStr)) {
      isbn13 = rawStr;
    } else if (rawStr.toLowerCase().includes('e+')) {
      const num = Number(rawStr);
      if (!isNaN(num) && num > 0) {
        try {
          const expanded = BigInt(Math.round(num)).toString();
          if (expanded.length === 13) isbn13 = expanded;
        } catch (e) {}
      }
    }
  }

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
 * Resolves verified book cover, checking local assets and Open Library ISBN before falling back to SVG.
 */
function resolveBookCover(title, author, rawImg, isbn, rawSmallImg, goodreadsId) {
  if (typeof CoverResolver !== 'undefined' && CoverResolver.resolveBookCover) {
    return CoverResolver.resolveBookCover(title, author, rawImg, isbn, rawSmallImg, goodreadsId);
  }
  const clean = cleanBookTitle(title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const orig = (title || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  if (VERIFIED_LOCAL_COVERS[clean]) return VERIFIED_LOCAL_COVERS[clean];
  if (VERIFIED_LOCAL_COVERS[orig]) return VERIFIED_LOCAL_COVERS[orig];

  if (rawImg && !rawImg.includes('nophoto') && (rawImg.startsWith('http://') || rawImg.startsWith('https://'))) {
    return rawImg.replace(/^http:\/\//i, 'https://');
  }

  if (rawSmallImg && !rawSmallImg.includes('nophoto') && (rawSmallImg.startsWith('http://') || rawSmallImg.startsWith('https://'))) {
    return rawSmallImg.replace(/^http:\/\//i, 'https://');
  }

  const normalized = normalizeIsbn(isbn, '');
  const cleanIsbn = normalized.isbn13 || normalized.isbn;
  if (cleanIsbn && cleanIsbn.length >= 9 && cleanIsbn !== '0') {
    return `https://covers.openlibrary.org/b/isbn/${cleanIsbn}-M.jpg?default=false`;
  }

  if (goodreadsId && /^\d+$/.test(String(goodreadsId))) {
    return `https://covers.openlibrary.org/b/goodreads/${goodreadsId}-M.jpg?default=false`;
  }

  return 'images/covers/antique-book-cover.svg';
}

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

          const rawId = getCol('id') || String(i);
          const bookId = getCol('book_id') || rawId;
          const goodreadsBookId = getCol('goodreads_book_id') || getCol('best_book_id') || bookId;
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
          const rawImg = getCol('image_url') || '';
          const rawSmallImg = getCol('small_image_url') || '';
          const rawIsbn = getCol('isbn') || '';
          const rawIsbn13 = getCol('isbn13') || '';
          const { isbn, isbn13 } = normalizeIsbn(rawIsbn, rawIsbn13);
          const cleanTitle = cleanBookTitle(title);
          const coverUrl = resolveBookCover(title, author, rawImg, isbn || isbn13, rawSmallImg, goodreadsBookId);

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

          const bookObj = {
            id: `goodbooks-${bookId}`,
            goodreadsBookId: goodreadsBookId,
            title: title,
            cleanTitle: cleanTitle,
            author: author,
            year: Math.round(year),
            genre: primaryGenre,
            secondaryGenres: rawTags.slice(0, 3),
            coverUrl: coverUrl,
            imageUrl: rawImg,
            smallImageUrl: rawSmallImg,
            isbn: isbn,
            isbn13: isbn13,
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
          };

          if (typeof CoverResolver !== 'undefined' && CoverResolver.registerBook) {
            CoverResolver.registerBook(bookObj);
          }

          goodbooks.push(bookObj);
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
    b.cleanTitle = b.cleanTitle || cleanBookTitle(b.title);
    if (b.isbn || b.isbn13) {
      const norm = normalizeIsbn(b.isbn, b.isbn13);
      b.isbn = norm.isbn || b.isbn;
      b.isbn13 = norm.isbn13 || b.isbn13;
    }
    b.coverUrl = resolveBookCover(b.title, b.author, b.coverUrl, b.isbn || b.isbn13, b.smallImageUrl, b.goodreadsBookId);
    if (typeof CoverResolver !== 'undefined' && CoverResolver.registerBook) {
      CoverResolver.registerBook(b);
    }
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
        if (!customMatch.isbn && gb.isbn) customMatch.isbn = gb.isbn;
        if (!customMatch.isbn13 && gb.isbn13) customMatch.isbn13 = gb.isbn13;
        if (!customMatch.goodreadsBookId && gb.goodreadsBookId) customMatch.goodreadsBookId = gb.goodreadsBookId;
        if (!customMatch.imageUrl && gb.imageUrl) customMatch.imageUrl = gb.imageUrl;
        if (!customMatch.smallImageUrl && gb.smallImageUrl) customMatch.smallImageUrl = gb.smallImageUrl;
        if (typeof CoverResolver !== 'undefined' && CoverResolver.registerBook) {
          CoverResolver.registerBook(customMatch);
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
  window.cleanBookTitle = cleanBookTitle;
  window.extractSeriesKey = extractSeriesKey;
  window.resolveBookCover = resolveBookCover;
  window.VERIFIED_LOCAL_COVERS = VERIFIED_LOCAL_COVERS;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 
    loadDataset, 
    cleanBookTitle, 
    extractSeriesKey, 
    resolveBookCover, 
    VERIFIED_LOCAL_COVERS 
  };
}

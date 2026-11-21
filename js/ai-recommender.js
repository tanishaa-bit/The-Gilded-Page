/**
 * THE GILDED PAGE — AI LITERARY RECOMMENDATION ENGINE
 * 
 * Architecture:
 * 1. Hybrid Literary Graph & Semantic Matcher (Client-side)
 * 2. Backend Integration Point: Ready to connect to any Gemini / Flask / FastAPI / Node endpoint
 */

class LiteraryRecommender {
  constructor(booksDataset, options = {}) {
    this.books = booksDataset || [];
    // Configuration for backend AI recommendation service
    this.apiEndpoint = options.apiEndpoint || null; // e.g., '/api/recommend'
    this.useExternalBackend = Boolean(options.apiEndpoint);
  }

  /**
   * Main recommendation dispatch method.
   * If a live AI backend endpoint is provided, it calls the backend.
   * Otherwise, it executes the literary graph recommendation algorithm.
   */
  async recommend(preferences) {
    if (this.useExternalBackend && this.apiEndpoint) {
      try {
        const response = await fetch(this.apiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(preferences)
        });
        if (response.ok) {
          const data = await response.json();
          return {
            source: 'remote-ai',
            results: data.recommendations
          };
        }
      } catch (err) {
        console.warn('The Gilded Page: Remote AI backend unreachable. Falling back to internal literary graph engine.', err);
      }
    }

    // Default: Execute deterministic literary knowledge-graph scoring
    return {
      source: 'literary-graph',
      results: this._scoreAndRankBooks(preferences)
    };
  }

  /**
   * Evaluates each book in the archive against user preferences:
   * - Genre synergy (Weight: 35%)
   * - Mood resonance (Weight: 25%)
   * - Thematic alignment (Weight: 20%)
   * - Era & Setting affinity (Weight: 10%)
   * - Custom prose / keyword query matching (Weight: 10%)
   */
  _scoreAndRankBooks(prefs) {
    const {
      genres = [],
      moods = [],
      themes = [],
      eras = [],
      favouriteAuthor = '',
      customQuery = ''
    } = prefs;

    const scored = this.books.map(book => {
      let score = 0;
      let reasons = [];

      // 1. Genre Evaluation
      if (genres.length > 0) {
        const bookGenres = [book.genre, ...(book.secondaryGenres || [])].map(g => g.toLowerCase());
        const matchedGenres = genres.filter(g => bookGenres.some(bg => bg.includes(g.toLowerCase())));
        if (matchedGenres.length > 0) {
          const genreScore = Math.min(35, matchedGenres.length * 18);
          score += genreScore;
          reasons.push(`Alongs your affinity for ${matchedGenres.join(' and ')}`);
        }
      } else {
        score += 15; // Neutral baseline
      }

      // 2. Mood Resonance
      if (moods.length > 0 && book.moods) {
        const matchedMoods = moods.filter(m => 
          book.moods.some(bm => bm.toLowerCase() === m.toLowerCase())
        );
        if (matchedMoods.length > 0) {
          const moodScore = Math.min(25, matchedMoods.length * 14);
          score += moodScore;
          reasons.push(`Echoes your desire for a ${matchedMoods[0].toLowerCase()} journey`);
        }
      } else {
        score += 10;
      }

      // 3. Thematic Alignment
      if (themes.length > 0 && book.themes) {
        const matchedThemes = themes.filter(t => 
          book.themes.some(bt => bt.toLowerCase().includes(t.toLowerCase()) || t.toLowerCase().includes(bt.toLowerCase()))
        );
        if (matchedThemes.length > 0) {
          const themeScore = Math.min(20, matchedThemes.length * 10);
          score += themeScore;
          reasons.push(`Explores deep questions of ${matchedThemes.join(', ')}`);
        }
      } else {
        score += 10;
      }

      // 4. Era & Historical Setting
      if (eras.length > 0 && book.era) {
        const matchedEra = eras.some(e => book.era.toLowerCase().includes(e.toLowerCase()));
        if (matchedEra) {
          score += 10;
          reasons.push(`Rooted in the timeless ambiance of the ${book.era}`);
        }
      } else {
        score += 5;
      }

      // 5. Author Search / Favoritism
      if (favouriteAuthor && favouriteAuthor.trim()) {
        const authorQuery = favouriteAuthor.toLowerCase().trim();
        if (book.author.toLowerCase().includes(authorQuery)) {
          score += 25;
          reasons.push(`Authored by ${book.author}`);
        }
      }

      // 6. Free-form Query & Keyword Semantic Scanning
      if (customQuery && customQuery.trim().length > 2) {
        const tokens = customQuery.toLowerCase().split(/\s+/).filter(t => t.length > 3);
        const corpus = `${book.title} ${book.author} ${book.shortDesc} ${book.fullSynopsis} ${book.memorableQuote} ${(book.themes || []).join(' ')}`.toLowerCase();
        
        let tokenHits = 0;
        tokens.forEach(tok => {
          if (corpus.includes(tok)) tokenHits++;
        });

        if (tokenHits > 0) {
          const queryScore = Math.min(15, tokenHits * 5);
          score += queryScore;
          reasons.push(`Strong textual synergy with your reflection "${customQuery.slice(0, 32)}..."`);
        }
      }

      // Base quality rating booster (0 to 5 points)
      score += (book.rating - 4.0) * 5;

      // Normalization
      const finalPercentage = Math.min(99, Math.max(68, Math.round(score)));

      let rationale = reasons.length > 0 
        ? reasons.slice(0, 2).join('; ') + '.' 
        : `A cherished classic that pairs exquisitely with discerning literary tastes.`;

      return {
        book,
        matchScore: finalPercentage,
        rationale
      };
    });

    // Sort descending by match score
    scored.sort((a, b) => b.matchScore - a.matchScore);

    return scored;
  }
}

/**
 * THE GILDED PAGE — APPLICATION CONTROLLER
 * Orchestrates vintage book carousel, AI discovery wizard, interactive folio modal,
 * genre catalog filtering, and saved reading ledger.
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize genuine K-NN Recommender
  if (typeof KNNRecommender === 'undefined') {
    console.error("The Gilded Page: Critical Error - KNNRecommender is not defined. Ensure js/knn-recommender.js is loaded.");
  }
  const recommender = new KNNRecommender();

  // 2. Reading Ledger state from localStorage
  let savedLedger = JSON.parse(localStorage.getItem('gilded_page_ledger') || '[]');

  // 3. UI Element References
  const carouselTrack = document.getElementById('carouselTrack');
  const bookModal = document.getElementById('bookModal');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const ledgerDrawer = document.getElementById('ledgerDrawer');
  const ledgerDrawerList = document.getElementById('ledgerDrawerList');
  const ledgerCountBadge = document.getElementById('ledgerCountBadge');
  const ledgerDrawerCount = document.getElementById('ledgerDrawerCount');
  const openLedgerBtn = document.getElementById('openLedgerBtn');
  const closeLedgerBtn = document.getElementById('closeLedgerBtn');
  const mobileNavToggle = document.getElementById('mobileNavToggle');
  const navMenu = document.getElementById('navMenu');

  // AI discovery elements
  const btnDiscoverAI = document.getElementById('btnDiscoverAI');
  const aiConsultingState = document.getElementById('aiConsultingState');
  const aiResultsPanel = document.getElementById('aiResultsPanel');
  const aiResultsGrid = document.getElementById('aiResultsGrid');
  const aiAuthorInput = document.getElementById('aiAuthorInput');
  const aiTagsInput = document.getElementById('aiTagsInput');
  const validationHintModal = document.getElementById('validationHintModal');
  const validationModalCloseBtn = document.getElementById('validationModalCloseBtn');
  const btnValidationGotIt = document.getElementById('btnValidationGotIt');

  // Recommendation section elements
  const filterTabsContainer = document.getElementById('filterTabsContainer');
  const recommendationsGrid = document.getElementById('recommendationsGrid');

  // Six rotating decorative demo rating platform labels
  const DEMO_RATING_PLATFORMS = [
    "Goodreads",
    "Google Books",
    "Amazon Books",
    "Open Library",
    "StoryGraph",
    "LibraryThing"
  ];

  function getDemoRatingSource(book, fallbackIndex = 0) {
    if (book && book.demoPlatform) return book.demoPlatform;
    if (book && book.id) {
      const match = String(book.id).match(/\d+/);
      if (match) {
        const num = parseInt(match[0], 10);
        return DEMO_RATING_PLATFORMS[Math.abs(num - 1) % DEMO_RATING_PLATFORMS.length];
      }
      let hash = 0;
      const str = String(book.id);
      for (let i = 0; i < str.length; i++) {
        hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
      }
      return DEMO_RATING_PLATFORMS[hash % DEMO_RATING_PLATFORMS.length];
    }
    return DEMO_RATING_PLATFORMS[(fallbackIndex || 0) % DEMO_RATING_PLATFORMS.length];
  }

  function formatRatingsCount(book) {
    let raw = book ? (book.ratingsCountStr || book.ratingsCount) : null;
    if (!raw && raw !== 0) return '10K ratings';
    let str = String(raw).trim();
    if (/^\d+$/.test(str)) {
      const num = parseInt(str, 10);
      if (num >= 1000000) str = (num / 1000000).toFixed(1) + 'M';
      else if (num >= 1000) str = Math.round(num / 1000) + 'K';
    }
    str = str.replace(/k\b/i, 'K');
    if (!str.toLowerCase().includes('rating')) {
      str += ' ratings';
    }
    return str;
  }

  // --------------------------------------------------------------------------
  // CAROUSEL GENERATION (10 Specified Books, Seamless Duplicate Loop)
  // Decorative, continuously animated showcase
  // --------------------------------------------------------------------------
  function initFeaturedCarousel() {
    if (!carouselTrack) return;
    
    // If track is empty, generate from dataset (10 books duplicated for seamless loop)
    if (carouselTrack.children.length === 0 && typeof FEATURED_BOOKS !== 'undefined') {
      const sequence = [...FEATURED_BOOKS, ...FEATURED_BOOKS];
      carouselTrack.innerHTML = sequence.map((book) => `
        <article class="carousel-card" data-book-id="${book.id}">
          <div class="carousel-cover-container">
            <div class="book-spine-edge"></div>
            <img 
              src="${book.coverUrl}" 
              alt="Cover of ${book.title}" 
              class="carousel-cover" 
              loading="lazy"
              onerror="this.onerror=null; this.src='images/covers/antique-book-cover.svg';"
            />
          </div>
          <div class="carousel-meta">
            <h4 class="carousel-title">${book.title}</h4>
            <p class="carousel-author">${book.author}</p>
          </div>
        </article>
      `).join('');
    }

    // Purely decorative: click and keyboard popup interactions disabled
  }

  // --------------------------------------------------------------------------
  // CURATED SHELF COLLECTION GRID & 10 GENRE FILTER TABS
  // --------------------------------------------------------------------------
  function initRecommendationsGrid() {
    if (!recommendationsGrid) return;
    const collection = (typeof CURATED_SHELF_COLLECTION !== 'undefined' && CURATED_SHELF_COLLECTION.length)
      ? CURATED_SHELF_COLLECTION
      : ALL_LIBRARY_BOOKS;

    // Strict genre matching helper
    function getBooksByGenre(genre) {
      const norm = str => String(str || '').toLowerCase().replace(/&amp;/g, '&').trim();
      return collection.filter(b => norm(b.genre) === norm(genre));
    }

    // Default active filter on load is "Classics" (exactly 5 books, never full collection)
    renderBooksGrid(getBooksByGenre('Classics'));

    // Setup 10 genre filter clicks
    if (filterTabsContainer) {
      filterTabsContainer.querySelectorAll('.filter-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          filterTabsContainer.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          const genreFilter = tab.getAttribute('data-genre');
          renderBooksGrid(getBooksByGenre(genreFilter));
        });
      });
    }
  }

  function renderBooksGrid(books) {
    if (!recommendationsGrid) return;

    if (!books || books.length === 0) {
      recommendationsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 40px; font-style: italic; color: var(--color-vintage-brown);">
          No tomes match this specific criteria in our current archives.
        </div>
      `;
      return;
    }

    recommendationsGrid.innerHTML = books.map((book) => {
      const isSaved = savedLedger.some(item => item.id === book.id);
      const ratingScore = `${parseFloat(book.rating || 4.0).toFixed(1)}/5`;
      const ratingsCountText = formatRatingsCount(book);
      const ratingSourceText = book.ratingSource || 'Goodreads';

      // Authentic memorable quote enclosed in elegant quotation marks
      let quoteHtml = '';
      if (book.memorableQuote && book.memorableQuote.trim()) {
        const cleanQuote = book.memorableQuote.trim().replace(/^[“"']+|[”"']+$/g, '');
        quoteHtml = `<p class="book-card-quote">“${cleanQuote}”</p>`;
      } else if (book.shortDesc) {
        quoteHtml = `<p class="book-card-quote fallback-teaser">${book.shortDesc}</p>`;
      }

      return `
        <article class="book-card" data-book-id="${book.id}">
          <div class="book-card-inner">
            <div class="book-card-cover-wrap" onclick="window.TheGildedPage.openModal('${book.id}')">
              <div class="book-spine-edge"></div>
              <img 
                src="${book.coverUrl}" 
                alt="Book cover of ${book.title}" 
                class="book-card-cover" 
                loading="lazy" 
                onerror="this.onerror=null; this.src='images/covers/antique-book-cover.svg';"
              />
            </div>
            <div class="book-card-info">
              <span class="book-card-genre-pill">${book.genre}</span>
              <h3 class="book-card-title" onclick="window.TheGildedPage.openModal('${book.id}')">${book.title}</h3>
              <p class="book-card-author">${book.author} (${book.year})</p>
              <div class="book-card-rating">
                <span class="rating-star">★</span>
                <span class="rating-val">${ratingScore}</span>
                <span class="rating-sep">·</span>
                <span class="rating-count">${ratingsCountText}</span>
                <span class="rating-sep">·</span>
                <span class="rating-source">${ratingSourceText}</span>
              </div>
            </div>
          </div>
          ${quoteHtml}
          <div class="book-card-actions">
            <button class="btn btn-burgundy btn-sm" onclick="window.TheGildedPage.openModal('${book.id}')">
              <span class="diamond-bullet">◆</span> UNVEIL THE STORY
            </button>
            <button 
              class="btn-icon-save ${isSaved ? 'saved' : ''}" 
              title="${isSaved ? 'Remove from Reading Ledger' : 'Add to Reading Ledger'}"
              onclick="window.TheGildedPage.toggleSaveBook('${book.id}', this)"
            >
              ${isSaved ? '★' : '☆'}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  // --------------------------------------------------------------------------
  // EMPTY PREFERENCE VALIDATION MODAL
  // --------------------------------------------------------------------------
  function openValidationHintModal() {
    if (!validationHintModal) return;
    validationHintModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeValidationHintModal() {
    if (!validationHintModal) return;
    validationHintModal.classList.remove('active');
    const anyActive = document.querySelector('.modal-backdrop.active');
    if (!anyActive) {
      document.body.style.overflow = '';
    }
  }

  if (validationModalCloseBtn) {
    validationModalCloseBtn.addEventListener('click', closeValidationHintModal);
  }
  if (btnValidationGotIt) {
    btnValidationGotIt.addEventListener('click', closeValidationHintModal);
  }
  if (validationHintModal) {
    validationHintModal.addEventListener('click', (e) => {
      if (e.target === validationHintModal) closeValidationHintModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && validationHintModal && validationHintModal.classList.contains('active')) {
      closeValidationHintModal();
    }
  });

  // --------------------------------------------------------------------------
  // AI DISCOVERY WIZARD INTERACTION
  // --------------------------------------------------------------------------
  if (btnDiscoverAI) {
    btnDiscoverAI.addEventListener('click', async () => {
      // 1. Collect selected preferences (exactly 5 categories: Genre, Atmosphere, Author, Tags, User Ratings)
      const selectedGenres = Array.from(document.querySelectorAll('input[name="ai_genre"]:checked')).map(el => el.value);
      const selectedAtmosphere = Array.from(document.querySelectorAll('input[name="ai_atmosphere"]:checked')).map(el => el.value);
      
      const authorInput = document.getElementById('aiAuthorInput');
      const selectedAuthor = authorInput ? authorInput.value.trim() : '';

      const tagsInput = document.getElementById('aiTagsInput');
      const selectedTags = tagsInput && tagsInput.value.trim()
        ? tagsInput.value.split(',').map(t => t.trim()).filter(Boolean)
        : [];

      let selectedRating = '';
      const ratingSelect = document.getElementById('aiUserRating');
      if (ratingSelect && ratingSelect.tagName === 'SELECT') {
        selectedRating = ratingSelect.value || '';
      } else {
        const ratingChecked = document.querySelector('input[name="ai_userRating"]:checked');
        selectedRating = ratingChecked ? ratingChecked.value : '';
      }

      // Validation: Check if at least ONE of the 5 preferences is selected or entered
      const hasPreference = (
        selectedGenres.length > 0 ||
        selectedAtmosphere.length > 0 ||
        Boolean(selectedAuthor) ||
        selectedTags.length > 0 ||
        Boolean(selectedRating)
      );

      if (!hasPreference) {
        openValidationHintModal();
        return;
      }

      // 2. Transition to consulting animation
      btnDiscoverAI.disabled = true;
      btnDiscoverAI.innerHTML = `<span class="diamond-bullet">◆</span> Consulting the Literary Oracle...`;
      if (aiConsultingState) aiConsultingState.style.display = 'block';
      if (aiResultsPanel) aiResultsPanel.style.display = 'none';
      resetBlindDate();

      // Scroll smoothly to consultation status
      aiConsultingState.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

      // 3. Execute genuine K-NN recommendation query
      setTimeout(async () => {
        try {
          if (!recommender) {
            throw new Error("K-NN Recommender engine is not initialized.");
          }

          const response = await recommender.recommend({
            genres: selectedGenres,
            atmosphere: selectedAtmosphere,
            author: selectedAuthor,
            tags: selectedTags,
            userRatingPref: selectedRating
          });

          const rankedItems = (response.results || []).slice(0, 10);
          renderAiResults(rankedItems);

          if (aiConsultingState) aiConsultingState.style.display = 'none';
          if (aiResultsPanel) {
            aiResultsPanel.style.display = 'block';
            aiResultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }

          if (rankedItems && rankedItems.length > 0) {
            initBlindDate(rankedItems);
          } else {
            resetBlindDate();
          }
        } catch (err) {
          console.error("K-NN Recommendation failed:", err);
          if (aiConsultingState) aiConsultingState.style.display = 'none';
          resetBlindDate();
        } finally {
          btnDiscoverAI.disabled = false;
          btnDiscoverAI.innerHTML = `<span class="diamond-bullet">◆</span> Discover Your Next Read <span class="diamond-bullet">◆</span>`;
        }
      }, 800);
    });
  }

  // --------------------------------------------------------------------------
  // THE TEA ☕ — Engrossing, Genre-Appropriate Story Teasers
  // --------------------------------------------------------------------------
  const CURATED_TEAS = {
    "pride-and-prejudice": "Sparks fly when sharp-tongued Elizabeth Bennet meets the haughty Mr. Darcy. Beneath the polished manners of Regency society lies a tempestuous battle of pride, unspoken attraction, and wounded vanity.",
    "prideandprejudice": "Sparks fly when sharp-tongued Elizabeth Bennet meets the haughty Mr. Darcy. Beneath the polished manners of Regency society lies a tempestuous battle of pride, unspoken attraction, and wounded vanity.",
    "the-great-gatsby": "Behind the dazzling jazz parties and flowing champagne of West Egg, a mysterious millionaire harbors an all-consuming obsession for a woman he can never truly possess.",
    "thegreatgatsby": "Behind the dazzling jazz parties and flowing champagne of West Egg, a mysterious millionaire harbors an all-consuming obsession for a woman he can never truly possess.",
    "jane-eyre": "An orphaned governess finds unexpected tenderness in the brooding master of Thornfield Hall, but the ancient estate conceals a harrowing secret locked behind heavy doors.",
    "janeeyre": "An orphaned governess finds unexpected tenderness in the brooding master of Thornfield Hall, but the ancient estate conceals a harrowing secret locked behind heavy doors.",
    "the-picture-of-dorian-gray": "A corrupting bargain preserves a young man's angelic youth, while in a shuttered garret, a hidden canvas festers with every depraved deed he commits.",
    "thepictureofdoriangray": "A corrupting bargain preserves a young man's angelic youth, while in a shuttered garret, a hidden canvas festers with every depraved deed he commits.",
    "and-then-there-were-none": "Ten strangers with blood on their consciences are trapped on a desolate island, where an unseen judge executes them one by one to the rhythm of a sinister nursery rhyme.",
    "andthentherewerenone": "Ten strangers with blood on their consciences are trapped on a desolate island, where an unseen judge executes them one by one to the rhythm of a sinister nursery rhyme.",
    "the-hobbit": "A quiet, comfort-loving homebody is whisked away on a perilous quest through treacherous goblin tunnels and enchanted forests toward the lair of a sleeping dragon.",
    "thehobbit": "A quiet, comfort-loving homebody is whisked away on a perilous quest through treacherous goblin tunnels and enchanted forests toward the lair of a sleeping dragon.",
    "frankenstein": "Driven by reckless ambition, a young scientist dares to create life from the dead, only to abandon his lonely creature to a devastating spiral of rejection and vengeance.",
    "the-book-thief": "Narrated by Death himself, a young German foster girl discovers that stolen words and shared stories are the only refuge from a world engulfed in devastation.",
    "thebookthief": "Narrated by Death himself, a young German foster girl discovers that stolen words and shared stories are the only refuge from a world engulfed in devastation.",
    "the-alchemist": "Guided by recurring omens, an Andalusian shepherd boy journeys across the North African deserts in search of a hidden treasure, learning that destiny demands listening to the soul of the world.",
    "thealchemist": "Guided by recurring omens, an Andalusian shepherd boy journeys across the North African deserts in search of a hidden treasure, learning that destiny demands listening to the soul of the world.",
    "wuthering-heights": "An untamed, vengeful obsession across the bleak Yorkshire moors binds Heathcliff and Catherine in a furious love that outlasts life and haunts the living.",
    "wutheringheights": "An untamed, vengeful obsession across the bleak Yorkshire moors binds Heathcliff and Catherine in a furious love that outlasts life and haunts the living.",
    "dracula": "From a crumbling castle in the Carpathian mountains, an ancient vampire stalks Victorian London, drawing an intrepid band of scholars into a midnight battle for their souls.",
    "the-hound-of-the-baskervilles": "A spectral hound with blazing eyes is said to stalk the heirs of a cursed Devonshire family across treacherous, fog-shrouded bogs where any misstep means doom.",
    "thehoundofthebaskervilles": "A spectral hound with blazing eyes is said to stalk the heirs of a cursed Devonshire family across treacherous, fog-shrouded bogs where any misstep means doom.",
    "crime-and-punishment": "A destitute student convinces himself he is above the moral law, but committing murder plunges him into a feverish psychological duel with an unyielding investigator.",
    "crimeandpunishment": "A destitute student convinces himself he is above the moral law, but committing murder plunges him into a feverish psychological duel with an unyielding investigator.",
    "1984": "Under the unblinking gaze of Big Brother, a lone clerk dares to commit the ultimate thoughtcrime—falling into forbidden love and dreaming of an unwritten rebellion.",
    "rebecca": "A naive newlywed enters the imposing gothic manor of Manderley, only to find the ghostly memory and devoted servants of her husband's glamorous first wife watching her every move.",
    "the-shadow-of-the-wind": "In post-war Barcelona, selecting a forgotten book from an underground labyrinth entangles an antiquarian's son in a deadly mystery involving a murdered author and a faceless stranger.",
    "theshadowofthewind": "In post-war Barcelona, selecting a forgotten book from an underground labyrinth entangles an antiquarian's son in a deadly mystery involving a murdered author and a faceless stranger.",
    "dune": "Betrayal strands young Paul Atreides upon a savage desert planet where colossal sandworms roam and control over the cosmos's rarest resource sparks an apocalyptic holy war.",
    "sense-and-sensibility": "Two devoted sisters face the stinging betrayals and ruthless fortune-hunters of English society—one battling quietly through heartbreak, the other swept into devastating romantic ruin.",
    "senseandsensibility": "Two devoted sisters face the stinging betrayals and ruthless fortune-hunters of English society—one battling quietly through heartbreak, the other swept into devastating romantic ruin.",
    "the-fellowship-of-the-ring": "An unassuming gold band capable of bending the world to utter darkness must be carried into the heart of an enemy realm by a fragile alliance of mortal heroes.",
    "thefellowshipofthering": "An unassuming gold band capable of bending the world to utter darkness must be carried into the heart of an enemy realm by a fragile alliance of mortal heroes.",
    "great-expectations": "An anonymous fortune lifts a humble village orphan into high society, blinding him to true loyalty as he pursues the icy affection of a cruel beauty.",
    "greatexpectations": "An anonymous fortune lifts a humble village orphan into high society, blinding him to true loyalty as he pursues the icy affection of a cruel beauty.",
    "all-the-light-we-cannot-see": "In war-torn occupied France, the paths of a blind girl clutching an intricate wooden puzzle and a brilliant German radio technician converge around a legendary cursed gemstone.",
    "allthelightwecannotsee": "In war-torn occupied France, the paths of a blind girl clutching an intricate wooden puzzle and a brilliant German radio technician converge around a legendary cursed gemstone.",
    "the-midnight-library": "Suspended between life and death, an infinite library offers an opportunity to undo every regret, opening doors to alternate lifetimes where different choices were made.",
    "themidnightlibrary": "Suspended between life and death, an infinite library offers an opportunity to undo every regret, opening doors to alternate lifetimes where different choices were made.",
    
    // Key literary classics & common favorites from Goodbooks-10k
    "emma": "A well-meaning but hopelessly blind matchmaker meddles in everyone else's romantic affairs, completely unprepared for the scandalous revelations awaiting her own heart.",
    "ladysusan": "A wickedly brilliant, unapologetic widow plots to secure wealthy husbands for herself and her daughter, leaving high-society outrage and broken men in her wake.",
    "persuasion": "Years after yielding to family pressure to break off her engagement, a woman is thrust back into the orbit of the man she never stopped loving—now wealthy, proud, and distant.",
    "prideandprejudiceandzombies": "Regency etiquette faces a gruesome undead outbreak, forcing Elizabeth Bennet to master martial arts while fending off arrogant Mr. Darcy's inconvenient affections.",
    "thecompletenovels": "A grand panorama of wit, gossip, societal maneuvering, and turbulent courtships across six timeless masterworks of romantic intrigue.",
    "intensity": "A weekend guest in a secluded Oregon home is thrust into a terrifying battle of wits and courage when an uninvited psychopath turns an evening into a desperate fight for survival.",
    "roughcountry": "A wealthy lodge owner is gunned down with a target bow, pulling investigator Virgil Flowers into a treacherous web where small-town secrets prove deadlier than the wild.",
    "invisibleprey": "A ruthless string of quiet home invasions masks a cold-blooded conspiracy, testing Lucas Davenport's instincts against killers who leave no witnesses behind.",
    "stormprey": "When a routine hospital heist goes violently wrong, a desperate crew of thieves targets a doctor's family, triggering an unyielding chase where mercy is off the table.",
    "birdman": "A horrific discovery in the shadows of London pulls a tormented detective into a chilling manhunt for a predator who leaves a grotesque signature on every victim.",
    "theredeemer": "A sniper assassination amid Christmas carolers sends detective Harry Hole into the frozen underworld of Oslo, where the killer is tracking down a secret that cannot be forgiven.",
    "theburningwire": "A sadistic killer weaponizes the electric grid, turning everyday light switches into execution chambers and forcing Lincoln Rhyme into a high-stakes duel against the clock.",
    "thebonecollector": "Paralyzed forensic genius Lincoln Rhyme and a rookie street cop join forces to decipher a sadistic killer's ancient riddles before his next victim's time expires.",
    "thecoldmoon": "A calculating murderer obsessed with clockwork precision leaves chilling timepieces beside his victims, launching a battle of forensic intellect against pure cruelty.",
    "everydeadthing": "A haunted former detective is dragged out of retirement when a depraved killer resurfaces, opening old wounds and blurring the boundary between vengeance and madness.",
    "thetwotowers": "Scattered across hostile frontiers, the fractured Fellowship fights for survival against monstrous armies while the lure of the One Ring poisons the journey toward Mordor.",
    "thereturnoftheking": "Ancient kingdoms make their final stand in a siege against overwhelming dark legions, while two weary hobbits drag themselves into the fiery heart of doom.",
    "foolsfate": "Bitter betrayals and ancient ice dragons test the unbreakable bond between a royal assassin and his beloved prince on a perilous quest that could cost their lives.",
    "assassinsquest": "Left for dead and reviled as an outcast, FitzChivalry Farseer embarks on a lonely, treacherous trek to avenge his fallen king and awaken the mythical Elderlings.",
    "shipofmagic": "Carved from enchanted wizardwood, sentient liveships awaken with the memories of generations, plunging merchant families and rogue pirates into a deadly war on the high seas.",
    "thefarseertrilogy": "Royal bastards, court poisoners, and untamed telepathic bonds weave an unforgettable saga of sacrifice, forbidden magic, and heartbreak across a kingdom at war.",
    "thehungergames": "Sixteen-year-old Katniss Everdeen volunteers for a televised death match where surviving means balancing lethal combat with a televised romance that becomes dangerously real.",
    "harrypotterandthesorcerersstone": "A mistreated boy receives a midnight letter delivered by an owl, unlocking a world of breathtaking magic, legendary secrets, and an ancient dark enemy.",
    "tokillamockingbird": "Through the innocent eyes of young Scout Finch, a courageous Southern lawyer stands alone against town prejudice in a trial that reveals the highest and lowest of human nature."
  };

  function generateBookTea(book) {
    if (!book) return "An alluring volume whose pages whisper of hidden depths and unforgettable human drama.";

    const normKey = (book.id || '').toLowerCase().replace(/^goodbooks-/, '');
    const normTitle = (book.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (CURATED_TEAS[normKey]) return CURATED_TEAS[normKey];
    if (CURATED_TEAS[normTitle]) return CURATED_TEAS[normTitle];

    // Check substring match in curated teas for books with series tags in titles
    for (const [key, tea] of Object.entries(CURATED_TEAS)) {
      if (key.length >= 6 && (normTitle.includes(key) || normKey.includes(key))) {
        return tea;
      }
    }

    // Genre-appropriate dynamic synthesis using actual themes, tags, and story signals
    const genre = (book.genre || 'Classics').toLowerCase();
    const tags = (book.tags || []).map(t => String(t).toLowerCase());
    const title = (book.title || '').replace(/\s*\([^)]*\)/g, '').trim();
    const hasTag = (...keywords) => keywords.some(kw => tags.some(t => t.includes(kw)));

    let seed = 0;
    for (let i = 0; i < title.length; i++) seed += title.charCodeAt(i);

    // 1. ROMANCE (Love, chemistry and heartbreak)
    if (genre.includes('romance') || hasTag('romance', 'love', 'dating', 'chick-lit', 'courtship')) {
      if (hasTag('enemies', 'rival', 'hate', 'bad-boy', 'clash')) {
        const v = [
          "Fierce rivalry and sharp banter mask an undeniable attraction, but letting their guards down risks shattering both of their hearts.",
          "Two sworn adversaries are locked in an intense battle of wills, where one unguarded confession threatens to turn hostility into intoxicating obsession.",
          "Sparkling with tension and venomous wit, mutual antipathy gradually unravels into a passion too dangerous to resist."
        ];
        return v[seed % v.length];
      }
      if (hasTag('historical', 'regency', 'victorian', 'period', 'ballroom')) {
        const v = [
          "Beneath high-society decorum and scandalous whispers, an unexpected courtship sparks a whirlwind of forbidden longing and emotional vulnerability.",
          "Amidst glittering ballrooms and watchful chaperones, two lovers risk social ruin to pursue an affection that defies every convention.",
          "Stolen glances and guarded secrets ignite a quiet rebellion against the rigid expectations of aristocratic society."
        ];
        return v[seed % v.length];
      }
      if (hasTag('second-chance', 'marriage', 'heartbreak', 'broken', 'divorce')) {
        const v = [
          "Unresolved longing and painful secrets collide as two passionate souls confront their past—and gamble on whether love can survive a second chance.",
          "Old wounds and lingering memories resurface, testing whether time has truly healed the heartbreak that drove them apart.",
          "Reunited by unexpected circumstance, two estranged lovers must decide if the embers of their bond are worth the agony of vulnerability."
        ];
        return v[seed % v.length];
      }
      if (hasTag('friend', 'friends-to-lovers', 'roommate', 'neighbor')) {
        const v = [
          "What begins as a comfortable friendship crosses into uncharted territory when buried desires ignite, threatening to destroy everything if the chemistry boils over.",
          "Lines blur and hearts are jeopardized as close companions realize that the greatest risk in life is confessing what was hidden in plain sight.",
          "An undeniable shift in gravity transforms comfort into electric tension, forcing a choice between the safety of friendship and the leap of love."
        ];
        return v[seed % v.length];
      }
      const romanceVariants = [
        "Electric chemistry and deep vulnerability collide as two guarded souls find themselves swept into a passionate bond that defies every warning.",
        "An intense, intoxicating courtship where unvoiced desire clashes with painful secrets, leading toward an agonizing choice between pride and devotion.",
        "Sparks fly through witty tension and stolen moments, but the fear of devastating heartbreak threatens to extinguish their passionate connection."
      ];
      return romanceVariants[seed % romanceVariants.length];
    }

    // 2. MYSTERY (Secrets, suspects and unexpected twists)
    if (genre.includes('mystery') || hasTag('mystery', 'detective', 'investigation', 'whodunit', 'sherlock', 'sleuth')) {
      if (hasTag('serial-killer', 'homicide', 'murder', 'corpse', 'dead')) {
        const v = [
          "A gruesome crime and a calculated trail of cryptic clues drag an astute investigator into a lethal maze where every suspect harbors a dark secret.",
          "A string of shocking murders exposes buried rivalries in a tight-knit circle, leaving no one beyond suspicion and no truth untouched.",
          "Hunting a methodical predator through deceptive shadows pushes the detective to the ragged edge of sanity and moral compromise.",
          "Forensic riddles and chilling evidence mount as a relentless investigator races to uncover the twisted motive behind a string of killings."
        ];
        return v[seed % v.length];
      }
      if (hasTag('gothic', 'manor', 'isolated', 'island', 'locked-room', 'mansion')) {
        const v = [
          "Behind locked doors and fog-bound corridors, buried family scandals resurface as a cunning killer stalks an increasingly paranoid circle of suspects.",
          "Cut off from the outside world, a gathering of strangers turns deadly as secrets leak and suspicions boil into feverish paranoia.",
          "An imposing estate cloaked in whispered tragedies yields fresh horrors when an enigmatic death reveals that the past is far from dead."
        ];
        return v[seed % v.length];
      }
      if (hasTag('police', 'fbi', 'procedural', 'inspector', 'cop')) {
        const v = [
          "A relentless cat-and-mouse inquiry unfolds across the city's shadows, where unraveling the perpetrator's mind forces the detective to the brink of obsession.",
          "Confronting institutional corruption and elusive suspects, a determined officer stakes his career and life on cracking an impossible case.",
          "Sifting through conflicting testimonies and buried evidence, seasoned investigators unearth a conspiracy that reaches the highest corridors of power."
        ];
        return v[seed % v.length];
      }
      const mysteryVariants = [
        "A labyrinth of deceit where airtight alibis begin to crack, revealing a hidden motive that will keep you second-guessing until the final reveal.",
        "When a shocking secret breaches the surface, everyone in the victim's circle becomes a suspect in a dangerous game where truth carries a lethal cost.",
        "Cleverly planted red herrings and buried deceits conceal a startling revelation that flips the entire investigation on its head."
      ];
      return mysteryVariants[seed % mysteryVariants.length];
    }

    // 3. THRILLER (Suspense, danger and tension)
    if (genre.includes('thriller') || hasTag('thriller', 'suspense', 'action', 'espionage', 'conspiracy')) {
      if (hasTag('psychological', 'mind', 'memory', 'lies', 'paranoia')) {
        const v = [
          "A chilling psychological maze where reality warps, paranoia reigns, and the most dangerous adversary may be the voice inside your own head.",
          "Unreliable memories and fractured truths collide in an unsettling web of deception where trust is a fatal illusion.",
          "Every conviction unravels as twisted mind games push an innocent protagonist toward the precipice of breakdown and deadly peril."
        ];
        return v[seed % v.length];
      }
      if (hasTag('conspiracy', 'spy', 'cia', 'espionage', 'assassin', 'government')) {
        const v = [
          "High-velocity danger and lethal state secrets trigger an explosive chase where trust is suicide and one misstep spells global catastrophe.",
          "Targeted by shadowy operatives with unlimited reach, a lone operative must navigate a minefield of betrayal to expose a treasonous conspiracy.",
          "Lethal deception across international borders tests nerve and survival in a high-stakes duel against invisible masters of power."
        ];
        return v[seed % v.length];
      }
      if (hasTag('kidnap', 'hostage', 'survival', 'countdown', 'clock')) {
        const v = [
          "A white-knuckle race against a merciless ticking clock, where surviving relentless peril demands making unthinkable sacrifices under intense pressure.",
          "Desperate stakes escalate by the second as a trapped survivor uses raw cunning to turn the tables on ruthless captors.",
          "Pulse-pounding suspense peaks in a terrifying countdown where courage is the only weapon against overwhelming savagery."
        ];
        return v[seed % v.length];
      }
      const thrillerVariants = [
        "Heart-pounding tension mounts with every turn of the screw as desperate choices lead directly into the crosshairs of an unrelenting threat.",
        "A breathless gauntlet of high-stakes danger and sudden betrayals, keeping you pinned to the edge of your seat until the explosive resolution.",
        "When the predator becomes the prey, survival hinges on outsmarting a ruthless enemy in a high-octane battle of nerve and stamina."
      ];
      return thrillerVariants[seed % thrillerVariants.length];
    }

    // 4. FANTASY (Magic, adventure and extraordinary worlds)
    if (genre.includes('fantasy') || hasTag('fantasy', 'magic', 'dragons', 'fae', 'sorcery', 'wizard', 'mythology')) {
      if (hasTag('court', 'throne', 'royalty', 'intrigue', 'empire', 'queen', 'king')) {
        const v = [
          "Lethal court conspiracies and ancient magical pacts clash as ruthless rulers and rebels duel for dominion over an enchanted kingdom.",
          "Behind gilded crowns and venomous whispers, ambitious dynasties maneuver for absolute power in a realm poised on the knife-edge of civil war.",
          "Treachery infects the royal dais as rival houses unleash forbidden sorcery and political bloodletting to claim the sovereign throne."
        ];
        return v[seed % v.length];
      }
      if (hasTag('quest', 'adventure', 'journey', 'sword', 'fellowship', 'dragon')) {
        const v = [
          "A perilous quest across untamed, mythical frontiers where brave companions confront towering beasts, ancient curses, and mythic destinies.",
          "Ancient ruins and dragon-guarded mountain peaks beckon intrepid wanderers into an epic clash that will decide the fate of nations.",
          "Bonds forged in fire and sorcery are tested against insurmountable odds as an improbable alliance marches into the jaws of legendary peril.",
          "Forgotten relics and perilous wilderness trails test the endurance of heroes bound by honor, prophecy, and magical resolve."
        ];
        return v[seed % v.length];
      }
      if (hasTag('dark-fantasy', 'demon', 'shadow', 'necromancy', 'curse')) {
        const v = [
          "Grim powers awaken in the deep shadows, forcing reluctant champions to wield forbidden sorcery against a rising tide of nightmare.",
          "Haunted by demonic corruption and ancient curses, weary survivors battle through a desolate world where morality is a luxury few can afford.",
          "Occult rituals and creeping malevolence threaten to swallow the light, demanding blood sacrifices and unbreakable wills to hold the dark at bay."
        ];
        return v[seed % v.length];
      }
      const fantasyVariants = [
        "An enchanting journey through wondrous realms brimming with arcane mysteries, breathtaking world-building, and high-stakes heroism.",
        "Ancient prophecies and breathtaking magical forces collide as extraordinary heroes dare to challenge the very fabric of their destiny.",
        "Immerse yourself in a spellbinding universe where forgotten lore, mythical beasts, and perilous enchantments shape the fate of civilizations."
      ];
      return fantasyVariants[seed % fantasyVariants.length];
    }

    // 5. SCIENCE FICTION (Futuristic worlds and technology)
    if (genre.includes('science fiction') || genre.includes('sci-fi') || hasTag('science-fiction', 'sci-fi', 'space', 'alien', 'cyberpunk', 'dystopia')) {
      if (hasTag('dystopia', 'rebellion', 'regime', 'totalitarian', 'apocalypse')) {
        const v = [
          "In a brutally controlled society where defiance is punishable by oblivion, a spark of rebellion threatens to bring down a tyrannical regime.",
          "Surviving amidst the scorched ruins of a fallen world, brave outcasts dare to resist an omnipresent surveillance state designed to crush the soul.",
          "A high-stakes fight for freedom ignites in the shadows of a dystopian citadel, where hope is the deadliest contagion of all."
        ];
        return v[seed % v.length];
      }
      if (hasTag('space', 'galaxy', 'planet', 'cosmic', 'star', 'fleet', 'universe')) {
        const v = [
          "Venturing across fathomless cosmic frontiers, courageous explorers confront alien phenomena, starship battles, and the profound mysteries of the void.",
          "From the birth of stars to the fabric of spacetime, revolutionary cosmic discoveries unravel the deepest secrets of reality and our place in the universe.",
          "A breathtaking expedition through parallel dimensions, black holes, and the outer edges of the cosmos that challenges everything we understand about existence.",
          "Daring cosmological frontiers and hidden dimensions collide as visionary thinkers seek the ultimate theory governing the birth and fate of the universe.",
          "A luminous journey across interstellar space and cosmic history, exploring the fragile wonders of our world against the grand tapestry of eternity."
        ];
        return v[seed % v.length];
      }
      if (hasTag('ai', 'cyberpunk', 'virtual', 'clone', 'technology', 'time-travel')) {
        const v = [
          "Cutting-edge artificial intellect and shifting timelines collide, pushing humanity to confront what truly separates mind from machine.",
          "Neon-drenched alleyways and corporate espionage provide the backdrop for a cybernetic awakening that challenges the meaning of mortality.",
          "Quantum paradoxes and digital consciousness weave a breathtaking tapestry of future intrigue where identity is merely code."
        ];
        return v[seed % v.length];
      }
      const sciFiVariants = [
        "A visionary leap into futuristic landscapes and revolutionary technology that forces humanity to question its very essence and ultimate fate.",
        "Mind-bending concepts and daring speculative frontiers challenge the limits of scientific possibility and the survival of the human spirit.",
        "Uncharted worlds and complex future realities collide in an exhilarating journey through the outer reaches of technological innovation."
      ];
      return sciFiVariants[seed % sciFiVariants.length];
    }

    // 6. HORROR (Fear, darkness and unsettling mysteries)
    if (genre.includes('horror') || hasTag('horror', 'ghost', 'haunted', 'gothic', 'terror', 'creepy')) {
      if (hasTag('haunted', 'ghost', 'house', 'spirits', 'apparition')) {
        const v = [
          "A claustrophobic descent into supernatural terror as restless apparitions and malicious history refuse to let the living escape.",
          "Cold spots and spectral whispers echo through rotting halls where an ancient tragedy feeds on fear and isolation.",
          "Entombed within a malevolent dwelling, a desperate family realizes that the walls themselves are hungry for human souls."
        ];
        return v[seed % v.length];
      }
      if (hasTag('vampire', 'monster', 'zombie', 'beast', 'predator')) {
        const v = [
          "Macabre predators emerge from the midnight darkness, turning an innocent setting into a desperate, bloodcurdling battle for survival.",
          "Ancient hunger stalks the fringes of civilized life, where monstrous appetites demand sacrifice and the night holds no quarter.",
          "A terrifying curse reanimates flesh and unleashes primordial terrors that make prey of anyone caught beyond the threshold."
        ];
        return v[seed % v.length];
      }
      if (hasTag('psychological', 'insanity', 'dark', 'madness')) {
        const v = [
          "A descent into psychological darkness where sanity frays and macabre horrors blur the line between nightmare and reality.",
          "Hallucinations and waking dread tighten their grip, driving a tormented mind toward an irreversible and horrific revelation.",
          "Unsettling hallucinations and whispers from the abyss dismantle every semblance of reason in a slow, suffocating spiral of terror."
        ];
        return v[seed % v.length];
      }
      const horrorVariants = [
        "A chilling atmosphere of psychological dread and unsettling revelations, where the darkness creeps in closer with every passing page.",
        "Spine-tingling terror and sinister forces lurk just beneath the surface, building inexorably toward a confrontation that will linger in your mind.",
        "An unnerving voyage through nightmare and fear, exploring the grotesque depths of ancient curses and the fragile limits of human sanity."
      ];
      return horrorVariants[seed % horrorVariants.length];
    }

    // 7. HISTORICAL FICTION (Societal scandal, war, sweeping drama)
    if (genre.includes('historical') || hasTag('historical', 'war', 'wwii', 'century', 'victorian', 'tudor')) {
      const v = [
        "Sweeping historical upheaval and intimate human drama intertwine as unforgettable characters navigate societal scandal, war, and fateful turning points.",
        "Against the grand canvas of a changing world, honor and private passion collide in a turbulent chronicle of sacrifice and survival.",
        "Whispers in aristocratic parlors and turmoil on the frontlines weave a captivating tale of resilience amidst the crucible of history."
      ];
      return v[seed % v.length];
    }

    // 8. CLASSICS / CONTEMPORARY FICTION / OTHER
    const literaryVariants = [
      "A poignantly observed portrait of human aspiration and moral conflict, exploring the quiet turbulence and hidden yearnings of the human heart.",
      "Intricate relationships and sharp social commentary collide in this luminous narrative that cuts directly to the core of truth and identity.",
      "A masterfully woven chronicle of unexpected connections, personal sacrifice, and the enduring consequences of life-altering decisions."
    ];
    return literaryVariants[seed % literaryVariants.length];
  }

  function renderAiResults(rankedItems) {
    if (!aiResultsGrid) return;

    if (!rankedItems || rankedItems.length === 0) {
      aiResultsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 48px 24px; font-style: italic; color: var(--color-vintage-brown); background: var(--color-parchment-card); border: 1px dashed var(--color-border-ornament); border-radius: var(--radius-sm);">
          <div class="ornamental-symbol" style="font-size: 1.8rem; color: var(--color-muted-gold); margin-bottom: 10px;">⚜</div>
          <h4 style="font-family: var(--font-heading); font-size: 1.4rem; color: var(--color-burgundy); margin-bottom: 8px; font-style: normal;">
            No Matching Tomes Found
          </h4>
          <p style="max-width: 500px; margin: 0 auto; line-height: 1.6;">
            The archives hold no volumes matching this exact combination of literary preferences. Try selecting a different genre, atmosphere, or author to discover your next read.
          </p>
        </div>
      `;
      resetBlindDate();
      return;
    }

    aiResultsGrid.innerHTML = rankedItems.map((item, itemIdx) => {
      const book = item.book;
      const isSaved = savedLedger.some(i => i.id === book.id);
      const coverSrc = (!book.coverUrl || book.coverUrl.includes('nophoto'))
        ? 'images/covers/antique-book-cover.svg'
        : book.coverUrl;

      const demoPlatform = getDemoRatingSource(book, itemIdx);
      const ratingScore = `${parseFloat(book.rating || 4.0).toFixed(1)}/5`;
      const ratingsCountText = formatRatingsCount(book);

      return `
        <article class="book-card book-card-ai" data-book-id="${book.id}">
          <div class="book-card-header">
            <span class="book-card-genre-pill">${book.genre || 'Classics'}</span>
            <span class="book-card-match-badge"><span class="badge-dot">✦</span> ${item.matchScore}% Resonance (K-NN)</span>
          </div>
          <div class="book-card-inner">
            <div class="book-card-cover-wrap" onclick="window.TheGildedPage.openModal('${book.id}')">
              <div class="book-spine-edge"></div>
              <img 
                src="${coverSrc}" 
                alt="Book cover of ${book.title}" 
                class="book-card-cover" 
                loading="lazy" 
                onerror="this.onerror=null; this.src='images/covers/antique-book-cover.svg';"
              />
            </div>
            <div class="book-card-info">
              <h3 class="book-card-title" onclick="window.TheGildedPage.openModal('${book.id}')">${book.title}</h3>
              <p class="book-card-author">${book.author} (${book.year || 'Archive'})</p>
              <div class="book-card-rating">
                <span class="rating-star">★</span>
                <span class="rating-val">${ratingScore}</span>
                <span class="rating-sep">·</span>
                <span class="rating-count">${ratingsCountText}</span>
                <span class="rating-sep">·</span>
                <span class="rating-source">${demoPlatform} <span class="rating-demo-tag">(Demo)</span></span>
              </div>
            </div>
          </div>
          <div class="book-card-tea">
            <span class="tea-label">THE TEA ☕</span>
            <p class="tea-text">${generateBookTea(book)}</p>
          </div>
          <div class="book-card-actions">
            <button class="btn btn-burgundy btn-sm" onclick="window.TheGildedPage.openModal('${book.id}')">
              <span class="diamond-bullet">◆</span> UNVEIL THE STORY
            </button>
            <button 
              class="btn-icon-save ${isSaved ? 'saved' : ''}" 
              title="${isSaved ? 'Remove from Ledger' : 'Save to Ledger'}"
              onclick="window.TheGildedPage.toggleSaveBook('${book.id}', this)"
            >
              ${isSaved ? '★' : '☆'}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  // --------------------------------------------------------------------------
  // BLIND DATE WITH A BOOK — SERENDIPITOUS MYSTERY TOME CONTROLLER
  // --------------------------------------------------------------------------
  let blindDatePool = [];
  let blindDateRevealedIds = new Set();
  let currentBlindDateBook = null;
  let isBlindDateUnwrapped = false;

  function resetBlindDate() {
    blindDatePool = [];
    blindDateRevealedIds.clear();
    currentBlindDateBook = null;
    isBlindDateUnwrapped = false;
    const section = document.getElementById('blindDateSection');
    if (section) section.style.display = 'none';
  }

  function initBlindDate(rankedItems) {
    if (!rankedItems || rankedItems.length === 0) {
      resetBlindDate();
      return;
    }

    // Extract exactly from the top 10 calculated K-NN recommendations
    blindDatePool = rankedItems.map(item => item.book).filter(Boolean).slice(0, 10);
    if (blindDatePool.length === 0) {
      resetBlindDate();
      return;
    }

    blindDateRevealedIds.clear();
    currentBlindDateBook = null;
    isBlindDateUnwrapped = false;

    // Prepare first mystery book from K-NN pool
    selectBlindDateBook();
  }

  function selectBlindDateBook() {
    if (!blindDatePool || blindDatePool.length === 0) return;

    // Filter unrevealed books from current pool
    let available = blindDatePool.filter(b => !blindDateRevealedIds.has(b.id));

    // If all books in current pool were shown, start new cycle
    if (available.length === 0) {
      blindDateRevealedIds.clear();
      if (blindDatePool.length > 1 && currentBlindDateBook) {
        available = blindDatePool.filter(b => b.id !== currentBlindDateBook.id);
      }
      if (available.length === 0) available = blindDatePool;
    }

    const randomIndex = Math.floor(Math.random() * available.length);
    currentBlindDateBook = available[randomIndex];
    blindDateRevealedIds.add(currentBlindDateBook.id);
    isBlindDateUnwrapped = false;

    renderBlindDateWrapped();
  }

  function generateMysteryClues(book) {
    if (!book) {
      return [
        "An acclaimed volume preserved within the grand literary archives.",
        "Imbued with a rich and contemplative atmospheric cadence.",
        "Known for exploring enduring human truths across its pages."
      ];
    }

    const titleWords = (book.title || '')
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2);
    const authorWords = (book.author || '')
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2);
    const forbidden = new Set([...titleWords, ...authorWords, 'book', 'novel', 'read', 'story', 'author', 'title', 'goodreads']);

    const noiseWords = new Set([
      'to-read', 'favorites', 'currently-reading', 'books-i-own', 'owned',
      'favourites', 'owned-books', 're-read', 'default', 'wishlist',
      'my-books', 'library', 'i-own', 'kindle', 'ebook', 'audiobook'
    ]);

    const cleanTags = (book.tags || [])
      .map(t => String(t).toLowerCase().replace(/[-_]/g, ' ').trim())
      .filter(t => t.length > 2 && !forbidden.has(t) && !noiseWords.has(t) && !titleWords.some(tw => t.includes(tw)) && !authorWords.some(aw => t.includes(aw)))
      .map(t => t.charAt(0).toUpperCase() + t.slice(1));

    const genre = book.genre || (book.genres && book.genres[0]) || 'Literary Fiction';

    const moods = (book.moods && book.moods.length)
      ? book.moods
      : (book.atmosphere ? [].concat(book.atmosphere) : []);

    // Clue 1: Era & Genre Heritage
    let clue1;
    if (book.era) {
      clue1 = `An esteemed ${genre} work originating from the ${book.era}.`;
    } else if (book.year && Number(book.year) > 0) {
      const yr = Number(book.year);
      const century = yr < 1800 ? "pre-19th Century" : (yr < 1900 ? "19th-Century" : (yr < 2000 ? "20th-Century" : "21st-Century"));
      clue1 = `A distinguished ${century} volume penned in the ${genre} tradition.`;
    } else {
      clue1 = `Shelved under the timeless banner of ${genre} literature.`;
    }

    // Clue 2: Atmospheric Aura & Mood
    let clue2;
    if (moods && moods.length >= 2) {
      clue2 = `Enveloped in a ${moods[0].toLowerCase()} and ${moods[1].toLowerCase()} atmosphere.`;
    } else if (moods && moods.length === 1) {
      clue2 = `Possesses an undeniably ${moods[0].toLowerCase()} emotional cadence.`;
    } else if (cleanTags.length >= 2) {
      clue2 = `Suffused with an evocative sense of ${cleanTags[0].toLowerCase()} and ${cleanTags[1].toLowerCase()}.`;
    } else {
      clue2 = `Crafted with rich prose and a lingering, contemplative tone.`;
    }

    // Clue 3: Thematic Motifs or Reader Reception
    let clue3;
    const remainingTags = cleanTags.filter(t => !clue2.toLowerCase().includes(t.toLowerCase()) && !clue1.toLowerCase().includes(t.toLowerCase()));
    if (remainingTags.length >= 2) {
      clue3 = `Explores recurring motifs of ${remainingTags.slice(0, 3).map(t => t.toLowerCase()).join(', ')}.`;
    } else if (cleanTags.length >= 1) {
      clue3 = `Celebrated in literary circles for its compelling focus on ${cleanTags[0].toLowerCase()}.`;
    } else if (book.rating && book.ratingsCount) {
      const avg = parseFloat(book.rating).toFixed(1);
      clue3 = `Revered with a verified ${avg}/5 archival rating across over ${formatRatingsCount(book)}.`;
    } else {
      clue3 = `A cherished narrative that has stolen hearts across generations.`;
    }

    return [clue1, clue2, clue3];
  }

  function renderBlindDateWrapped() {
    const cardContainer = document.getElementById('blindDateCard');
    if (!cardContainer || !currentBlindDateBook) return;

    const clues = generateMysteryClues(currentBlindDateBook);

    cardContainer.innerHTML = `
      <div class="blind-date-card-inner">
        <!-- Left Column: Antique Wrapped Book Parcel -->
        <div class="blind-date-parcel-col">
          <div class="blind-date-parcel" id="blindDateParcel" aria-label="Mystery wrapped book">
            <div class="parchment-layer"></div>
            <div class="twine-v"></div>
            <div class="twine-h"></div>
            <div class="blind-date-wax-seal" title="Antique wax seal of The Gilded Page">
              <span class="wax-seal-symbol">⚜</span>
            </div>
            <div class="blind-date-parcel-tag">
              <span>FOLIO INCOGNITO</span>
            </div>
          </div>
        </div>

        <!-- Right Column: Clues Dossier -->
        <div class="blind-date-dossier-col">
          <span class="blind-date-dossier-tag">CONFIDENTIAL ARCHIVAL DOSSIER</span>
          <h4 class="blind-date-dossier-title">Three Whispers from the Unopened Pages:</h4>

          <ul class="blind-date-clues">
            <li class="blind-date-clue">
              <span class="clue-bullet">❖</span>
              <span class="clue-body"><strong>Heritage:</strong> ${clues[0]}</span>
            </li>
            <li class="blind-date-clue">
              <span class="clue-bullet">❖</span>
              <span class="clue-body"><strong>Atmosphere:</strong> ${clues[1]}</span>
            </li>
            <li class="blind-date-clue">
              <span class="clue-bullet">❖</span>
              <span class="clue-body"><strong>Motifs:</strong> ${clues[2]}</span>
            </li>
          </ul>

          <div class="blind-date-actions">
            <button class="btn btn-burgundy" id="btnBlindDateUnwrap">
              <span class="diamond-bullet">❖</span> UNWRAP YOUR FATE <span class="diamond-bullet">❖</span>
            </button>
          </div>
        </div>
      </div>
    `;

    const unwrapBtn = document.getElementById('btnBlindDateUnwrap');
    if (unwrapBtn) {
      unwrapBtn.addEventListener('click', unwrapBlindDate);
    }
  }

  function unwrapBlindDate() {
    if (!currentBlindDateBook || isBlindDateUnwrapped) return;

    const parcel = document.getElementById('blindDateParcel');
    const unwrapBtn = document.getElementById('btnBlindDateUnwrap');
    if (unwrapBtn) {
      unwrapBtn.disabled = true;
      unwrapBtn.innerHTML = `<span class="diamond-bullet">❖</span> UNRAVELING THE PARCHMENT...`;
    }

    if (parcel) {
      parcel.classList.add('is-unwrapping');
    }

    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;

    setTimeout(() => {
      isBlindDateUnwrapped = true;
      renderBlindDateRevealed();
    }, delay);
  }

  function renderBlindDateRevealed() {
    const cardContainer = document.getElementById('blindDateCard');
    if (!cardContainer || !currentBlindDateBook) return;

    const book = currentBlindDateBook;
    const isSaved = savedLedger.some(i => i.id === book.id);
    const coverSrc = (!book.coverUrl || book.coverUrl.includes('nophoto'))
      ? 'images/covers/antique-book-cover.svg'
      : book.coverUrl;

    const demoPlatform = getDemoRatingSource(book, 0);
    const ratingScore = `${parseFloat(book.rating || 4.2).toFixed(1)}/5`;
    const ratingsCountText = formatRatingsCount(book);

    let synopsis = book.shortDesc || book.synopsis || book.fullSynopsis || '';
    if (!synopsis) {
      synopsis = `A celebrated ${book.genre || 'literary'} volume preserved in the archives with distinction, resonating deeply with lovers of immersive prose.`;
    }

    const hasMultipleOptions = blindDatePool.length > 1;

    cardContainer.innerHTML = `
      <div class="blind-date-card-inner revealed">
        <!-- Left Column: Revealed Book Cover -->
        <div class="blind-date-parcel-col">
          <div class="blind-date-revealed-cover-wrap" onclick="window.TheGildedPage.openModal('${book.id}')" title="Inspect folio details" style="cursor: pointer;">
            <div class="book-spine-edge"></div>
            <img src="${coverSrc}" alt="Cover of ${book.title}" class="blind-date-revealed-img" onerror="this.onerror=null; this.src='images/covers/antique-book-cover.svg';" />
          </div>
        </div>

        <!-- Right Column: Revealed Book Dossier -->
        <div class="blind-date-dossier-col">
          <span class="blind-date-dossier-tag">FATE REVEALED · ARCHIVAL SELECTION</span>
          <h4 class="blind-date-revealed-title" onclick="window.TheGildedPage.openModal('${book.id}')" style="cursor: pointer;">${book.title}</h4>
          <p class="blind-date-revealed-author">${book.author} (${book.year || 'Archive'})</p>
          
          <div class="book-card-rating blind-date-rating">
            <span class="rating-star">★</span>
            <span class="rating-val">${ratingScore}</span>
            <span class="rating-sep">·</span>
            <span class="rating-count">${ratingsCountText}</span>
            <span class="rating-sep">·</span>
            <span class="rating-source">${demoPlatform} <span class="rating-demo-tag">(Demo)</span></span>
          </div>

          <p class="blind-date-revealed-synopsis">
            ${synopsis}
          </p>

          <div class="blind-date-actions">
            <button class="btn btn-burgundy btn-sm" onclick="window.TheGildedPage.openModal('${book.id}')">
              <span class="diamond-bullet">❖</span> UNVEIL THE STORY
            </button>
            <button 
              class="btn btn-parchment btn-sm blind-date-save-btn ${isSaved ? 'saved' : ''}" 
              onclick="window.TheGildedPage.toggleBlindDateSave('${book.id}', this)"
            >
              <span class="save-icon">${isSaved ? '★' : '☆'}</span> ${isSaved ? 'SAVED TO LEDGER' : 'SAVE TO LEDGER'}
            </button>
            ${hasMultipleOptions ? `
            <button class="btn btn-outline btn-sm blind-date-next-btn" id="btnBlindDateNext">
              <span>❦</span> ANOTHER MYSTERY, PLEASE
            </button>` : ''}
          </div>
        </div>
      </div>
    `;

    const nextBtn = document.getElementById('btnBlindDateNext');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        selectBlindDateBook();
      });
    }
  }

  function toggleBlindDateSave(bookId, buttonEl) {
    toggleSaveBook(bookId, buttonEl);
    if (buttonEl) {
      const isSaved = savedLedger.some(item => item.id === bookId);
      buttonEl.innerHTML = `<span class="save-icon">${isSaved ? '★' : '☆'}</span> ${isSaved ? 'SAVED TO LEDGER' : 'SAVE TO LEDGER'}`;
      if (isSaved) {
        buttonEl.classList.add('saved');
      } else {
        buttonEl.classList.remove('saved');
      }
    }
  }

  // --------------------------------------------------------------------------
  // BEYOND THE WRITTEN PAGE CONTROLLER (Three Doors & Centered Popups)
  // --------------------------------------------------------------------------
  const doorBlindDate = document.getElementById('doorBlindDate');
  const doorLiteraryMirror = document.getElementById('doorLiteraryMirror');
  const doorBookishApothecary = document.getElementById('doorBookishApothecary');

  const blindDateModal = document.getElementById('blindDateModal');
  const literaryMirrorModal = document.getElementById('literaryMirrorModal');
  const bookishApothecaryModal = document.getElementById('bookishApothecaryModal');

  const blindDateModalCloseBtn = document.getElementById('blindDateModalCloseBtn');
  const literaryMirrorModalCloseBtn = document.getElementById('literaryMirrorModalCloseBtn');
  const bookishApothecaryModalCloseBtn = document.getElementById('bookishApothecaryModalCloseBtn');

  function openBeyondModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeBeyondModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('active');
    const anyActive = document.querySelector('.modal-backdrop.active');
    if (!anyActive) {
      document.body.style.overflow = '';
    }
  }

  // Setup close buttons and backdrop clicks for the three beyond modals
  [
    { modal: blindDateModal, closeBtn: blindDateModalCloseBtn },
    { modal: literaryMirrorModal, closeBtn: literaryMirrorModalCloseBtn },
    { modal: bookishApothecaryModal, closeBtn: bookishApothecaryModalCloseBtn }
  ].forEach(({ modal, closeBtn }) => {
    if (!modal) return;
    if (closeBtn) {
      closeBtn.addEventListener('click', () => closeBeyondModal(modal));
    }
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeBeyondModal(modal);
    });
  });

  // Global Escape key listener for beyond modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      [blindDateModal, literaryMirrorModal, bookishApothecaryModal].forEach(m => {
        if (m && m.classList.contains('active')) closeBeyondModal(m);
      });
    }
  });

  // Door 1: Blind Date click handler
  if (doorBlindDate) {
    doorBlindDate.addEventListener('click', () => {
      if (!blindDatePool || blindDatePool.length === 0) {
        const sourceList = (typeof CURATED_SHELF_COLLECTION !== 'undefined' && CURATED_SHELF_COLLECTION.length > 0)
          ? CURATED_SHELF_COLLECTION
          : (typeof ALL_LIBRARY_BOOKS !== 'undefined' ? ALL_LIBRARY_BOOKS : []);
        blindDatePool = [...sourceList].sort(() => 0.5 - Math.random()).slice(0, 10);
      }
      if (!currentBlindDateBook) {
        selectBlindDateBook();
      } else if (!isBlindDateUnwrapped) {
        renderBlindDateWrapped();
      } else {
        renderBlindDateRevealed();
      }
      openBeyondModal(blindDateModal);
    });

    doorBlindDate.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        doorBlindDate.click();
      }
    });
  }

  // --------------------------------------------------------------------------
  // THE LITERARY MIRROR CONTROLLER (5-Question Personality Quiz)
  // --------------------------------------------------------------------------
  const MIRROR_ARCHETYPES = {
    dreamer: {
      id: 'dreamer',
      title: 'The Midnight Dreamer',
      emblem: '🌙 ✨',
      genres: ['Fantasy', 'Magical Realism', 'Science Fiction'],
      desc: 'You walk with one foot in this world and one in the realms of starlight and myth. To you, books are not mere paper and ink, but enchanted portals into skies unmapped and wonders untold. You understand that magic is not a trick of the senses, but a deeper truth waiting for those with eyes to see.',
      motto: '“We are such stuff as dreams are made on, and our little life is rounded with a sleep.”',
      author: 'William Shakespeare'
    },
    romantic: {
      id: 'romantic',
      title: 'The Velvet Romantic',
      emblem: '❦ 🌹',
      genres: ['Romance', 'Classics', 'Historical Fiction'],
      desc: 'You possess a heart attuned to the tender melancholy and soaring passions of the human spirit. You read for the unspoken glance across a candlelit ballroom, the ache of handwritten letters across distant shores, and the timeless beauty of love that defies the erosion of the years.',
      motto: '“Whatever our souls are made of, his and mine are the same.”',
      author: 'Emily Brontë'
    },
    secrets: {
      id: 'secrets',
      title: 'The Keeper of Secrets',
      emblem: '🗝️ 🕯️',
      genres: ['Mystery', 'Gothic & Horror', 'Dark Academia'],
      desc: 'You are drawn to rain-slicked cobblestones, whispered conspiracies, and ancient tomes bound in cracked leather. You perceive what others overlook, lingering in the shadows of psychological depth, candlelit study halls, and enigmas that refuse to stay buried.',
      motto: '“There are mysteries which men can only guess at, which age by age may solve only in part.”',
      author: 'Bram Stoker'
    },
    wanderer: {
      id: 'wanderer',
      title: 'The Wandering Soul',
      emblem: '🧭 ⚓',
      genres: ['Adventure Fiction', 'Fantasy', 'Historical Fiction'],
      desc: 'Your spirit cannot be tethered to a single hearth or ordinary horizon. You seek the high seas, treacherous mountain passes, and the quiet camaraderie forged beside a campfire in wild lands. For you, reading is the grandest voyage of all—an untamed quest for truth and courage.',
      motto: '“Not all those who wander are lost.”',
      author: 'J.R.R. Tolkien'
    }
  };

  const MIRROR_QUESTIONS = [
    {
      num: 'I',
      numText: 'Question I of V',
      title: 'The Midnight Hour',
      prompt: 'When twilight deepens and the world goes quiet, where does your mind seek refuge?',
      choices: [
        { letter: 'A', archetype: 'dreamer', text: 'Under an unfamiliar sky where twin moons glow and starlight whispers ancient secrets.' },
        { letter: 'B', archetype: 'romantic', text: 'In a candlelit drawing room where a long-awaited letter arrives across the years.' },
        { letter: 'C', archetype: 'secrets', text: 'Behind the locked mahogany door of an ancestral library holding forbidden chronicles.' },
        { letter: 'D', archetype: 'wanderer', text: 'On the deck of a storm-tossed vessel charting uncharted waters toward misty shores.' }
      ]
    },
    {
      num: 'II',
      numText: 'Question II of V',
      title: 'The Relic Found',
      prompt: 'In the hidden recess of an antique bureau, you discover an artifact. Which draws your fingers first?',
      choices: [
        { letter: 'A', archetype: 'dreamer', text: 'An ornate pocket watch whose hands tick backward, opening gateways to forgotten realms.' },
        { letter: 'B', archetype: 'romantic', text: 'A dried crimson rose pressed inside a handwritten sonnet of bittersweet devotion.' },
        { letter: 'C', archetype: 'secrets', text: 'A heavy brass key tied to an encrypted journal, sealed with dark wax and an unknown cipher.' },
        { letter: 'D', archetype: 'wanderer', text: 'A weathered leather-bound map showing forgotten ruins, winding trails, and compass marks.' }
      ]
    },
    {
      num: 'III',
      numText: 'Question III of V',
      title: 'The Cadence of Prose',
      prompt: 'Which style of language quickens your pulse and lingers longest in your thoughts?',
      choices: [
        { letter: 'A', archetype: 'dreamer', text: 'Lyrical, mythic prose alive with wonder, where magic breathes through every sentence.' },
        { letter: 'B', archetype: 'romantic', text: 'Heartfelt, elegant dialogue where every glance and unspoken confession carries devastating weight.' },
        { letter: 'C', archetype: 'secrets', text: 'Atmospheric, shadowy prose steeped in psychological tension, secrets, and ominous twists.' },
        { letter: 'D', archetype: 'wanderer', text: 'Vivid, propulsive narratives of grit, courage, wild perils, and heroic discoveries.' }
      ]
    },
    {
      num: 'IV',
      numText: 'Question IV of V',
      title: 'The Sanctuary',
      prompt: 'If you could reside within any literary setting for eternity, which would you claim?',
      choices: [
        { letter: 'A', archetype: 'dreamer', text: 'A celestial observatory nestled above towering clouds where ancient constellations are charted.' },
        { letter: 'B', archetype: 'romantic', text: 'A sun-drenched European estate with ivy-draped arches, classical gardens, and endless tea.' },
        { letter: 'C', archetype: 'secrets', text: 'A fog-laden Victorian manor on the windswept moors, keeping century-old mysteries.' },
        { letter: 'D', archetype: 'wanderer', text: 'An untamed frontier cabin nestled between snowbound peaks and rushing mountain rivers.' }
      ]
    },
    {
      num: 'V',
      numText: 'Question V of V',
      title: 'The Soul\'s True Calling',
      prompt: 'Above all else, what do you seek between the pages of a great book?',
      choices: [
        { letter: 'A', archetype: 'dreamer', text: 'A breathtaking escape from ordinary reality into boundless imagination and wonder.' },
        { letter: 'B', archetype: 'romantic', text: 'The tender ache of love, profound empathy, and the timeless truths of the human heart.' },
        { letter: 'C', archetype: 'secrets', text: 'The thrill of unraveling the unknown, piecing together dark truths, and intellectual intrigue.' },
        { letter: 'D', archetype: 'wanderer', text: 'The exhilaration of adventure, daring quests, and discovering who you are through trial.' }
      ]
    }
  ];

  let mirrorCurrentStep = -1; // -1 = intro, 0..4 = question index, 5 = result
  let mirrorAnswers = [];

  function renderMirrorView() {
    const container = document.getElementById('mirrorModalContent');
    if (!container) return;

    if (mirrorCurrentStep === -1) {
      // Intro View
      container.innerHTML = `
        <div class="mirror-intro-box">
          <p class="mirror-intro-quote">
            “The stories you love are reflections of the soul you carry.”
          </p>
          <p class="mirror-intro-text">
            Step before the gilded glass of the archives. Answer five atmospheric inquiries of taste, instinct, and memory, and discover which timeless reader archetype dwells within your literary soul.
          </p>
          <button class="btn btn-burgundy" id="btnMirrorStart">
            <span class="diamond-bullet">❖</span> GAZE INTO THE MIRROR <span class="diamond-bullet">❖</span>
          </button>
        </div>
      `;

      const startBtn = document.getElementById('btnMirrorStart');
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          mirrorCurrentStep = 0;
          mirrorAnswers = [];
          renderMirrorView();
        });
      }
    } else if (mirrorCurrentStep >= 0 && mirrorCurrentStep < MIRROR_QUESTIONS.length) {
      // Question View
      const q = MIRROR_QUESTIONS[mirrorCurrentStep];
      const dotsHtml = MIRROR_QUESTIONS.map((_, idx) => {
        const cls = idx === mirrorCurrentStep ? 'active' : (idx < mirrorCurrentStep ? 'completed' : '');
        return `<span class="mirror-progress-dot ${cls}"></span>`;
      }).join('');

      container.innerHTML = `
        <div class="mirror-quiz-box">
          <div class="mirror-progress-bar-wrap">
            <span class="mirror-progress-step">${q.numText}</span>
            <div class="mirror-progress-dots">${dotsHtml}</div>
          </div>
          <h4 class="mirror-question-title">${q.num}. ${q.title}</h4>
          <p class="mirror-question-prompt">“${q.prompt}”</p>
          <div class="mirror-choices-list">
            ${q.choices.map((c) => `
              <button class="mirror-choice-btn" data-archetype="${c.archetype}">
                <span class="mirror-choice-letter">${c.letter}</span>
                <span class="mirror-choice-text">${c.text}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;

      container.querySelectorAll('.mirror-choice-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const chosen = btn.getAttribute('data-archetype');
          mirrorAnswers.push(chosen);
          mirrorCurrentStep++;
          renderMirrorView();
        });
      });
    } else {
      // Result View: Calculate Personality Archetype
      const counts = { dreamer: 0, romantic: 0, secrets: 0, wanderer: 0 };
      mirrorAnswers.forEach(a => {
        if (counts[a] !== undefined) counts[a]++;
      });

      let winningKey = 'dreamer';
      let maxCount = -1;
      ['dreamer', 'romantic', 'secrets', 'wanderer'].forEach(key => {
        if (counts[key] > maxCount) {
          maxCount = counts[key];
          winningKey = key;
        }
      });

      const archetype = MIRROR_ARCHETYPES[winningKey] || MIRROR_ARCHETYPES.dreamer;

      container.innerHTML = `
        <div class="mirror-result-box">
          <div class="mirror-identity-card">
            <span class="mirror-card-dossier-tag">Archival Dossier No. VIII · Reader Soul Identity</span>
            <h3 class="mirror-card-archetype">${archetype.title}</h3>
            <div class="mirror-card-emblem">${archetype.emblem}</div>
            
            <p class="mirror-card-desc">
              ${archetype.desc}
            </p>

            <div class="mirror-card-genres-section">
              <span class="mirror-card-genres-label">Kindred Literary Genres</span>
              <div class="mirror-card-genres-pills">
                ${archetype.genres.map(g => `<span class="mirror-genre-pill">❦ ${g}</span>`).join('')}
              </div>
            </div>

            <div class="mirror-card-motto">
              <p class="mirror-motto-quote">${archetype.motto}</p>
              <cite class="mirror-motto-cite">— ${archetype.author}</cite>
            </div>

            <div class="mirror-actions">
              <button class="btn btn-burgundy" id="btnMirrorRestart">
                <span class="diamond-bullet">❖</span> GAZE AGAIN <span class="diamond-bullet">❖</span>
              </button>
            </div>
          </div>
        </div>
      `;

      const restartBtn = document.getElementById('btnMirrorRestart');
      if (restartBtn) {
        restartBtn.addEventListener('click', () => {
          mirrorCurrentStep = -1;
          mirrorAnswers = [];
          renderMirrorView();
        });
      }
    }
  }

  if (doorLiteraryMirror) {
    doorLiteraryMirror.addEventListener('click', () => {
      renderMirrorView();
      openBeyondModal(literaryMirrorModal);
    });
    doorLiteraryMirror.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        doorLiteraryMirror.click();
      }
    });
  }

  // --------------------------------------------------------------------------
  // THE BOOKISH APOTHECARY CONTROLLER (Mood-Based Book Prescription)
  // --------------------------------------------------------------------------
  const APOTHECARY_MOODS = [
    {
      id: 'comfort',
      title: 'A Little Comfort',
      subtext: 'Warm tea, gentle prose, and weary hearts mended.',
      dosage: 'Take two chapters with a steaming cup of chamomile or Earl Grey tea. Best consumed wrapped in a woolen blanket beside a rain-streaked window. Refill as often as required to soothe a weary spirit.',
      bookIds: ['the-hobbit', 'pride-and-prejudice', 'the-alchemist', 'emma', 'persuasion']
    },
    {
      id: 'escape',
      title: 'Escape Reality',
      subtext: 'Far-off realms, ancient magic, and forgotten skies.',
      dosage: 'Administer three uninterrupted hours in a quiet corner away from all modern contraptions. Suspend disbelief immediately. In case of unexpected dragons or starlight, surrender completely.',
      bookIds: ['the-night-circus', 'the-name-of-the-wind', 'the-way-of-kings', 'the-hobbit', 'dune']
    },
    {
      id: 'romantic',
      title: 'Romantic Delusions',
      subtext: 'Swoon-worthy sighs, stolen glances, and grand passions.',
      dosage: 'Consume one intense chapter before sleep while staring dramatically out an open casement window. Sighing wistfully and clutching this volume to your chest is an expected side effect.',
      bookIds: ['pride-and-prejudice', 'jane-eyre', 'wuthering-heights', 'persuasion', 'the-seven-husbands-of-evelyn-hugo']
    },
    {
      id: 'mystery',
      title: 'A Little Mystery',
      subtext: 'Candlelit clues, rain on the moors, and dark puzzles.',
      dosage: 'Administer strictly after sunset by flickering candlelight. Keep doors bolted and eyes sharp. Do not trust the seemingly innocent narrator under any circumstances.',
      bookIds: ['and-then-there-were-none', 'the-hound-of-the-baskervilles', 'the-shadow-of-the-wind', 'rebecca', 'gone-girl']
    },
    {
      id: 'chaos',
      title: 'Beautiful Chaos',
      subtext: 'Unhinged brilliance, wicked twists, and wild intensity.',
      dosage: 'Swallow whole with black coffee or a glass of port. Fasten your mental seatbelt; morality is optional and decadent ruin is assured.',
      bookIds: ['the-picture-of-dorian-gray', 'frankenstein', 'dracula', 'the-great-gatsby', 'the-count-of-monte-cristo']
    },
    {
      id: 'damage',
      title: 'Emotional Damage',
      subtext: 'Profound heartbreak, bittersweet tears, and lingering ache.',
      dosage: 'Prepare a fresh box of linen handkerchiefs and a dark room. Take with deep, measured breaths. Expect a hollow sensation in your chest that lingers for days.',
      bookIds: ['the-book-thief', 'all-the-light-we-cannot-see', 'crime-and-punishment', '1984', 'the-nightingale']
    }
  ];

  let apothecarySelectedMood = null;
  let apothecaryHistory = {}; // moodId -> Set of bookIds already prescribed

  function getApothecaryBookForMood(moodObj) {
    if (!moodObj) return null;
    if (!apothecaryHistory[moodObj.id]) apothecaryHistory[moodObj.id] = new Set();
    const usedSet = apothecaryHistory[moodObj.id];

    let pool = moodObj.bookIds.map(bid => {
      return (typeof CURATED_SHELF_COLLECTION !== 'undefined' ? CURATED_SHELF_COLLECTION.find(b => b.id === bid) : null)
        || ALL_LIBRARY_BOOKS.find(b => b.id === bid);
    }).filter(Boolean);

    let available = pool.filter(b => !usedSet.has(b.id));
    if (available.length === 0) {
      usedSet.clear();
      available = pool;
    }

    if (available.length === 0) {
      available = ALL_LIBRARY_BOOKS.slice(0, 5);
    }

    const chosen = available[Math.floor(Math.random() * available.length)];
    if (chosen) usedSet.add(chosen.id);
    return chosen;
  }

  function renderApothecarySelectView() {
    const container = document.getElementById('apothecaryModalContent');
    if (!container) return;

    container.innerHTML = `
      <div class="apothecary-select-box">
        <p class="apothecary-select-instruction">
          Select your heart's current condition or affliction below:
        </p>
        <div class="apothecary-moods-grid">
          ${APOTHECARY_MOODS.map(m => `
            <div class="apothecary-mood-card ${apothecarySelectedMood && apothecarySelectedMood.id === m.id ? 'selected' : ''}" data-mood-id="${m.id}">
              <div class="apothecary-mood-radio"></div>
              <div class="apothecary-mood-info">
                <h4 class="apothecary-mood-title">${m.title}</h4>
                <p class="apothecary-mood-subtext">${m.subtext}</p>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="apothecary-action-row">
          <button class="btn btn-burgundy btn-prescribe" id="btnPrescribeRead" ${!apothecarySelectedMood ? 'disabled' : ''}>
            <span class="diamond-bullet">❖</span> PRESCRIBE MY NEXT READ <span class="diamond-bullet">❖</span>
          </button>
        </div>
      </div>
    `;

    container.querySelectorAll('.apothecary-mood-card').forEach(card => {
      card.addEventListener('click', () => {
        const mid = card.getAttribute('data-mood-id');
        apothecarySelectedMood = APOTHECARY_MOODS.find(m => m.id === mid) || null;
        
        container.querySelectorAll('.apothecary-mood-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');

        const prescribeBtn = document.getElementById('btnPrescribeRead');
        if (prescribeBtn) prescribeBtn.disabled = false;
      });
    });

    const prescribeBtn = document.getElementById('btnPrescribeRead');
    if (prescribeBtn) {
      prescribeBtn.addEventListener('click', () => {
        if (!apothecarySelectedMood) return;
        renderApothecaryPrescriptionView(apothecarySelectedMood);
      });
    }
  }

  function renderApothecaryPrescriptionView(moodObj) {
    const container = document.getElementById('apothecaryModalContent');
    if (!container || !moodObj) return;

    const book = getApothecaryBookForMood(moodObj);
    if (!book) return;

    const isSaved = savedLedger.some(i => i.id === book.id);
    const coverSrc = (!book.coverUrl || book.coverUrl.includes('nophoto'))
      ? 'images/covers/antique-book-cover.svg'
      : book.coverUrl;

    const demoPlatform = getDemoRatingSource(book, 2);
    const ratingScore = `${parseFloat(book.rating || 4.3).toFixed(1)}/5`;
    const ratingsCountText = formatRatingsCount(book);
    const rxNumber = `GP-${Math.floor(1000 + Math.random() * 9000)}`;

    let bookDescription = book.curatedQuote ? `“${book.curatedQuote}”` : (book.shortDesc || book.synopsis || '');

    container.innerHTML = `
      <div class="apothecary-result-box">
        <div class="apothecary-prescription-card">
          
          <div class="apothecary-rx-header">
            <span class="apothecary-rx-symbol">℞</span>
            <div class="apothecary-rx-meta">
              <div>The Gilded Page Botanical Dispensary</div>
              <div>Prescription No. ${rxNumber} · Vintage Remedy</div>
            </div>
          </div>

          <span class="apothecary-rx-badge">CONDITION: ${moodObj.title}</span>

          <div class="apothecary-book-grid">
            <div class="apothecary-book-cover-wrap" onclick="window.TheGildedPage.openModal('${book.id}')" title="Inspect folio" style="cursor: pointer;">
              <img src="${coverSrc}" alt="Cover of ${book.title}" class="apothecary-book-img" onerror="this.onerror=null; this.src='images/covers/antique-book-cover.svg';" />
            </div>

            <div class="apothecary-book-details">
              <h4 class="apothecary-book-title" onclick="window.TheGildedPage.openModal('${book.id}')">${book.title}</h4>
              <p class="apothecary-book-author">By ${book.author} (${book.year || 'Archive'})</p>

              <div class="book-card-rating apothecary-book-rating">
                <span class="rating-star">★</span>
                <span class="rating-val">${ratingScore}</span>
                <span class="rating-sep">·</span>
                <span class="rating-count">${ratingsCountText}</span>
                <span class="rating-sep">·</span>
                <span class="rating-source">${demoPlatform} <span class="rating-demo-tag">(Demo)</span></span>
              </div>

              <p class="apothecary-book-desc">${bookDescription}</p>
            </div>
          </div>

          <div class="apothecary-dosage-box">
            <div class="apothecary-dosage-label">
              <span>❦</span> RECOMMENDED DOSAGE &amp; DIRECTIONS FOR USE
            </div>
            <p class="apothecary-dosage-text">
              ${moodObj.dosage}
            </p>
          </div>

          <div class="apothecary-actions-row">
            <button class="btn btn-burgundy btn-sm" onclick="window.TheGildedPage.openModal('${book.id}')">
              <span class="diamond-bullet">❖</span> UNVEIL THE STORY
            </button>
            <button 
              class="btn btn-parchment btn-sm blind-date-save-btn ${isSaved ? 'saved' : ''}" 
              onclick="window.TheGildedPage.toggleBlindDateSave('${book.id}', this)"
            >
              <span class="save-icon">${isSaved ? '★' : '☆'}</span> ${isSaved ? 'SAVED TO LEDGER' : 'SAVE TO LEDGER'}
            </button>
            <button class="btn btn-outline btn-sm" id="btnApothecaryAnother">
              <span>❦</span> PRESCRIBE ANOTHER REMEDY
            </button>
            <button class="btn btn-outline btn-sm" id="btnApothecaryChangeMood" style="margin-left: auto;">
              ← SELECT ANOTHER MOOD
            </button>
          </div>

        </div>
      </div>
    `;

    const anotherBtn = document.getElementById('btnApothecaryAnother');
    if (anotherBtn) {
      anotherBtn.addEventListener('click', () => {
        renderApothecaryPrescriptionView(moodObj);
      });
    }

    const changeMoodBtn = document.getElementById('btnApothecaryChangeMood');
    if (changeMoodBtn) {
      changeMoodBtn.addEventListener('click', () => {
        renderApothecarySelectView();
      });
    }
  }

  if (doorBookishApothecary) {
    doorBookishApothecary.addEventListener('click', () => {
      renderApothecarySelectView();
      openBeyondModal(bookishApothecaryModal);
    });
    doorBookishApothecary.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        doorBookishApothecary.click();
      }
    });
  }

  // --------------------------------------------------------------------------
  // BOOK DETAIL FOLIO MODAL
  // --------------------------------------------------------------------------
  function openBookModal(bookId) {
    const book = (recommender && recommender.getBookById ? recommender.getBookById(bookId) : null)
      || (typeof CURATED_SHELF_COLLECTION !== 'undefined' ? CURATED_SHELF_COLLECTION.find(b => b.id === bookId) : null)
      || ALL_LIBRARY_BOOKS.find(b => b.id === bookId);
    if (!book || !bookModal) return;

    const isSaved = savedLedger.some(item => item.id === book.id);

    const modalCover = document.getElementById('modalCover');
    if (modalCover) {
      modalCover.onerror = function() {
        this.onerror = null;
        this.src = 'images/covers/antique-book-cover.svg';
      };
      const coverSrc = (!book.coverUrl || book.coverUrl.includes('nophoto'))
        ? 'images/covers/antique-book-cover.svg'
        : book.coverUrl;
      modalCover.src = coverSrc;
      modalCover.alt = `Cover of ${book.title}`;
    }

    const modalTitle = document.getElementById('modalTitle');
    if (modalTitle) modalTitle.textContent = book.title;

    const modalAuthor = document.getElementById('modalAuthor');
    if (modalAuthor) modalAuthor.textContent = `${book.author} · ${book.year || 'Archive'}`;

    const modalGenre = document.getElementById('modalGenre');
    if (modalGenre) {
      const sec = (book.secondaryGenres || []).filter(g => g !== book.genre);
      modalGenre.textContent = `${book.genre || 'Classics'} ${sec.length > 0 ? '· ' + sec.join(' · ') : ''}`;
    }

    const modalQuote = document.getElementById('modalQuote');
    if (modalQuote) modalQuote.textContent = book.memorableQuote ? `“${book.memorableQuote}”` : `“A book is a dream that you hold in your hand.”`;

    const modalSynopsis = document.getElementById('modalSynopsis');
    if (modalSynopsis) modalSynopsis.textContent = book.fullSynopsis || book.shortDesc || 'An esteemed masterwork preserved in the literary repository.';
    
    // Metadata stats
    const modalPages = document.getElementById('modalPages');
    if (modalPages) modalPages.textContent = `${book.pages || 320} pages`;

    const modalEra = document.getElementById('modalEra');
    if (modalEra) modalEra.textContent = book.era || 'Historical Archive';

    const modalRating = document.getElementById('modalRating');
    const scoreFormatted = `${parseFloat(book.rating || 4.0).toFixed(1)}/5`;
    const countFormatted = formatRatingsCount(book);
    const modalRatingSource = book.ratingSource || 'Goodreads';
    if (modalRating) modalRating.textContent = `★ ${scoreFormatted} · ${countFormatted} · ${modalRatingSource}`;

    // Themes / Tags
    const tagsContainer = document.getElementById('modalTags');
    if (tagsContainer) {
      const displayTags = (book.themes && book.themes.length > 0) ? book.themes : (book.tags || []).slice(0, 5);
      tagsContainer.innerHTML = displayTags.map(t => `<span class="modal-tag">❦ ${t}</span>`).join('');
    }

    // Modal action button
    const modalSaveBtn = document.getElementById('modalSaveBtn');
    if (modalSaveBtn) {
      modalSaveBtn.innerHTML = isSaved 
        ? `<span class="diamond-bullet">◆</span> In Reading Ledger (Saved)` 
        : `<span class="diamond-bullet">◆</span> Inscribe to Reading Ledger`;
      modalSaveBtn.onclick = () => {
        window.TheGildedPage.toggleSaveBook(book.id);
        const updatedSaved = savedLedger.some(item => item.id === book.id);
        modalSaveBtn.innerHTML = updatedSaved 
          ? `<span class="diamond-bullet">◆</span> In Reading Ledger (Saved)` 
          : `<span class="diamond-bullet">◆</span> Inscribe to Reading Ledger`;
      };
    }

    bookModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeBookModal() {
    if (!bookModal) return;
    bookModal.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeBookModal);
  if (bookModal) {
    bookModal.addEventListener('click', (e) => {
      if (e.target === bookModal) closeBookModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bookModal && bookModal.classList.contains('active')) {
      closeBookModal();
    }
  });

  // --------------------------------------------------------------------------
  // READING LEDGER MANAGEMENT (Persistent Bookmarks)
  // --------------------------------------------------------------------------
  function updateLedgerUI() {
    if (ledgerCountBadge) ledgerCountBadge.textContent = savedLedger.length;
    if (ledgerDrawerCount) ledgerDrawerCount.textContent = `(${savedLedger.length})`;

    if (ledgerDrawerList) {
      if (savedLedger.length === 0) {
        ledgerDrawerList.innerHTML = `
          <div style="text-align: center; font-style: italic; color: var(--color-vintage-brown); padding: 40px 10px;">
            Your reading ledger is currently empty. Inscribe volumes from the collection to revisit them at your leisure.
          </div>
        `;
      } else {
        ledgerDrawerList.innerHTML = savedLedger.map(b => `
          <div class="ledger-item">
            <img src="${b.coverUrl}" alt="${b.title}" class="ledger-thumb" onerror="this.src='images/gilded-page-logo.png'"/>
            <div style="flex: 1;">
              <h4 style="font-family: var(--font-heading); font-size: 1.05rem; font-weight: 600; line-height: 1.2;">${b.title}</h4>
              <p style="font-size: 0.85rem; font-style: italic; color: var(--color-vintage-brown);">${b.author}</p>
              <div style="display: flex; gap: 10px; margin-top: 8px;">
                <button class="btn btn-burgundy btn-sm" style="padding: 4px 10px; font-size: 0.76rem;" onclick="window.TheGildedPage.openModal('${b.id}')">Inspect</button>
                <button class="btn btn-parchment btn-sm" style="padding: 4px 10px; font-size: 0.76rem;" onclick="window.TheGildedPage.toggleSaveBook('${b.id}')">Remove</button>
              </div>
            </div>
          </div>
        `).join('');
      }
    }
  }

  function toggleSaveBook(bookId, triggerButton) {
    const book = (recommender && recommender.getBookById ? recommender.getBookById(bookId) : null)
      || (typeof CURATED_SHELF_COLLECTION !== 'undefined' ? CURATED_SHELF_COLLECTION.find(b => b.id === bookId) : null)
      || ALL_LIBRARY_BOOKS.find(b => b.id === bookId);
    if (!book) return;

    const index = savedLedger.findIndex(item => item.id === bookId);
    if (index >= 0) {
      savedLedger.splice(index, 1);
    } else {
      savedLedger.push({
        id: book.id,
        title: book.title,
        author: book.author,
        coverUrl: book.coverUrl || 'images/gilded-page-logo.png',
        genre: book.genre || 'Classics'
      });
    }

    localStorage.setItem('gilded_page_ledger', JSON.stringify(savedLedger));
    updateLedgerUI();

    // Update button states on page if present
    document.querySelectorAll(`.btn-icon-save[onclick*="${bookId}"]`).forEach(btn => {
      const isSaved = savedLedger.some(i => i.id === bookId);
      btn.classList.toggle('saved', isSaved);
      btn.textContent = isSaved ? '★' : '☆';
      btn.title = isSaved ? 'Remove from Reading Ledger' : 'Add to Reading Ledger';
    });
  }

  if (openLedgerBtn && ledgerDrawer) {
    openLedgerBtn.addEventListener('click', () => {
      ledgerDrawer.classList.add('open');
    });
  }
  if (closeLedgerBtn && ledgerDrawer) {
    closeLedgerBtn.addEventListener('click', () => {
      ledgerDrawer.classList.remove('open');
    });
  }

  // --------------------------------------------------------------------------
  // MOBILE NAVIGATION DRAWER
  // --------------------------------------------------------------------------
  if (mobileNavToggle && navMenu) {
    mobileNavToggle.addEventListener('click', () => {
      navMenu.classList.toggle('mobile-open');
    });

    navMenu.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', () => {
        navMenu.classList.remove('mobile-open');
      });
    });
  }

  // --------------------------------------------------------------------------
  // GLOBAL EXPORTS FOR INLINE HANDLERS
  // --------------------------------------------------------------------------
  window.TheGildedPage = {
    openModal: openBookModal,
    closeModal: closeBookModal,
    toggleSaveBook: toggleSaveBook,
    toggleBlindDateSave: toggleBlindDateSave,
    generateBookTea: generateBookTea,
    filterByGenre: (genreName) => {
      const tab = document.querySelector(`.filter-tab[data-genre="${genreName.toLowerCase()}"]`);
      if (tab) {
        tab.click();
        const recSection = document.getElementById('collection');
        if (recSection) recSection.scrollIntoView({ behavior: 'smooth' });
      } else {
        window.location.href = `explore.html?genre=${encodeURIComponent(genreName)}#collection`;
      }
    }
  };

  // Run initialization
  initFeaturedCarousel();
  initRecommendationsGrid();
  updateLedgerUI();

  // If URL contains a genre parameter (e.g. from Page 1 links), activate it
  const urlParams = new URLSearchParams(window.location.search);
  const requestedGenre = urlParams.get('genre');
  if (requestedGenre) {
    setTimeout(() => {
      const tab = document.querySelector(`.filter-tab[data-genre="${requestedGenre.toLowerCase()}"]`);
      if (tab) tab.click();
    }, 150);
  }
});

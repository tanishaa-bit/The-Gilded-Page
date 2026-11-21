# Technical Audit: K-NN Recommendation Relevance & Zero-Similarity Artifacts

**Project:** *The Gilded Page — Similar Book Recommendation Using K-Nearest Neighbors (K-NN)*  
**Scope:** Read-Only Algorithmic Audit & Root-Cause Diagnosis  

---

## 1. Executive Summary & Root-Cause Diagnosis

When selecting **only** the Mystery genre, the system correctly identifies the relevant Mystery volumes in the active catalog (*And Then There Were None*, *The Hound of the Baskervilles*, *Rebecca*, *The Shadow of the Wind*), but then fills the remaining positions (5 through 10) with unrelated titles (*Pride and Prejudice*, *The Great Gatsby*, *The Hobbit*) displaying near-zero resonance (1%).

### The Primary Cause
This occurs due to the confluence of two factors in `js/knn-recommender.js`:
1. **Vector Orthogonality:** When only "Mystery" is selected, the user vector $\mathbf{u}$ is non-zero along a **single** genre axis ($\mathbf{u}[\text{Mystery}] = 2.5$, all other dimensions $= 0$). Any book lacking "Mystery" has a dot product $\mathbf{u} \cdot \mathbf{b} = 0$, resulting in an exact **Cosine Similarity of $0.0000$**.
2. **Unconditional Top-$K$ Slice:** The worker (`js/knn-worker.js#L38`) and recommender (`recommend()` in `js/knn-recommender.js#L461`) enforce a strict quota ($K=10$). When fewer than 10 books have $\text{sim} > 0$, the algorithm unconditionally takes zero-similarity books to reach 10 items. Because JavaScript's `sort` is stable when `b.sim - a.sim === 0`, the tie-break defaults to **initial array insertion order**, pulling the top of the handcrafted collection (*Pride and Prejudice* at index 0, *The Great Gatsby* at index 1, *Jane Eyre* at index 2, *The Hobbit* at index 5).

---

## 2. Detailed Findings Against the 4 Audit Questions

### 1. Why Unrelated Books Appear in the Top 10
- **Orthogonal Dot Product:**
  $$\mathbf{u} \cdot \mathbf{b}_i = \sum_{j=1}^D u_j \cdot b_{i,j} = (2.5 \times b_{i,\text{Mystery}}) + 0 + \dots + 0$$
  For any non-Mystery book, $b_{i,\text{Mystery}} = 0$, so $\mathbf{u} \cdot \mathbf{b}_i = 0$ and $\cos(\theta) = 0$.
- **Artificial Minimum Floor:** In `js/knn-recommender.js#L412`:
  ```javascript
  matchScore = Math.min(99, Math.max(1, Math.round(sim * 100)));
  ```
  A similarity of $0.0000$ is clamped by `Math.max(1, ...)` to **1%**, giving the illusion of a minute match rather than an orthogonal mismatch.
- **Misleading Fallback Rationale:** In `js/knn-recommender.js#L450-L453`:
  When no features match (`reasons.length === 0`), the code defaults to:
  `"High vector proximity across literary attributes and reader reception."`
  This text is rendered under *Pride and Prejudice* despite its mathematical proximity being $0.0$.

---

### 2. Are Low/Zero-Similarity Books Included Merely to Fill 10 Positions?
- **YES.** In `js/knn-recommender.js#L393` and `#L461`:
  ```javascript
  rankedIndices = await this._findNearestNeighbors(userVec, k * 3);
  ...
  if (results.length >= k) break;
  ```
  There is **no similarity threshold** (e.g., `sim > 0` or `sim >= epsilon`). The loop runs unconditionally until `results.length >= 10`.

---

### 3. Is Genre Information from Goodbooks Correctly Extracted and Used?
- **Extraction Pipeline:** In `js/data-loader.js#L103-L124`, `inferGenre(tags, title)` scans book tags for keywords:
  ```javascript
  { name: "Mystery", keywords: ["mystery", "detective", "crime", "sherlock", "whodunit", "investigation"] }
  ```
  This logic is functional, but exhibits two operational hurdles in the browser:
  1. **Asynchronous HTTP Payload:** In the browser, `loadDataset()` fetches `tags.csv` (722 KB), `books.csv` (3.3 MB), and `book_tags.csv` (16.7 MB with ~1,000,000 lines). If the user triggers recommendations before this multi-megabyte parsing completes, or if running via `file:///` where `fetch()` is blocked by CORS/local origin security, the system silently falls back to the embedded handcrafted collection (`ALL_LIBRARY_BOOKS`).
  2. **Classics Default Bias:** In `data-loader.js#L123`, books whose tags do not contain an exact keyword match default to `"Classics"`, causing an over-representation of Classics in the Goodbooks catalog.

---

### 4. Is the Handcrafted Collection Disproportionately Influencing Results?
- **YES.** In `js/data-loader.js#L344`:
  ```javascript
  const unifiedLibrary = [...customBooks, ...uniqueGoodbooks];
  ```
  The handcrafted volumes (`customBooks`, $N=22$) are prepended to the array at indices `0..21`.
  - In `ALL_LIBRARY_BOOKS`, there are **exactly 4 books** with "Mystery" in their primary or secondary genres:
    1. *And Then There Were None*
    2. *The Hound of the Baskervilles*
    3. *Rebecca*
    4. *The Shadow of the Wind*
  - The remaining 18 handcrafted books have $\text{sim} = 0.0$.
  - When the array is sorted descending by similarity, items with $\text{sim} = 0.0$ preserve their original relative indices. Consequently, *Pride and Prejudice* (index 0), *The Great Gatsby* (index 1), and *The Hobbit* (index 5) are deterministically selected to fill slots 5 through 10.

---

## 3. Recommended Solutions & Trade-Off Analysis

| Approach | Mathematical Validity | Preserves Pure K-NN? | User Experience Impact | Trade-Offs |
| :--- | :--- | :--- | :--- | :--- |
| **Approach 1: Strict Positive Similarity Filter (`sim > 0`)** | **High** (Rigorous) | **Yes** — In metric space, points orthogonal to the query vector are not neighbors ($\theta = 90^\circ$). | Returns only genuine matches. If only 4 books match, 4 are shown. | The grid displays fewer than 10 cards when the catalog lacks sufficient matches for narrow queries. |
| **Approach 2: Sensible Cut-off Threshold (`sim >= 0.05` / 5%)** | **High** | **Yes** — Eliminates noise and orthogonal outliers. | Prevents random 1% books from displaying. | Same as Approach 1: dynamic result count ($K \le 10$). |
| **Approach 3: Stronger Genre Weighting ($w_{\text{genre}} = 10.0$)** | **Low** (Does not solve issue) | **Yes** | Does **not** fix the zero-similarity problem. | If a book has $b_{\text{Mystery}} = 0$, multiplying the user weight by 10 still gives $10.0 \times 0.0 = 0.0$. Weighting only changes relative ranks among books that already have the feature. |
| **Approach 4: Tiered UI with Honest Fallback** | **Medium** | **Yes** | Returns $K=10$ total cards: top cards show genuine matches; remaining cards are explicitly labelled *"Curated Classic Discoveries"* rather than claiming high Mystery similarity. | Requires adjusting the UI template to render a divider between direct matches and general discoveries. |

---

## 4. The Safest, Minimal Recommended Solution

To maintain pure K-NN mathematical integrity without modifying the UI layout structure:

### Recommendation: Positive Similarity Threshold ($\text{sim} > 0$) with Dynamic Result Display

1. **In `js/knn-recommender.js`:**
   Filter candidate neighbors to those with non-zero similarity before slicing:
   ```javascript
   // Filter out orthogonal (zero-similarity) vectors
   const validNeighbors = rankedIndices.filter(item => item.sim > 0.001);
   ```
2. **Result Count Behavior ($K \le 10$):**
   - If a reader selects a single specific genre with 4 matching titles in the active catalog, return those **4 genuine recommendations** (all with 30%–80%+ resonance and accurate rationales).
   - If the full Goodbooks dataset is active, or if multiple criteria are selected (e.g., Mystery + Dark & Suspenseful + 4.0★), the pool of $\text{sim} > 0$ books will comfortably exceed 10, filling all 10 slots naturally.
3. **Accurate Rationale Fallback:**
   Update the fallback string in `js/knn-recommender.js#L452` from `"High vector proximity..."` to an honest explanation based on the features that actually contributed (e.g., `"Thematic resonance across literary vector space."`).

### Summary of Next Step
When you are ready to proceed with implementation, we can apply this minimal 3-line filter in `js/knn-recommender.js` and update the grid renderer in `js/main.js` to smoothly accommodate genuine match counts.

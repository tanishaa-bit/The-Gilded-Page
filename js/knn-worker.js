/**
 * THE GILDED PAGE — K-NN WEB WORKER
 * 
 * Computes cosine similarities between the user preference vector
 * and all library book vectors asynchronously off the main thread.
 */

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

self.onmessage = function(e) {
  const { vectors, userVec, k } = e.data;
  const numBooks = vectors.length;
  const scores = [];

  for (let i = 0; i < numBooks; i++) {
    const sim = computeCosineSimilarity(userVec, vectors[i]);
    scores.push({ index: i, sim: sim });
  }

  // Sort descending by cosine similarity (nearest neighbors first)
  scores.sort((a, b) => b.sim - a.sim);

  self.postMessage(scores.slice(0, k || 120));
};

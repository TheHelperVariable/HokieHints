/**
 * HokieHints Content Script
 * NOTE: This file is kept for reference. Full-page text extraction is now done
 * directly via chrome.scripting.executeScript with an inline function in
 * ExtensionHome.jsx, so this script is not currently injected.
 *
 * If you want to use a persistent content script instead, declare it in
 * manifest.json under "content_scripts" and update background.js.
 */


(function () {
  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Return visible innerText for an element, trimmed & collapsed. */
  function getText(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  /** Try a list of CSS selectors; return text of the first match. */
  function trySelectors(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el) {
          const t = getText(el);
          if (t.length > 20) return t;
        }
      } catch (_) {}
    }
    return null;
  }

  /** Grab all text from a list of selectors (combined). */
  function tryMultiSelectors(selectors) {
    const pieces = [];
    for (const sel of selectors) {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          const t = getText(el);
          if (t.length > 10) pieces.push(t);
        });
      } catch (_) {}
    }
    return pieces.join("\n\n").trim();
  }

  // ── Site-specific extractors ────────────────────────────────────────────────

  const host = window.location.hostname;

  // LeetCode
  if (host.includes("leetcode.com")) {
    const q =
      trySelectors([
        '[data-track-load="description_content"]',
        ".question-content",
        ".content__u3I1",
        '[class*="content__"]',
      ]) ||
      tryMultiSelectors([
        '[class*="description__"]',
        '[data-cy="question-title"]',
      ]);
    if (q) return { title: document.title, question: q, source: "LeetCode" };
  }

  // Canvas LMS
  if (host.includes("instructure.com") || host.includes("canvas")) {
    const q = trySelectors([
      ".assignment-description",
      "#assignment_description",
      ".description",
      ".submission_details .description",
      '[id*="description"]',
    ]);
    const title = trySelectors([
      "h1.title",
      ".assignment-title",
      "h1",
    ]);
    if (q)
      return {
        title: title || document.title,
        question: q,
        source: "Canvas",
      };
  }

  // Gradescope
  if (host.includes("gradescope.com")) {
    const q = trySelectors([
      ".question--content",
      ".question-body",
      ".assignment-body",
      '[class*="question"]',
    ]);
    const title = trySelectors(["h1", ".assignment--title"]);
    if (q)
      return {
        title: title || document.title,
        question: q,
        source: "Gradescope",
      };
  }

  // HackerRank
  if (host.includes("hackerrank.com")) {
    const q = trySelectors([
      ".problem-statement",
      ".challenge-body-html",
      '[class*="problem"]',
    ]);
    if (q) return { title: document.title, question: q, source: "HackerRank" };
  }

  // Codeforces
  if (host.includes("codeforces.com")) {
    const q = trySelectors([".problem-statement", ".problemindexholder"]);
    if (q) return { title: document.title, question: q, source: "Codeforces" };
  }

  // GeeksforGeeks
  if (host.includes("geeksforgeeks.org")) {
    const q = trySelectors([
      ".problem-tab",
      '[class*="problem-statement"]',
      ".entry-content",
    ]);
    if (q)
      return { title: document.title, question: q, source: "GeeksforGeeks" };
  }

  // ── Generic heuristic fallback ──────────────────────────────────────────────

  // 1. Look for a prominent heading near a code block or numbered list
  const allHeadings = [...document.querySelectorAll("h1, h2, h3")];
  for (const h of allHeadings) {
    const headText = getText(h);
    if (headText.length < 5) continue;
    // Walk siblings/children for a description block
    let sibling = h.nextElementSibling;
    let desc = "";
    let steps = 0;
    while (sibling && steps < 5) {
      const t = getText(sibling);
      if (t.length > 50) {
        desc += (desc ? "\n" : "") + t;
        break;
      }
      sibling = sibling.nextElementSibling;
      steps++;
    }
    if (desc.length > 80) {
      return {
        title: headText,
        question: headText + "\n\n" + desc,
        source: "Generic",
      };
    }
  }

  // 2. Numbered question pattern: "1. Write a function that..."
  const bodyText = document.body.innerText || "";
  const numbered = bodyText.match(
    /^\s*(\d+[\.\)])\s+(Write|Implement|Given|Create|Design|Find|Return|Build).{40,}/im
  );
  if (numbered) {
    const start = bodyText.indexOf(numbered[0]);
    const snippet = bodyText.slice(start, start + 1200).trim();
    return {
      title: document.title,
      question: snippet,
      source: "Generic",
    };
  }

  // 3. Nothing useful found
  return { title: document.title, question: null, source: null };
})();

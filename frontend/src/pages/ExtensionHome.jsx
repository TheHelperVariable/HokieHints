import { useState, useCallback, useRef, useEffect } from "react";
import { scanPage, isExtension } from "../api";

const API_BASE = "http://localhost:8000";

async function fetchDebug() {
  const res = await fetch(`${API_BASE}/api/debug/last-scan`);
  return res.json();
}

// ── Cooldown config ────────────────────────────────────────────────────────
const COOLDOWN_MS = {
  2: 10 * 60 * 1000, // 10 min before Tier 2
  3: 10 * 60 * 1000, // 10 min before Tier 3
};

// ── LocalStorage helpers ───────────────────────────────────────────────────
const LS_KEY = "hh_scan_reveals";

function loadReveals() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveReveals(reveals) {
  localStorage.setItem(LS_KEY, JSON.stringify(reveals));
}

function revealKey(questionId, tier) {
  return `${questionId}_t${tier}`;
}

// ── Scan-step indicator ────────────────────────────────────────────────────
function ScanStep({ status, text }) {
  return (
    <div className={`scan-step ${status}`}>
      <div className="scan-step-icon">
        {status === "done" && "✓"}
        {status === "active" && <span className="spin-dot" />}
        {status === "pending" && "○"}
      </div>
      <span className="scan-step-text">{text}</span>
    </div>
  );
}

// ── Tier reveal card ───────────────────────────────────────────────────────
const TIER_META = {
  1: { label: "Tier 1", name: "Conceptual Compass", icon: "🧭", cls: "t1" },
  2: { label: "Tier 2", name: "Structural Strategy", icon: "🏗️", cls: "t2" },
  3: { label: "Tier 3", name: "Technical Deep-Dive", icon: "🔬", cls: "t3" },
};

function fmt(ms) {
  if (ms <= 0) return "now";
  const totalSecs = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
  if (mins > 0) return `${mins} min`;
  return `${secs}s`;
}

function HintTierCard({ tier, hint, questionId, reveals, onReveal }) {
  const meta = TIER_META[tier];
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const revealedAt = reveals[revealKey(questionId, tier)];
  const isRevealed = !!revealedAt;

  // Tier 1 is always revealable; Tier 2+ need previous tier revealed + cooldown done
  let canReveal = false;
  let cooldownRemaining = 0;
  if (tier === 1) {
    canReveal = !isRevealed;
  } else {
    const prevRevealedAt = reveals[revealKey(questionId, tier - 1)];
    if (prevRevealedAt) {
      const cooldownDone = Date.now() - new Date(prevRevealedAt).getTime();
      cooldownRemaining = Math.max(0, COOLDOWN_MS[tier] - cooldownDone);
      canReveal = !isRevealed && cooldownRemaining === 0;
    }
  }

  const locked = !isRevealed && !canReveal;

  return (
    <div className={`hint-tier-card ${isRevealed ? "revealed" : locked ? "locked" : "available"}`}>
      <div className="htc-header">
        <span className={`htc-label ${meta.cls}`}>{meta.label}</span>
        <span className="htc-icon">{meta.icon}</span>
        <span className="htc-name">{meta.name}</span>
      </div>

      {isRevealed ? (
        <div className="htc-body revealed-body">{hint}</div>
      ) : canReveal ? (
        <div className="htc-unlock">
          <button className="htc-btn" onClick={() => onReveal(questionId, tier)}>
            Reveal Hint ⚡
          </button>
        </div>
      ) : tier > 1 && reveals[revealKey(questionId, tier - 1)] ? (
        // Previous tier revealed but cooling down
        <div className="htc-cooldown">
          <div className="htc-cooldown-icon">⏳</div>
          <div className="htc-cooldown-title">Cooldown active</div>
          <div className="htc-cooldown-timer">{fmt(cooldownRemaining)}</div>
          <div className="htc-cooldown-sub">Keep working — reflect on the previous hint</div>
        </div>
      ) : (
        <div className="htc-locked-msg">Unlock previous tier first</div>
      )}
    </div>
  );
}

// ── Question detail view ───────────────────────────────────────────────────
function QuestionDetail({ question, reveals, onReveal, onBack }) {
  const [descExpanded, setDescExpanded] = useState(false);
  const desc = question.description;
  const shortDesc = desc.length > 300 ? desc.slice(0, 300) + "…" : desc;

  return (
    <div className="question-detail ext-fade-in">
      <button className="ext-back-btn" onClick={onBack}>
        ← Questions
      </button>

      <div className="qd-title">{question.title}</div>

      <div className="qd-desc-card">
        <div className="qd-desc-label">Problem Statement</div>
        <div className="qd-desc-text">
          {descExpanded ? desc : shortDesc}
          {desc.length > 300 && (
            <button
              className="qd-expand-btn"
              onClick={() => setDescExpanded(!descExpanded)}
            >
              {descExpanded ? " show less" : " show more"}
            </button>
          )}
        </div>
      </div>

      <div className="qd-tiers-label">Tiered Hints — Locked Until Revealed</div>
      <div className="qd-tiers">
        {[1, 2, 3].map((tier) => (
          <HintTierCard
            key={tier}
            tier={tier}
            hint={question.hints[String(tier)]}
            questionId={question.id}
            reveals={reveals}
            onReveal={onReveal}
          />
        ))}
      </div>
    </div>
  );
}

// ── Question list card ─────────────────────────────────────────────────────
function QuestionListCard({ question, reveals, onClick }) {
  const revealedCount = [1, 2, 3].filter(
    (t) => reveals[revealKey(question.id, t)]
  ).length;

  return (
    <button className="q-list-card" onClick={onClick}>
      <div className="qlc-top">
        <span className="qlc-title">{question.title}</span>
        <span className={`qlc-badge ${revealedCount > 0 ? "active" : ""}`}>
          {revealedCount}/3 revealed
        </span>
      </div>
      <div className="qlc-desc">
        {question.description.slice(0, 100)}
        {question.description.length > 100 ? "…" : ""}
      </div>
      <div className="qlc-tiers">
        {[1, 2, 3].map((t) => (
          <span
            key={t}
            className={`qlc-dot ${reveals[revealKey(question.id, t)] ? "done" : ""}`}
          />
        ))}
      </div>
    </button>
  );
}

// ── Debug Modal ────────────────────────────────────────────────────────────
function DebugModal({ onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("overview");

  useEffect(() => {
    fetchDebug()
      .then(setData)
      .catch((e) => setData({ status: "error", message: e.message }))
      .finally(() => setLoading(false));
  }, []);

  const TABS = ["overview", "page_text", "prompt", "response", "questions"];

  return (
    <div className="dbg-overlay" onClick={onClose}>
      <div className="dbg-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dbg-modal-header">
          <span className="dbg-title">🔬 Debug: Last Scan</span>
          <button className="dbg-close" onClick={onClose}>✕</button>
        </div>

        {loading ? (
          <div className="dbg-loading">Loading…</div>
        ) : data?.status === "no_scan_yet" ? (
          <div className="dbg-loading">No scan performed yet.</div>
        ) : (
          <>
            <div className="dbg-tabs">
              {TABS.map((t) => (
                <button
                  key={t}
                  className={`dbg-tab ${tab === t ? "active" : ""}`}
                  onClick={() => setTab(t)}
                >
                  {t.replace("_", " ")}
                </button>
              ))}
            </div>

            <div className="dbg-body">
              {tab === "overview" && (
                <table className="dbg-table">
                  <tbody>
                    <tr><td>Page text chars</td><td>{data.page_text_total_chars?.toLocaleString() ?? "—"}</td></tr>
                    <tr><td>Prompt chars sent</td><td>{data.prompt_sent_to_arc?.length?.toLocaleString() ?? "—"}</td></tr>
                    <tr><td>ARC model</td><td>{data.arc_model ?? "—"}</td></tr>
                    <tr><td>LLM response chars</td><td>{data.llm_raw_response?.length?.toLocaleString() ?? "—"}</td></tr>
                    <tr><td>Questions parsed</td><td>{data.questions_parsed?.length ?? "—"}</td></tr>
                    <tr>
                      <td>Parse error</td>
                      <td style={{color: data.parse_error ? "#e85d4a" : "#34d399"}}>
                        {data.parse_error ?? "none ✓"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
              {tab === "page_text" && (
                <pre className="dbg-pre">{data.page_text_preview ?? "—"}{data.page_text_total_chars > 600 ? `\n\n… (${(data.page_text_total_chars - 600).toLocaleString()} more chars not shown)` : ""}</pre>
              )}
              {tab === "prompt" && (
                <pre className="dbg-pre">{data.prompt_sent_to_arc ?? "—"}</pre>
              )}
              {tab === "response" && (
                <pre className="dbg-pre">{data.llm_raw_response ?? "—"}</pre>
              )}
              {tab === "questions" && (
                data.questions_parsed?.length > 0 ? (
                  data.questions_parsed.map((q, i) => (
                    <div key={i} className="dbg-question">
                      <div className="dbg-q-title">{i + 1}. {q.title}</div>
                      <div className="dbg-q-desc">{q.description.slice(0, 300)}{q.description.length > 300 ? "…" : ""}</div>
                    </div>
                  ))
                ) : (
                  <div className="dbg-loading">No questions parsed. Check the "response" and "parse error" tabs.</div>
                )
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}


export default function ExtensionHome() {
  const [scanState, setScanState] = useState("idle"); // idle | scanning_page | parsing | generating | done | error | empty
  const [scanStep, setScanStep] = useState(0); // 0=capturing 1=parsing 2=generating
  const [questions, setQuestions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [reveals, setReveals] = useState(loadReveals);
  const [showDebug, setShowDebug] = useState(false);

  const studentId = useRef(
    localStorage.getItem("hh_student_id") ||
      (() => {
        const id = "scholar-" + Math.random().toString(36).slice(2, 8);
        localStorage.setItem("hh_student_id", id);
        return id;
      })()
  ).current;

  const handleReveal = useCallback((questionId, tier) => {
    setReveals((prev) => {
      const next = { ...prev, [revealKey(questionId, tier)]: new Date().toISOString() };
      saveReveals(next);
      return next;
    });
  }, []);

  const handleScan = useCallback(async () => {
    setError(null);
    setScanState("scanning_page");
    setScanStep(0);

    let pageText = "";

    // ── Grab page text ──────────────────────────────────────────────────
    if (isExtension()) {
      // Step 1: request permission to read the active tab's page content.
      // Chrome shows a one-time dialog; subsequent scans skip this silently.
      let permGranted = false;
      try {
        permGranted = await chrome.permissions.request({
          origins: ["<all_urls>"],
        });
      } catch (e) {
        // permissions.request can throw if called outside a user gesture —
        // in practice this should not happen since the user clicked Scan.
        permGranted = false;
      }

      if (!permGranted) {
        setError(
          "Page access was denied. Click \"Scan for Questions\", then choose " +
          "\"Allow\" in the Chrome permission dialog to let HokieHints read " +
          "this page."
        );
        setScanState("error");
        return;
      }

      // Step 2: inject an inline function to extract cleaned page text.
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.id) throw new Error("No active tab found.");

        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const clone = document.body.cloneNode(true);
            ["script", "style", "nav", "footer", "header", "noscript"].forEach(
              (tag) => clone.querySelectorAll(tag).forEach((el) => el.remove())
            );
            return (clone.innerText || clone.textContent || "").replace(/\s{3,}/g, "\n\n").trim();
          },
        });
        pageText = results?.[0]?.result || "";
      } catch (e) {
        setError(
          "Could not read this page. This can happen on Chrome system pages " +
          "(chrome://, extensions, etc.). Try a regular web page with a coding problem."
        );
        setScanState("error");
        return;
      }

    } else {
      // Dev fallback: use a sample problem
      pageText =
        "Problem 1: Two Sum\nGiven an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\nExample: nums = [2,7,11,15], target = 9 → [0,1]\n\nProblem 2: Valid Palindrome\nGiven a string s, return true if it is a palindrome, considering only alphanumeric characters and ignoring cases.\nExample: s = 'A man, a plan, a canal: Panama' → true";
    }

    if (!pageText || pageText.trim().length < 50) {
      setError("This page doesn't seem to have readable content. Try navigating to a problem page.");
      setScanState("error");
      return;
    }

    setScanStep(1); // parsing
    setScanState("parsing");

    setTimeout(() => setScanStep(2), 800); // visual delay before "generating"

    try {
      const data = await scanPage({ pageText, studentId });

      if (!data.questions || data.questions.length === 0) {
        setScanState("empty");
        return;
      }

      setQuestions(data.questions);
      setScanState("done");
    } catch (err) {
      setError(err.message || "Scan failed. Is the backend running?");
      setScanState("error");
    }
  }, [studentId]);

  // ── Idle state ───────────────────────────────────────────────────────────
  if (scanState === "idle") {
    return (
      <div className="ext-idle ext-fade-in">
        <div className="ext-idle-logo">
          <div className="ext-logo-icon">🦅</div>
          <div className="ext-logo-name">HokieHints</div>
          <div className="ext-logo-tagline">AI-powered tiered coding guidance</div>
        </div>

        <div className="ext-idle-card">
          <div className="ext-idle-card-icon">🔍</div>
          <div className="ext-idle-card-title">Scan This Page</div>
          <div className="ext-idle-card-desc">
            Opens the current tab, reads every question on the page, and
            silently pre-generates Socratic hints for all three tiers — no
            hints are shown until you request them.
          </div>
          <button id="scan-btn" className="ext-scan-btn" onClick={handleScan}>
            Scan for Questions ⚡
          </button>
        </div>

        <div className="ext-idle-steps">
          <div className="ext-idle-step"><span>1</span> Scan page content</div>
          <div className="ext-idle-step"><span>2</span> AI parses questions</div>
          <div className="ext-idle-step"><span>3</span> Hints pre-generated</div>
          <div className="ext-idle-step"><span>4</span> Reveal when ready</div>
        </div>
      </div>
    );
  }

  // ── Scanning / Generating state ──────────────────────────────────────────
  if (scanState === "scanning_page" || scanState === "parsing" || scanState === "generating") {
    return (
      <div className="ext-scanning ext-fade-in">
        <div className="scan-ring" />
        <div className="scan-title">Analyzing Page</div>
        <div className="scan-subtitle">Pre-generating all tier hints…</div>
        <div className="scan-steps">
          <ScanStep
            status={scanStep > 0 ? "done" : "active"}
            text="Capturing page content"
          />
          <ScanStep
            status={scanStep > 1 ? "done" : scanStep === 1 ? "active" : "pending"}
            text="Parsing questions with AI"
          />
          <ScanStep
            status={scanStep > 2 ? "done" : scanStep === 2 ? "active" : "pending"}
            text="Generating tiered hints for all questions"
          />
        </div>
        <div className="scan-note">This may take 15–30 seconds…</div>
      </div>
    );
  }

  // ── Error state ──────────────────────────────────────────────────────────
  if (scanState === "error") {
    return (
      <div className="ext-error ext-fade-in">
        {showDebug && <DebugModal onClose={() => setShowDebug(false)} />}
        <div className="ext-error-icon">⚠️</div>
        <div className="ext-error-title">Scan Failed</div>
        <div className="ext-error-msg">{error}</div>
        <div style={{display:"flex", gap:8, width:"100%"}}>
          <button className="ext-scan-btn" style={{flex:1}} onClick={() => setScanState("idle")}>
            ← Try Again
          </button>
          <button className="dbg-fab" onClick={() => setShowDebug(true)}>🔬</button>
        </div>
      </div>
    );
  }

  // ── Empty state ──────────────────────────────────────────────────────────
  if (scanState === "empty") {
    return (
      <div className="ext-error ext-fade-in">
        {showDebug && <DebugModal onClose={() => setShowDebug(false)} />}
        <div className="ext-error-icon">🤷</div>
        <div className="ext-error-title">No Questions Found</div>
        <div className="ext-error-msg">
          The AI couldn't find programming questions on this page.
          Try a LeetCode, Canvas, or Gradescope problem page.
        </div>
        <div style={{display:"flex", gap:8, width:"100%"}}>
          <button className="ext-scan-btn" style={{flex:1}} onClick={() => setScanState("idle")}>
            ← Go Back
          </button>
          <button className="dbg-fab" onClick={() => setShowDebug(true)}>🔬</button>
        </div>
      </div>
    );
  }

  // ── Question detail view ─────────────────────────────────────────────────
  if (selected) {
    return (
      <QuestionDetail
        question={selected}
        reveals={reveals}
        onReveal={handleReveal}
        onBack={() => setSelected(null)}
      />
    );
  }

  // ── Questions list ───────────────────────────────────────────────────────
  return (
    <div className="ext-questions ext-fade-in">
      {showDebug && <DebugModal onClose={() => setShowDebug(false)} />}
      <div className="ext-ql-header">
        <button className="ext-back-btn" onClick={() => setScanState("idle")}>
          ← Scan Again
        </button>
        <div style={{display:"flex", alignItems:"center", gap:8}}>
          <div className="ext-ql-count">{questions.length} question{questions.length !== 1 ? "s" : ""} found</div>
          <button className="dbg-fab dbg-fab-sm" onClick={() => setShowDebug(true)} title="Debug last scan">🔬</button>
        </div>
      </div>

      <div className="ext-ql-tagline">
        All hints are pre-generated. Tap a question, then reveal hints one tier at a time.
      </div>

      <div className="ext-ql-list">
        {questions.map((q) => (
          <QuestionListCard
            key={q.id}
            question={q}
            reveals={reveals}
            onClick={() => setSelected(q)}
          />
        ))}
      </div>
    </div>
  );
}

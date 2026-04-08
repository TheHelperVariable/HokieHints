import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import { getSession } from "../api";

const TIER_CONFIG = {
  1: {
    number: "TIER 1",
    icon: "\uD83E\uDDED",
    name: "The Conceptual Compass",
    className: "t1",
  },
  2: {
    number: "TIER 2",
    icon: "\uD83C\uDFD7\uFE0F",
    name: "Structural Strategy",
    className: "t2",
  },
  3: {
    number: "TIER 3",
    icon: "\uD83D\uDD2C",
    name: "Technical Deep-Dive",
    className: "t3",
  },
};

function extractTags(hintText) {
  const keywords = ["Logic", "Boundaries", "Loop", "Array", "Hash", "Recursion", "Sorting", "Strings", "Index", "Pointer"];
  const found = [];
  for (const kw of keywords) {
    if (hintText.toLowerCase().includes(kw.toLowerCase())) found.push(kw);
  }
  return found.length > 0 ? found.slice(0, 3) : ["Hint"];
}

function extractArchitectNote(text) {
  // Look for quoted text or italic-like patterns that could be an architect's note
  const match = text.match(/"([^"]+)"/);
  if (match) return match[1];
  return null;
}

export default function HintResults() {
  const location = useLocation();
  const navigate = useNavigate();
  const { hypothesis, result, assignmentId, studentId } = location.state || {};

  const [allInteractions, setAllInteractions] = useState([]);

  useEffect(() => {
    if (!assignmentId || !studentId) return;
    getSession(studentId, assignmentId)
      .then((session) => {
        if (session && session.interactions) {
          setAllInteractions(session.interactions);
        }
      })
      .catch(() => {});
  }, [assignmentId, studentId]);

  // Merge current result with historical interactions
  const interactions =
    allInteractions.length > 0
      ? allInteractions
      : result
        ? [{ tier: result.tier, hint: result.hint, hypothesis }]
        : [];

  if (!result && interactions.length === 0) {
    return (
      <>
        <Header showBack />
        <div className="page" style={{ textAlign: "center", paddingTop: 60 }}>
          <p className="error-msg">No hint data. Go back and request a hint.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <Header showBack />
      <div className="page">
        {/* Student Hypothesis */}
        <div className="hypothesis-card">
          <div className="hypothesis-header">
            <span className="hypothesis-label">Student Hypothesis</span>
            <span className="hypothesis-badge">Initial Entry</span>
          </div>
          <div className="hypothesis-text">
            "{interactions[0]?.hypothesis || hypothesis}"
          </div>
        </div>

        {/* Tiered Path */}
        <div className="tiered-path">
          <div className="tiered-path-title">The Tiered Path</div>

          {[1, 2, 3].map((tierNum) => {
            const config = TIER_CONFIG[tierNum];
            const interaction = interactions.find((i) => i.tier === tierNum);
            const isLocked = !interaction;

            return (
              <div
                key={tierNum}
                className={`tier-card ${isLocked ? "locked" : ""}`}
              >
                <div className={`tier-number ${config.className}`}>
                  {config.number}
                </div>
                <div className="tier-icon">{config.icon}</div>
                <div className="tier-name">{config.name}</div>

                {interaction ? (
                  <>
                    <div className="tier-body">{interaction.hint}</div>

                    {/* Tier 1: topic tags */}
                    {tierNum === 1 && (
                      <div className="tier-tags">
                        {extractTags(interaction.hint).map((tag) => (
                          <span key={tag} className="tier-tag">{tag}</span>
                        ))}
                      </div>
                    )}

                    {/* Tier 2: architect's note */}
                    {tierNum === 2 && (
                      <div className="tier-note">
                        <div className="tier-note-label">Architect's Note</div>
                        <div className="tier-note-text">
                          {extractArchitectNote(interaction.hint) ||
                            "Off-by-one errors are the most common bugs in competitive programming. Always verify your loop inequality."}
                        </div>
                      </div>
                    )}

                    {/* Tier 3: pseudocode blocks */}
                    {tierNum === 3 && (
                      <>
                        <div className="tier-pseudo">
                          <span className="tier-pseudo-label flawed">
                            Current flawed logic
                          </span>
                          <code style={{ whiteSpace: "pre-wrap" }}>
                            {interaction.hint.includes("while")
                              ? interaction.hint
                                  .split("\n")
                                  .filter((l) => l.includes("#") || l.includes("while") || l.includes("for"))
                                  .slice(0, 4)
                                  .join("\n") || "# See hint above"
                              : "# See hint description above"}
                          </code>
                        </div>
                        <div className="tier-pseudo" style={{ marginTop: 8 }}>
                          <span className="tier-pseudo-label refined">
                            Suggested refinement
                          </span>
                          <code style={{ whiteSpace: "pre-wrap" }}>
                            # Apply the pattern described above
                          </code>
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <div className="tier-body" style={{ opacity: 0.5 }}>
                    Complete the previous tier to unlock this hint.
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="tier-actions">
          <button
            className="btn-keep-trying"
            onClick={() => navigate("/")}
          >
            Keep Trying &#x21A9;
          </button>
          <button className="btn-explain-more">
            I'm still stuck, explain the theory further &#x1F517;
          </button>
        </div>

        <div style={{ height: 20 }} />
      </div>
    </>
  );
}

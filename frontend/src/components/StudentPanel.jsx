import { useCallback, useEffect, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import { requestHint, getSession, getAssignments } from "../api";
import TierIndicator from "./TierIndicator";
import HintThread from "./HintThread";
import CooldownTimer from "./CooldownTimer";

export default function StudentPanel() {
  const [assignments, setAssignments] = useState([]);
  const [assignmentId, setAssignmentId] = useState(null);
  const [studentId] = useState(() => {
    // In MVP, use a simple ID from URL params or generate one
    const params = new URLSearchParams(window.location.search);
    return params.get("student") || "student-" + Math.random().toString(36).slice(2, 8);
  });

  const [code, setCode] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [interactions, setInteractions] = useState([]);
  const [currentTier, setCurrentTier] = useState(0);
  const [nextAvailable, setNextAvailable] = useState(null);
  const [tiersRemaining, setTiersRemaining] = useState([1, 2, 3]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Load assignments on mount
  useEffect(() => {
    getAssignments()
      .then((data) => {
        setAssignments(data);
        if (data.length > 0) setAssignmentId(data[0].id);
      })
      .catch(() => setError("Could not load assignments."));
  }, []);

  // Load existing session when assignment changes
  useEffect(() => {
    if (!assignmentId) return;
    getSession(studentId, assignmentId)
      .then((session) => {
        if (session) {
          setCurrentTier(session.current_tier);
          setInteractions(session.interactions || []);
          setNextAvailable(session.next_tier_available_at);
        } else {
          setCurrentTier(0);
          setInteractions([]);
          setNextAvailable(null);
        }
      })
      .catch(() => {
        // No session yet — expected for new students
      });
  }, [assignmentId, studentId]);

  const handleRequestHint = useCallback(async () => {
    if (!code.trim()) {
      setError("Please paste your code first.");
      return;
    }
    if (hypothesis.trim().length < 5) {
      setError("Please write a more detailed hypothesis (at least a sentence).");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await requestHint({
        studentId,
        assignmentId,
        code,
        hypothesis,
      });
      setInteractions((prev) => [
        ...prev,
        { tier: result.tier, hint: result.hint, hypothesis },
      ]);
      setCurrentTier(result.tier);
      setNextAvailable(result.next_tier_available_at);
      setTiersRemaining(result.tiers_remaining);
      setHypothesis(""); // Clear for next round
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [code, hypothesis, studentId, assignmentId]);

  return (
    <div className="student-panel">
      {/* Top bar */}
      <header className="top-bar">
        <h1 className="logo">HokieHints</h1>
        <div className="top-bar-controls">
          <select
            value={assignmentId || ""}
            onChange={(e) => setAssignmentId(Number(e.target.value))}
          >
            {assignments.length === 0 && <option value="">No assignments</option>}
            {assignments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <TierIndicator currentTier={currentTier} />
        </div>
      </header>

      {/* Main content: code editor + hint thread */}
      <div className="main-content">
        {/* Left: Code editor */}
        <div className="editor-pane">
          <h2>Your Code</h2>
          <CodeMirror
            value={code}
            height="400px"
            theme={oneDark}
            extensions={[python()]}
            onChange={(val) => setCode(val)}
            placeholder="Paste your code here..."
          />
        </div>

        {/* Right: Hint thread */}
        <div className="hint-pane">
          <h2>Hints</h2>
          <HintThread interactions={interactions} />
        </div>
      </div>

      {/* Bottom: Hypothesis input + request button */}
      <div className="bottom-bar">
        <div className="hypothesis-input">
          <label htmlFor="hypothesis">
            What do you think is wrong? (required)
          </label>
          <textarea
            id="hypothesis"
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="I think the issue might be with my loop condition because..."
            rows={2}
          />
        </div>
        <div className="action-area">
          <CooldownTimer
            availableAt={nextAvailable}
            onReady={() => setNextAvailable(null)}
          />
          <button
            onClick={handleRequestHint}
            disabled={loading || !!nextAvailable || tiersRemaining.length === 0}
            className="hint-button"
          >
            {loading
              ? "Generating..."
              : tiersRemaining.length === 0
                ? "All tiers used"
                : currentTier === 0
                  ? "Request Hint"
                  : "Request Next Tier"}
          </button>
        </div>
        {error && <p className="error-message">{error}</p>}
      </div>
    </div>
  );
}

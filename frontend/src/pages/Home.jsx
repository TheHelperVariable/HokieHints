import { useCallback, useEffect, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import { requestHint, getSession, getAssignments, CooldownError } from "../api";

const TIER_LABELS = {
  0: "No hints yet",
  1: "Tier 1: Socratic Push",
  2: "Tier 2: Structural Guide",
  3: "Tier 3: Technical Deep-Dive",
};

const EVAL_LABELS = {
  0: "AWAITING INPUT",
  1: "VAGUE / PARTIAL",
  2: "CLEAR / TARGETED",
  3: "SPECIFIC / COMPLETE",
};

export default function Home() {
  const navigate = useNavigate();

  const [assignments, setAssignments] = useState([]);
  const [assignmentId, setAssignmentId] = useState(null);
  const [studentId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("student") || localStorage.getItem("hh_student_id") || (() => {
      const id = "scholar-" + Math.random().toString(36).slice(2, 8);
      localStorage.setItem("hh_student_id", id);
      return id;
    })();
  });

  const [code, setCode] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [currentTier, setCurrentTier] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // cooldown: { tier, availableAt: Date, timeRemaining: string, localTime: string }
  const [cooldown, setCooldown] = useState(null);
  const cooldownInterval = useRef(null);

  useEffect(() => {
    getAssignments()
      .then((data) => {
        setAssignments(data);
        // Check URL param or default to first
        const params = new URLSearchParams(window.location.search);
        const aid = params.get("assignment_id");
        if (aid && data.find((a) => a.id === Number(aid))) {
          setAssignmentId(Number(aid));
        } else if (data.length > 0) {
          setAssignmentId(data[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!assignmentId) return;
    getSession(studentId, assignmentId)
      .then((session) => {
        if (session) setCurrentTier(session.current_tier);
        else setCurrentTier(0);
      })
      .catch(() => {});
  }, [assignmentId, studentId]);

  const handleGetHint = useCallback(async () => {
    if (!code.trim()) {
      setError("Paste your code above before requesting a hint.");
      return;
    }
    if (hypothesis.trim().length < 5) {
      setError("Your hypothesis needs to be more detailed — at least a sentence.");
      return;
    }

    setLoading(true);
    setError(null);
    setCooldown(null);
    if (cooldownInterval.current) clearInterval(cooldownInterval.current);

    try {
      const result = await requestHint({
        studentId,
        assignmentId,
        code,
        hypothesis,
      });
      navigate("/hints", {
        state: { hypothesis, result, code, assignmentId, studentId },
      });
    } catch (err) {
      if (err instanceof CooldownError) {
        // Build initial cooldown state and start a live ticker
        const buildState = () => ({
          tier: err.tier,
          availableAt: err.availableAt,
          timeRemaining: err.timeRemaining(),
          localTime: err.availableAtLocal(),
        });
        setCooldown(buildState());
        cooldownInterval.current = setInterval(() => {
          if (err.availableAt <= Date.now()) {
            clearInterval(cooldownInterval.current);
            setCooldown(null);
          } else {
            setCooldown(buildState());
          }
        }, 1000);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [code, hypothesis, studentId, assignmentId, navigate]);

  // Determine timeline phase
  const phase = currentTier === 0 ? 0 : currentTier >= 3 ? 3 : currentTier;

  return (
    <>
      <Header />
      <div className="page">
        {/* Timeline */}
        <div className="timeline-section">
          <div className="timeline-label">Idea-to-Delivery Timeline</div>
          <div className="timeline-sub">Sprint in Active</div>
          <div className="timeline-bar">
            <div className={`timeline-segment ${phase >= 1 ? "active" : ""}`} />
            <div className={`timeline-segment ${phase >= 2 ? "active" : phase === 1 ? "partial" : ""}`} />
            <div className={`timeline-segment ${phase >= 3 ? "active" : ""}`} />
          </div>
          <div className="timeline-labels">
            <span>Design Phase</span>
            <span>Core Logic Development</span>
            <span>Deployment</span>
          </div>
        </div>

        {/* Code Editor Card */}
        <div className="code-card">
          <div className="code-card-header">
            <div className="code-filename">
              <span className="dot" />
              {assignments.find((a) => a.id === assignmentId)?.name || "main.py"}
            </div>
            <span className="code-lang-badge">PYTHON 3.0</span>
          </div>
          <CodeMirror
            value={code}
            height="180px"
            theme={oneDark}
            extensions={[python()]}
            onChange={(val) => setCode(val)}
            placeholder="Paste your code here..."
            basicSetup={{ lineNumbers: true, foldGutter: false }}
          />
          <div className="code-caption">A list of snippet</div>
        </div>

        {/* Hint Status */}
        <div className="hint-status-card">
          <div className="hint-status-title">Hint Status</div>
          <div className="hint-status-row">
            <div className="status-dot green" />
            <div>
              <div className="status-label">Current Strategy</div>
              <div className="status-value">{TIER_LABELS[currentTier]}</div>
            </div>
          </div>
          <div className="hint-status-row">
            <div className="status-dot orange" />
            <div>
              <div className="status-label">Evaluation</div>
              <div className="status-value">{EVAL_LABELS[currentTier]}</div>
            </div>
          </div>
        </div>

        {/* Scholar's Gate */}
        <div className="scholars-gate">
          <div className="gate-title">The Scholar's Gate</div>
          <div className="gate-subtitle">
            To unlock the next level of guidance, articulate your understanding
            of the current bottleneck.
          </div>
          <div className="gate-input-label">Hypothesis</div>
          <textarea
            className="gate-textarea"
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="I think the issue might be..."
            rows={3}
          />
          {error && <p className="error-msg">{error}</p>}
          {cooldown && (
            <div className="cooldown-banner">
              <div className="cooldown-icon">⏳</div>
              <div className="cooldown-body">
                <div className="cooldown-title">Tier {cooldown.tier} on cooldown</div>
                <div className="cooldown-timer">{cooldown.timeRemaining}</div>
                <div className="cooldown-sub">Unlocks at {cooldown.localTime} · Keep refining your code</div>
              </div>
            </div>
          )}
          <button
            className="gate-btn"
            onClick={handleGetHint}
            disabled={loading}
          >
            {loading ? (
              <>Generating<span className="loading-dot">...</span></>
            ) : (
              <>Get Hint &#x26A1;</>
            )}
          </button>
        </div>

        <div className="section-label">Engineering Mentor</div>
      </div>
    </>
  );
}

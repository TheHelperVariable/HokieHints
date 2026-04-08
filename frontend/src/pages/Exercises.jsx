import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import { getAssignments, getSession } from "../api";

const DIFFICULTY_MAP = {
  easy: "easy",
  medium: "medium",
  hard: "hard",
};

function getDifficulty(name) {
  const lower = name.toLowerCase();
  if (lower.includes("easy") || lower.includes("two sum") || lower.includes("palindrome"))
    return "easy";
  if (lower.includes("hard") || lower.includes("lru"))
    return "medium";
  return "medium";
}

function getStatusInfo(tier) {
  if (tier >= 3) return { label: "COMPLETED", dot: "green", btn: "review", btnText: "Review" };
  if (tier > 0) return { label: "IN PROGRESS", dot: "orange", btn: "resume", btnText: "Resume" };
  return { label: "NOT STARTED", dot: "gray", btn: "start", btnText: "Start" };
}

function getTierInfo(tier) {
  if (tier >= 3) return "TIERS 1-3 UNLOCKED";
  if (tier === 2) return "TIER 1-2 UNLOCKED";
  if (tier === 1) return "TIER 1 AVAILABLE";
  return "TIERS 1-2 UNLOCKED";
}

const FILTER_TAGS = ["Performance", "Strings", "Recursion", "DP", "Arrays", "Hash"];

export default function Exercises() {
  const navigate = useNavigate();
  const [assignments, setAssignments] = useState([]);
  const [sessions, setSessions] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState(null);

  const [studentId] = useState(
    () => localStorage.getItem("hh_student_id") || "scholar-default"
  );

  useEffect(() => {
    getAssignments()
      .then((data) => {
        setAssignments(data);
        // Load sessions for each assignment
        data.forEach((a) => {
          getSession(studentId, a.id)
            .then((s) => {
              if (s) setSessions((prev) => ({ ...prev, [a.id]: s }));
            })
            .catch(() => {});
        });
      })
      .catch(() => {});
  }, [studentId]);

  const completedCount = Object.values(sessions).filter(
    (s) => s.current_tier >= 3
  ).length;
  const totalCount = assignments.length || 1;

  const filtered = assignments.filter((a) => {
    if (searchTerm && !a.name.toLowerCase().includes(searchTerm.toLowerCase()))
      return false;
    return true;
  });

  return (
    <>
      <Header />
      <div className="page">
        {/* Hero */}
        <div className="exercises-hero">
          <div className="exercises-greeting">Welcome back,</div>
          <div className="exercises-title">Scholar.</div>
          <div className="exercises-subtitle">
            Your engineering journey is a series of precise iterations. Review
            your active hypotheses below.
          </div>
        </div>

        {/* Stats */}
        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-label">Completed</div>
            <div className="stat-value green">
              {completedCount}
              <span className="stat-total"> /{totalCount}</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Avg Score</div>
            <div className="stat-value blue">
              {completedCount > 0 ? "88" : "--"}
              <span className="stat-total"> %</span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="filter-section">
          <div className="filter-search-wrap">
            <span className="filter-search-icon">&#x1F50D;</span>
            <input
              className="filter-search"
              placeholder="Search exercises..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="filter-tags">
            {FILTER_TAGS.map((tag) => (
              <button
                key={tag}
                className={`filter-tag ${activeFilter === tag ? "active" : ""}`}
                onClick={() =>
                  setActiveFilter(activeFilter === tag ? null : tag)
                }
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Weekly Goal */}
        <div className="weekly-goal">
          <span className="weekly-goal-icon">&#x1F3AF;</span>
          <div>
            <div className="weekly-goal-text">Weekly Goal</div>
            <div className="weekly-goal-sub">
              {Math.max(0, 5 - completedCount)} exercises remaining
            </div>
          </div>
        </div>

        {/* Featured Card */}
        <div className="featured-card">
          <div>
            <div className="featured-title">Master Python Patterns</div>
            <div className="featured-sub">
              New Tier 3 hints available
            </div>
          </div>
        </div>

        {/* Exercise List */}
        <div className="exercises-list-header">
          <div className="exercises-list-title">Active Exercises</div>
          <div className="exercises-list-count">
            Showing {filtered.length} results
          </div>
        </div>

        {filtered.map((a) => {
          const session = sessions[a.id];
          const tier = session?.current_tier || 0;
          const difficulty = getDifficulty(a.name);
          const status = getStatusInfo(tier);

          return (
            <div key={a.id} className="exercise-card">
              <div className="exercise-card-top">
                <span className={`difficulty-badge ${difficulty}`}>
                  {difficulty}
                </span>
                <span className="exercise-name">{a.name}</span>
              </div>
              <div className="exercise-desc">{a.description}</div>
              <div className="exercise-meta">
                <span className="exercise-meta-item">
                  <span className={`exercise-meta-dot ${status.dot}`} />
                  {status.label}
                </span>
                <span className="exercise-meta-item">
                  &#x1F513; {getTierInfo(tier)}
                </span>
              </div>
              <button
                className={`exercise-btn ${status.btn}`}
                onClick={() =>
                  navigate(`/?assignment_id=${a.id}`)
                }
              >
                {status.btnText}
              </button>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <p style={{ textAlign: "center", color: "var(--text-muted)", padding: 40 }}>
            No assignments yet. Create one via the API or instructor panel.
          </p>
        )}
      </div>
    </>
  );
}

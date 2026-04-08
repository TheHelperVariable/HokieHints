const TIER_LABELS = {
  1: "Vague Hint",
  2: "Clear Hint",
  3: "Very Specific Hint",
};

const TIER_COLORS = {
  1: "#6366f1",
  2: "#f59e0b",
  3: "#ef4444",
};

export default function HintThread({ interactions }) {
  if (!interactions || interactions.length === 0) {
    return (
      <div className="hint-thread-empty">
        <p>No hints yet. Paste your code, write your hypothesis, and request a hint.</p>
      </div>
    );
  }

  return (
    <div className="hint-thread">
      {interactions.map((interaction, idx) => (
        <div key={idx} className="hint-card" style={{ borderLeftColor: TIER_COLORS[interaction.tier] }}>
          <div className="hint-card-header">
            <span className="tier-label" style={{ color: TIER_COLORS[interaction.tier] }}>
              {TIER_LABELS[interaction.tier]}
            </span>
          </div>
          <div className="hint-hypothesis">
            <strong>Your hypothesis:</strong> {interaction.hypothesis}
          </div>
          <div className="hint-body">{interaction.hint}</div>
        </div>
      ))}
    </div>
  );
}

export default function TierIndicator({ currentTier }) {
  const tiers = [1, 2, 3];
  return (
    <div className="tier-indicator">
      {tiers.map((t) => (
        <span
          key={t}
          className={`tier-dot ${t <= currentTier ? "filled" : ""} ${t === currentTier ? "current" : ""}`}
          title={`Tier ${t}${t <= currentTier ? " (used)" : ""}`}
        >
          ●
        </span>
      ))}
    </div>
  );
}

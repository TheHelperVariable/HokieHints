import { useEffect, useState } from "react";

export default function CooldownTimer({ availableAt, onReady }) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!availableAt) {
      setRemaining(0);
      return;
    }

    const target = new Date(availableAt).getTime();

    const tick = () => {
      const diff = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      setRemaining(diff);
      if (diff <= 0 && onReady) onReady();
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [availableAt, onReady]);

  if (remaining <= 0) return null;

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <div className="cooldown-timer">
      Next tier available in {mins}:{secs.toString().padStart(2, "0")}
    </div>
  );
}

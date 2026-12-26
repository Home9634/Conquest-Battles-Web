import { useEffect, useState } from 'react';

export function Countdown({ deadlineAt }: { deadlineAt: number | null }) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!deadlineAt) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1000)));
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [deadlineAt]);

  if (!deadlineAt) return null;
  return <span className="font-mono">{secondsLeft}s</span>;
}
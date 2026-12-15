import { useEffect, useState } from "react";

const readDay = () => new Date().toISOString().slice(0, 10);

export function useUtcDay() {
  const [day, setDay] = useState(readDay);
  useEffect(() => {
    const refresh = () => setDay(readDay());
    const midnight = Date.parse(day + "T00:00:00Z") + 86400000;
    const timer = window.setTimeout(
      refresh,
      Math.max(0, midnight - Date.now() + 1),
    );
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [day]);
  return day;
}

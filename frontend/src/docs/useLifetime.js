// "Is the dialog still open?" guard + timers that closing the dialog cancels.
import { useEffect, useRef } from "react";

export function useLifetime() {
  const mounted = useRef(false);
  const timers = useRef(new Set());
  useEffect(() => {
    mounted.current = true;
    const t = timers.current;
    return () => {
      mounted.current = false;
      t.forEach(clearTimeout);
      t.clear();
    };
  }, []);
  const later = (fn, ms) => {
    const h = setTimeout(() => {
      timers.current.delete(h);
      fn();
    }, ms);
    timers.current.add(h);
  };
  return { mounted, later };
}

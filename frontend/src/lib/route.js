// Two pages: the home page ("/") and the map ("/#map"). A hash keeps it a static single page (no server routes) and
// lets the browser's Back button return to the home page.
import { useEffect, useState } from "react";

export const MAP_HASH = "#map";

export const isMapPage = () => typeof location !== "undefined" && location.hash === MAP_HASH;

export function openMapPage() {
  if (!isMapPage()) location.hash = MAP_HASH;
}

export function openHomePage() {
  if (isMapPage()) location.hash = "";
}

/** true while the map page is shown */
export function useMapPage() {
  const [on, setOn] = useState(isMapPage);
  useEffect(() => {
    const sync = () => setOn(isMapPage());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return on;
}

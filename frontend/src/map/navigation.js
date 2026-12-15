// Jump to a plot: fly the map there and open the plot panel.
import { DS } from "../lib/dataSource.js";
import { openMapPage } from "../lib/route.js";
import { useStore } from "../store/useStore.js";

export const PLOT_ZOOM = 17.5;

/** fly to a ParcelInfo and select it */
export function showParcel(p) {
  const [lat, lng] = p.centroid; // the API gives the centroid as [lat, lng]
  const s = useStore.getState();
  s.mapApi?.flyTo({ center: [lng, lat], zoom: PLOT_ZOOM });
  s.selectParcel(p, lng, lat);
  openMapPage(); // a plot found from Tools on the home page is shown on the map
}

/**
 * Find a survey in a village (search box, adjoining-survey links) and show it.
 * @returns the ParcelInfo, or null when it is not found or the map server cannot be reached (the hint says which)
 */
export async function goTo(village, survey) {
  const s = useStore.getState();
  let p;
  try {
    p = await DS.findParcel(village, survey);
  } catch {
    s.setHint("The map server is not responding. Try again.");
    return null;
  }
  if (!p) {
    s.setHint(`Survey ${survey} is not in this village.`);
    return null;
  }
  showParcel(p);
  return p;
}

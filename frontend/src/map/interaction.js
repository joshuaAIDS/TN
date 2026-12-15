// Map pointer handling that does not need MapLibre itself, so it can be tested on its own.
import { DS } from "../lib/dataSource.js";
import { isAbort } from "../lib/api.js";
import { useStore } from "../store/useStore.js";

/** call fn with the latest arguments at most once per animation frame */
export function perFrame(fn, raf = requestAnimationFrame, caf = cancelAnimationFrame) {
  let id = 0,
    args = null;
  const run = (...a) => {
    args = a;
    if (!id)
      id = raf(() => {
        id = 0;
        fn(...args);
      });
  };
  run.cancel = () => {
    if (id) caf(id);
    id = 0;
  };
  return run;
}

/** the parcel under a click; a newer click cancels the older request so a slow answer cannot select the wrong plot */
export function createPicker(getParcelAt = DS.getParcelAt) {
  let ctl = null;
  const pick = async (lng, lat) => {
    ctl?.abort();
    const mine = (ctl = new AbortController());
    const s = () => useStore.getState();
    try {
      const p = await getParcelAt(lng, lat, { signal: mine.signal });
      if (mine.signal.aborted) return;
      if (p) s().selectParcel(p, lng, lat);
      else s().clearParcel();
    } catch (err) {
      if (!mine.signal.aborted && !isAbort(err)) s().setStatus(`This plot could not be loaded: ${err.message}`);
    }
  };
  pick.cancel = () => ctl?.abort();
  return pick;
}

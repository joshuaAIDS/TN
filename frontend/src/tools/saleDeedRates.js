// The sale-deed rates the fetcher is configured with (STAMP_DUTY_PCT / REG_FEE_PCT), so the Tools calculator and
// the land report's guideline value always use the same numbers. Falls back to data/saleDeed.json when the
// fetcher cannot be reached; `live` says which one is shown.
import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { AP_SALE_DEED } from "../lib/stateConfig.js";
import { SALE_DEED } from "./stampDuty.js";

export const RATES_URL = "/api/docs/guideline/rates";
const FALLBACK = { ...SALE_DEED, live: false };
const AP_FALLBACK = { ...AP_SALE_DEED, live: false };
const fallbackFor = (state) => (state === "AP" ? AP_FALLBACK : FALLBACK);

let cached = null; // one request per page load (or per state key)

/** server answer -> {stampDutyPct, registrationFeePct, checked, source, live}; null when unusable */
export function ratesFrom(j) {
  const sd = Number(j?.stamp_duty_pct);
  const rf = Number(j?.reg_fee_pct);
  const ok = (x) => Number.isFinite(x) && x >= 0 && x <= 100;
  if (!ok(sd) || !ok(rf)) return null;
  return {
    stampDutyPct: sd,
    registrationFeePct: rf,
    checked: j.checked || SALE_DEED.checked,
    source: j.source || SALE_DEED.source,
    live: true,
  };
}

export function loadSaleDeedRates(state = "") {
  const key = state === "AP" ? "AP" : "TN";
  const fb = fallbackFor(key);
  if (!cached || cached.key !== key) {
    const url = key === "AP" ? `${RATES_URL}?state=AP` : RATES_URL;
    cached = {
      key,
      promise: api(url)
        .then((j) => ratesFrom(j) || fb)
        .catch(() => {
          if (cached?.key === key) cached = null; // try again next time the calculator opens
          return fb;
        }),
    };
  }
  return cached.promise;
}

/** for tests */
export const resetSaleDeedRates = () => {
  cached = null;
};

export function useSaleDeedRates(state = "") {
  const fb = fallbackFor(state === "AP" ? "AP" : "TN");
  const [rates, setRates] = useState(fb);
  useEffect(() => {
    setRates(fb);
    let on = true;
    loadSaleDeedRates(state).then((r) => on && r !== fb && setRates(r));
    return () => {
      on = false;
    };
  }, [state]);
  return rates;
}

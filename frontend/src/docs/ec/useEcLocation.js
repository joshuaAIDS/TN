// Zone / district / SRO / village lists of the EC form, the "which office is this village in" lookup and the
// handlers that keep the dependent selects in step.
import { useState } from "react";
import { api, enc } from "../../lib/api.js";
import { toList, pick } from "../../lib/names.js";
import { checkFetcher, hierarchy, picked } from "../shared.jsx";
import { guessHierarchy, rankMatches, resolveCodes } from "../ecLogic.js";

const idx = (list, o) => (o && list.includes(o) ? String(list.indexOf(o)) : "");

export function useEcLocation({ p, st, mounted }) {
  const [H, setH] = useState([]);
  const [sel, setSel] = useState({ z: "", d: "", s: "", v: "" });
  const [auto, setAuto] = useState({ z: false, d: false, s: false, v: false });
  const [villages, setVillages] = useState([]);
  const [hint, setHint] = useState({ kind: "default" });
  const [alts, setAlts] = useState([]);

  const dists = picked(H, sel.z)?.children || [];
  const sros = picked(dists, sel.d)?.children || [];
  const pz = picked(H, sel.z),
    pd = picked(dists, sel.d),
    ps = picked(sros, sel.s),
    pv = picked(villages, sel.v);

  // village list of the chosen SRO
  const loadVillages = async (z, d, sr, wantCode, wantName) => {
    setVillages([]);
    setSel((x) => ({ ...x, v: "" }));
    setAuto((a) => ({ ...a, v: false }));
    if (!z || !d || !sr) return null;
    st.busy("Loading villages for this SRO (first time opens the portal, ~30 s)…");
    try {
      const list = toList(
        await api(`/api/docs/ec/villages?zone=${enc(z.value)}&district=${enc(d.value)}&sro=${enc(sr.value)}`),
      );
      if (!mounted.current) return null;
      const hit = pick(list, wantCode, wantName ?? p.village);
      setVillages(list);
      setSel((x) => ({ ...x, v: idx(list, hit) }));
      setAuto((a) => ({ ...a, v: !!hit }));
      st.clear();
      return hit;
    } catch (e) {
      if (mounted.current) st.err(e.message);
      return null;
    }
  };

  // select zone/district/SRO/village by fetcher codes (used by the village->SRO lookup)
  const selectCodes = async (m, Hl) => {
    const { z, d, s: sr } = resolveCodes(Hl, m);
    const D = z?.children || [],
      S = d?.children || [];
    setSel((x) => ({ ...x, z: idx(Hl, z), d: idx(D, d), s: idx(S, sr) }));
    setAuto((a) => ({ ...a, z: !!z, d: !!d, s: !!sr }));
    const v = await loadVillages(z, d, sr, m.village_code, m.village);
    return { z, d, s: sr, v };
  };

  // on open: find the registration office and fill the lists. Resolves {found, picks} (picks = the chosen items).
  const locate = async () => {
    let found = null,
      picks = null;
    try {
      st.busy("Finding the registration office for this village…");
      await checkFetcher();
      const Hl = await hierarchy("ec");
      if (!mounted.current) return { found, picks };
      setH(Hl);
      try {
        const r = await api(`/api/docs/ec/find-village?name=${enc(p.village)}&district_hint=${enc(p.district)}`);
        const rk = rankMatches(r.matches);
        found = rk.found;
        if (rk.alts.length) setAlts(rk.alts);
      } catch {
        /* older fetcher without /find-village: fall back to name guessing */
      }
      if (!mounted.current) return { found, picks };
      st.clear();
      if (found) {
        setHint({ kind: "found", found });
        picks = await selectCodes(found, Hl);
      } else {
        const g = guessHierarchy(Hl, p);
        const D = g.zone?.children || [],
          S = g.dist?.children || [];
        setSel((x) => ({ ...x, z: idx(Hl, g.zone), d: idx(D, g.dist), s: idx(S, g.sro) }));
        setAuto((a) => ({ ...a, z: !!g.zone, d: !!g.dist, s: !!g.sro }));
        setHint({ kind: "nomatch" });
        await loadVillages(g.zone, g.dist, g.sro, null, p.village);
      }
    } catch (e) {
      if (mounted.current) st.err(e.message);
    }
    return { found, picks };
  };

  const onZone = (v) => {
    setSel({ z: v, d: "", s: "", v: "" });
    setAuto((a) => ({ ...a, d: false, s: false, v: false }));
    setVillages([]);
  };
  const onDistrict = (v) => {
    setSel((x) => ({ ...x, d: v, s: "", v: "" }));
    setAuto((a) => ({ ...a, s: false, v: false }));
    setVillages([]);
  };
  const onSro = (v) => {
    setSel((x) => ({ ...x, s: v }));
    loadVillages(pz, pd, picked(sros, v), null, p.village);
  };
  const onVillage = (v) => setSel((x) => ({ ...x, v }));

  return {
    H,
    sel,
    auto,
    villages,
    hint,
    alts,
    dists,
    sros,
    chosen: { z: pz, d: pd, s: ps, v: pv },
    locate,
    selectCodes,
    onZone,
    onDistrict,
    onSro,
    onVillage,
  };
}

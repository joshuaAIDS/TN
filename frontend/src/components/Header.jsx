// Masthead: logo, demo tag, "Go to district", village and survey search, Upload EC / Patta.
import { useEffect, useRef, useState } from "react";
import { DS } from "../lib/dataSource.js";
import { isAP, isMultiState } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { goTo } from "../map/navigation.js";
import SurveyNotice from "./SurveyNotice.jsx";
import { splitSurvey } from "./surveyNotice.js";
import { rememberSub } from "../lib/subdiv.js";
import { openHomePage } from "../lib/route.js";

const goHome = (e) => {
  e.preventDefault();
  openHomePage();
};

const SEARCH_DELAY_MS = 200;
const MIN_QUERY = 2;
const VILLAGE_ZOOM = 15.5;

function DistrictSelect() {
  const districts = useStore((s) => s.meta?.districts);
  const ds = districts || [];
  const hasStates = ds.some((d) => d.state);
  const groups = hasStates
    ? [
        ["Tamil Nadu", ds.map((d, i) => [d, i]).filter(([d]) => d.state !== "AP")],
        ["Andhra Pradesh", ds.map((d, i) => [d, i]).filter(([d]) => d.state === "AP")],
      ].filter(([, list]) => list.length)
    : null;
  return (
    <select
      id="dSel"
      aria-label="Go to district"
      value=""
      onChange={(e) => {
        const d = ds[e.target.value];
        if (d)
          useStore.getState().mapApi?.fitBounds(
            [
              [d.bbox[0], d.bbox[1]],
              [d.bbox[2], d.bbox[3]],
            ],
            { padding: 30 },
          );
      }}
    >
      <option value="">Go to district…</option>
      {groups
        ? groups.map(([label, list]) => (
            <optgroup key={label} label={`${label} (${list.length})`}>
              {list.map(([d, i]) => (
                <option key={d.code ?? i} value={i}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          ))
        : ds.map((d, i) => (
            <option key={d.code ?? i} value={i}>
              {d.name}
            </option>
          ))}
    </select>
  );
}

function VillageList({ list, onChoose }) {
  if (!list) return null;
  return (
    <div id="vList">
      {list.length ? (
        list.map((v) => (
          <button type="button" key={v.code} onClick={() => onChoose(v)}>
            {v.name}{" "}
            <small>
              · {v.taluk}
              {v.district ? ", " + v.district : ""}
              {v.state ? " (" + v.state + ")" : ""} · LGD {v.code}
            </small>
          </button>
        ))
      ) : (
        <div className="none">
          <small>No village found</small>
        </div>
      )}
    </div>
  );
}

function VillageSearch() {
  const [text, setText] = useState("");
  const [survey, setSurvey] = useState("");
  const [list, setList] = useState(null); // null = closed
  const [sel, setSel] = useState(null); // chosen village code
  const [parentHit, setParentHit] = useState(null); // ParcelInfo found by its parent survey
  const shownId = useStore((s) => s.parcel?.id);
  const timer = useRef(null);
  const surveyRef = useRef(null);
  const seq = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onInput = (e) => {
    const v = e.target.value;
    setText(v);
    setSel(null);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const q = v.trim();
      const id = ++seq.current;
      if (q.length < MIN_QUERY) return setList(null);
      try {
        const res = await DS.searchVillages(q);
        if (id === seq.current) setList(res);
      } catch {
        if (id === seq.current) setList(null);
      }
    }, SEARCH_DELAY_MS);
  };
  const choose = (v) => {
    setSel(v.code);
    setText(v.name);
    setList(null);
    useStore.getState().mapApi?.flyTo({ center: [+v.lng, +v.lat], zoom: VILLAGE_ZOOM });
    surveyRef.current?.focus();
  };
  const submit = async (ev) => {
    ev.preventDefault();
    if (!sel) return useStore.getState().setHint("Choose a village from the list first.");
    if (!survey.trim()) return;
    setParentHit(null);
    const p = await goTo(sel, survey.trim());
    if (p?.match !== "parent") return;
    rememberSub(p, splitSurvey(p.requested).sub);
    setParentHit(p);
  };

  return (
    <form
      className="search"
      id="searchForm"
      autoComplete="off"
      onSubmit={submit}
      onKeyDown={(e) => e.key === "Escape" && setList(null)}
    >
      <input
        id="qVillage"
        placeholder="Village"
        aria-label="Village"
        style={{ width: 250 }}
        value={text}
        onChange={onInput}
      />
      <VillageList list={list} onChoose={choose} />
      <input
        id="qSurvey"
        ref={surveyRef}
        placeholder="Survey number"
        aria-label="Survey number"
        style={{ width: 120 }}
        value={survey}
        onChange={(e) => setSurvey(e.target.value)}
      />
      <button type="submit">Find</button>
      {parentHit && parentHit.id === shownId && (
        <SurveyNotice parcel={parentHit} onClose={() => setParentHit(null)} />
      )}
    </form>
  );
}

function DemoTag() {
  const districts = useStore((s) => s.meta?.districts);
  const ds = districts || [];
  const where = ds.length > 3 ? `${ds.length} districts` : ds.map((d) => d.name).join(", ");
  return (
    <span className="tag" id="dTag">
      {where ? `Demo · ${where}` : "Demo"}
    </span>
  );
}

/** Keep --header-h equal to the header's height: on phones the header wraps to several rows and the map starts
 * below it (a fixed top let the map cover the header's last buttons). */
function useHeaderHeight(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const set = () => document.documentElement.style.setProperty("--header-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
}

export default function Header() {
  const ref = useRef(null);
  const meta = useStore((s) => s.meta);
  const ap = isAP(meta);
  const multi = isMultiState(meta);
  useHeaderHeight(ref);
  return (
    <header ref={ref}>
      <h1>
        <a href="#" className="hd-home" id="hdHome" title="Home page" onClick={goHome}>
          Plot<span>Choice</span>
        </a>
      </h1>
      <DemoTag />
      <DistrictSelect />
      <VillageSearch />
      <button
        type="button"
        className="hd-up hd-tools"
        id="hdTools"
        title="Calculators, unit converters, SRO and owner lookup, glossary"
        onClick={() => useStore.getState().openDialog("tools", {})}
      >
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h10" />
        </svg>
        Tools
      </button>
      <button
        type="button"
        className="hd-up"
        id="hdUpload"
        title={
          multi
            ? "Upload an EC, Patta, 1-B or Adangal PDF to find the plot and prepare the report"
            : ap
              ? "Upload an EC, 1-B or Adangal PDF to find the plot and prepare the report"
              : "Upload an EC or Patta to find the plot and prepare the report"
        }
        onClick={() => useStore.getState().openDialog("upload", { fromHeader: true })}
      >
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 16V4M6 9l6-6 6 6M5 20h14" />
        </svg>
        {multi ? "Upload EC / Patta / 1-B" : ap ? "Upload EC / 1-B" : "Upload EC / Patta"}
      </button>
    </header>
  );
}

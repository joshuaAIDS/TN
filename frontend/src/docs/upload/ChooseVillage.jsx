// The plot could not be matched with confidence: the person chooses the village and can correct the survey.
import { useEffect, useRef, useState } from "react";
import { DS } from "../../lib/dataSource.js";
import { isAP, isMultiState } from "../../lib/stateConfig.js";
import { useStore } from "../../store/useStore.js";
import { findAndShow } from "../uploadLogic.js";

export default function ChooseVillage({ find, st, mounted, onDocOnly, onFound, onPlot }) {
  const meta = useStore((s) => s.meta);
  const ap = isAP(meta);
  const multi = isMultiState(meta);
  const { doc, candidates, r } = find;
  const [list, setList] = useState(candidates);
  const [empty, setEmpty] = useState(""); // text of the placeholder option when the list is empty
  const [code, setCode] = useState(candidates[0]?.code ?? "");
  const [q, setQ] = useState("");
  const [sv, setSv] = useState(doc.survey);
  const qt = useRef(null);
  useEffect(() => () => clearTimeout(qt.current), []);

  const onQ = (value) => {
    setQ(value);
    clearTimeout(qt.current);
    qt.current = setTimeout(async () => {
      const t = value.trim();
      if (t.length < 2) return;
      let l = [];
      try {
        l = await DS.searchVillages(t);
      } catch {
        l = [];
      }
      if (!mounted.current) return;
      setList(l);
      setCode(l[0]?.code ?? "");
      setEmpty(`No village matches “${t}”`);
    }, 250);
  };

  const locate = async () => {
    const s = sv.trim();
    if (!code) return st.err("Search and pick a village first.");
    if (!s) return st.err("Enter the survey number.");
    st.busy("Finding the plot…");
    const parcel = await findAndShow(code, s);
    if (!mounted.current) return;
    st.clear();
    if (!parcel)
      return st.err(
        ap
          ? `Survey ${s} is not in that village.`
          : `Survey ${s} is not in that village. In Chennai city the map's survey number is the block number.`,
      );
    onPlot(parcel);
    onFound(parcel);
  };

  return (
    <>
      <div className="rprun">
        <b>Which plot is this?</b> The document says village “{doc.village || "not found"}”, survey “
        {doc.survey || "not found"}”.{" "}
        {candidates.length ? (
          "Check the village and survey number below."
        ) : (
          <>
            No village called “{doc.village || "?"}” was found on the map. The village in an EC is the{" "}
            <i>registration</i> village, which can differ from the map's revenue village
            {ap || multi
              ? ""
              : ", and Chennai city villages are listed by taluk and number (for example “Velachery · village 089”)"}
            . Search for the village or {ap ? "mandal" : multi ? "taluk / mandal" : "taluk"} below, or make the report
            from the document only.
          </>
        )}
      </div>
      <div className="drow">
        <label style={{ flex: 2 }}>
          Search village or {ap ? "mandal" : multi ? "taluk / mandal" : "taluk"}
          <input
            id="uQ"
            placeholder={
              multi
                ? "For example Velachery, Guntur, Tenali"
                : ap
                  ? "For example Guntur, Tenali, Rajahmundry"
                  : "For example Velachery, Mylapore, Alandur"
            }
            value={q}
            onChange={(e) => onQ(e.target.value)}
          />
        </label>
      </div>
      <div className="drow">
        <label style={{ flex: 2 }}>
          Village
          <select id="uVil" value={code} onChange={(e) => setCode(e.target.value)}>
            {list.length ? (
              list.map((v) => (
                <option key={v.code} value={v.code}>
                  {v.name} · {v.taluk || ""}
                  {v.district ? ", " + v.district : ""}
                </option>
              ))
            ) : (
              <option value="">{empty || "Type above to search"}</option>
            )}
          </select>
        </label>
        <label style={{ flex: 1 }}>
          Survey number
          <input id="uSv" value={sv} onChange={(e) => setSv(e.target.value)} />
        </label>
        <button type="button" className="dbtn" id="uLoc" onClick={locate}>
          Find plot
        </button>
      </div>
      <div className="ecbtns">
        <button type="button" className="dbtn link" id="uDocOnly" onClick={onDocOnly}>
          {r.kind === "patta" && !ap && !multi
            ? "Fetch the EC and prepare the report (without the map)"
            : "Prepare the report from the document only"}
        </button>
      </div>
    </>
  );
}

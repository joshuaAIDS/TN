// The dialog's input values (kept in a ref too, for the async flows) and the native "change" semantics of the
// survey / sub-division / patta inputs: fires on blur or Enter when edited.
import { useRef, useState } from "react";
import { subFor } from "../shared.jsx";
import { readMobile } from "./savedMobile.js";

export function useEserviceInputs(p, onCommit) {
  const [vals, setVals] = useState(() => ({
    by: "survey",
    survey: p?.survey_no == null ? "" : String(p.survey_no),
    sub: subFor(p),
    patta: "",
    mobile: readMobile(),
    otp: "",
  }));
  const vref = useRef(vals); // always-current input values for the async flows
  const setV = (k, v) => {
    vref.current = { ...vref.current, [k]: v };
    setVals(vref.current);
  };
  const lastCommit = useRef({}); // value an input had when it was last "changed" (native change event)

  const commit = (name) => {
    const cur = vref.current[name];
    if (cur === (lastCommit.current[name] ?? "")) return;
    lastCommit.current[name] = cur;
    onCommit();
  };
  const changeProps = (name, extra = {}) => ({
    value: vals[name],
    onFocus: () => (lastCommit.current[name] = vref.current[name]),
    onChange: (e) => setV(name, e.target.value),
    onBlur: () => commit(name),
    onKeyDown: (e) => e.key === "Enter" && commit(name),
    ...extra,
  });

  return { vals, vref, setV, changeProps };
}

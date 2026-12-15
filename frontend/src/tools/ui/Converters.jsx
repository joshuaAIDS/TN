// Area, length and land price converters.
import { useState } from "react";
import { AREA_UNITS, LENGTH_UNITS, convertAll, convertPrice, fmtNum, parseAmount, totalPrice } from "../units.js";
import { fmtIN } from "../../lib/format.js";

function UnitSelect({ id, units, value, onChange, label }) {
  return (
    <label htmlFor={id}>
      {label}
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ConvertTable({ units, from, amount, idPrefix }) {
  const rows = convertAll(amount, from, units).filter((r) => r.unit.id !== from);
  const notes = units.filter((u) => u.note);
  return (
    <>
      <table className="dtab tl-res" id={`${idPrefix}Res`}>
        <tbody>
          {rows.map(({ unit, value }) => (
            <tr key={unit.id} data-unit={unit.id}>
              <th>{unit.label}</th>
              <td>
                {fmtNum(value)} {unit.short}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {notes.map((u) => (
        <div className="dhint" key={u.id}>
          {u.note}
        </div>
      ))}
    </>
  );
}

function Converter({ units, kind, defaultFrom, idPrefix }) {
  const [text, setText] = useState("1");
  const [from, setFrom] = useState(defaultFrom);
  const amount = parseAmount(text);
  return (
    <>
      <div className="tl-row">
        <label htmlFor={`${idPrefix}Amt`}>
          {kind}
          <input
            id={`${idPrefix}Amt`}
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
          />
        </label>
        <UnitSelect id={`${idPrefix}From`} units={units} value={from} onChange={setFrom} label="Unit" />
      </div>
      {amount === null ? (
        <div className="dhint">Enter a number.</div>
      ) : (
        <ConvertTable units={units} from={from} amount={amount} idPrefix={idPrefix} />
      )}
    </>
  );
}

export function AreaConverter() {
  return (
    <>
      <Converter units={AREA_UNITS} kind="Area" defaultFrom="cent" idPrefix="area" />
      <div className="dhint">
        1 acre = 100 cents = 43,560 sq ft · 1 cent = 435.6 sq ft · 1 ground = 2,400 sq ft · 1 hectare = 100 ares.
        Patta and A-Register extents are in hectares and ares.
      </div>
    </>
  );
}

export function LengthConverter() {
  return (
    <>
      <Converter units={LENGTH_UNITS} kind="Length" defaultFrom="ft" idPrefix="len" />
      <div className="dhint">
        FMB sketches and old survey records use Gunter's chain: 1 chain = 100 links = 66 ft (20.1168 m).
      </div>
    </>
  );
}

export function PriceConverter() {
  const [priceText, setPriceText] = useState("");
  const [from, setFrom] = useState("sqft");
  const [areaText, setAreaText] = useState("");
  const [areaUnit, setAreaUnit] = useState("cent");
  const price = parseAmount(priceText);
  const area = parseAmount(areaText);
  const shown = ["sqft", "sqm", "cent", "ground", "acre", "hectare"].filter((u) => u !== from);
  return (
    <>
      <div className="tl-row">
        <label htmlFor="prAmt">
          Price (₹)
          <input id="prAmt" inputMode="decimal" placeholder="e.g. 4500" value={priceText} onChange={(e) => setPriceText(e.target.value)} autoFocus />
        </label>
        <UnitSelect id="prFrom" units={AREA_UNITS} value={from} onChange={setFrom} label="per" />
      </div>
      {price === null ? (
        <div className="dhint">Enter a price per unit, for example ₹4,500 per sq ft.</div>
      ) : (
        <table className="dtab tl-res" id="prRes">
          <tbody>
            {shown.map((id) => {
              const u = AREA_UNITS.find((x) => x.id === id);
              return (
                <tr key={id} data-unit={id}>
                  <th>per {u.label.toLowerCase()}</th>
                  <td>₹{fmtIN(convertPrice(price, from, id))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="tl-row">
        <label htmlFor="prArea">
          Plot area (optional)
          <input id="prArea" inputMode="decimal" placeholder="e.g. 5" value={areaText} onChange={(e) => setAreaText(e.target.value)} />
        </label>
        <UnitSelect id="prAreaUnit" units={AREA_UNITS} value={areaUnit} onChange={setAreaUnit} label="Unit" />
      </div>
      {price !== null && area !== null && (
        <div className="tl-total" id="prTotal">
          Total price: <b>₹{fmtIN(totalPrice(price, from, area, areaUnit))}</b>
        </div>
      )}
    </>
  );
}

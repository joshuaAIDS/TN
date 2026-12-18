// "Documents and checks": one tile per record to fetch, then one per map check. A record tile's colour comes from
// the plot's facts (docs/tiles.js); a check tile's from its check, with the status word printed under it.
import { plotIsAP } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { openReport } from "../report/openReport.js";
import { loanTile, aregTile, waqfTile, hrceTile, ecourtsTile } from "../docs/tiles.js";
import Tile from "./parts/Tile.jsx";

const open = (kind, props) => () => useStore.getState().openDialog(kind, props);

const AP_RECORDS = [
  [
    "actApEC",
    "IGRS AP EC",
    "Encumbrance search on registration.ec.ap.gov.in (captcha)",
    <>
      <path d="M5 3h14v18H5z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>,
    open("apPortal", { tab: "ec" }),
  ],
  [
    "actApRor",
    "1-B & Adangal",
    "Ownership (1-B / ROR), Adangal & FMB on Meebhoomi",
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4M10 12h5M10 16h5" />
    </>,
    open("apPortal", { tab: "meebhoomi" }),
  ],
  [
    "actApMV",
    "Market value & 22-A",
    "Market value & prohibited properties on IGRS AP",
    <path d="M7 4h10M7 9h10M9 4c5 0 5 10-1 10l7 6" />,
    open("apPortal", { tab: "mv" }),
  ],
  [
    "actApTemple",
    hrceTile,
    "Check temple & Section 22-A prohibited land records (registration.ap.gov.in)",
    <path d="M3 21h18M5 21V11l7-7 7 7v10M9 21v-5h6v5M12 4V2" />,
    open("hrce"),
  ],
  [
    "actCourts",
    ecourtsTile,
    "Court cases by party name in the district and mandal courts on eCourts (captcha)",
    <path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z" />,
    open("ecourts"),
  ],
];

/** [id, label or tile(F), title, icon, onClick] */
const RECORDS = [
  [
    "actTngis",
    "Patta + FMB (TNGIS)",
    "Patta, FMB, ULPIN and guideline value from your TNGIS GI Viewer login (no OTP)",
    <>
      <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" />
      <path d="M9 3v15M15 6v15" />
    </>,
    open("tngis"),
  ],
  [
    "actGV",
    "Guideline value",
    "Guideline value from TNREGINET (no captcha)",
    <path d="M7 4h10M7 9h10M9 4c5 0 5 10-1 10l7 6" />,
    open("guideline"),
  ],
  [
    "actPatta",
    "Patta / Chitta",
    "Patta / Chitta from eservices (OTP)",
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4M10 12h5M10 16h5" />
    </>,
    open("eservices", { kind: "patta" }),
  ],
  [
    "actFMB",
    "FMB sketch",
    "FMB sketch from eservices (OTP)",
    <>
      <path d="M4 16 16 4l4 4L8 20z" />
      <path d="M8 12l2 2M11 9l2 2M14 6l2 2" />
    </>,
    open("eservices", { kind: "fmb" }),
  ],
  [
    "actAReg",
    aregTile,
    "A-Register: private, government, temple or water-body land (OTP)",
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M4 9h16M9 9v10M12 13h5M12 16h5" />
    </>,
    open("eservices", { kind: "areg" }),
  ],
  [
    "actTslr",
    "TSLR (town)",
    "TSLR extract for town and city land, such as Chennai and municipalities (OTP)",
    <>
      <path d="M3 21h18M5 21V9l4-3v15M9 21V4h6v17M15 21V10h4v11" />
      <path d="M11 8h2M11 12h2M11 16h2" />
    </>,
    open("tslr"),
  ],
  [
    "actWaqf",
    waqfTile,
    "Tamil Nadu Waqf Board lands list (captcha)",
    <path d="M4 21h16M6 21V11a6 6 0 0 1 12 0v10M12 5V2M10 21v-5h4v5" />,
    open("waqf"),
  ],
  [
    "actHrce",
    hrceTile,
    "HR&CE temple lands register (hrce.tn.gov.in, OTP)",
    <path d="M3 21h18M5 21V11l7-7 7 7v10M9 21v-5h6v5M12 4V2" />,
    open("hrce"),
  ],
  [
    "actCourts",
    ecourtsTile,
    "Court cases by party name in the district and taluk courts on eCourts (captcha)",
    <path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z" />,
    open("ecourts"),
  ],
  [
    "actEC",
    "EC",
    "Encumbrance Certificate from TNREGINET (captcha)",
    <>
      <path d="M5 3h14v18H5z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>,
    open("ec"),
  ],
  [
    "actLoan",
    loanTile,
    "Fetch the EC and check it for loans",
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M9 9h6M9 12h6M11 9c3 0 3 6-2 6l5 3" />
    </>,
    open("ec"),
  ],
];

/** [check key, id, label, title, icon] */
const CHECKS = [
  ["rw", "actRW", "Road widening", "National highway widening corridors and notices (map check)", <path d="M8 3 5 21M16 3l3 18M12 4v3M12 10v3M12 16v3" />],
  ["water", "actWater", "Water body", "Water bodies on or next to this survey (map check)", <path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" />],
  ["gw", "actGW", "Groundwater", "Groundwater depth from the nearest CGWB wells", <path d="M4 8h16M12 8v12M9 17l3 3 3-3M7 4h10" />],
  ["soil", "actSoil", "Soil type", "Soil group and texture from SoilGrids (estimate, not a soil test)", <path d="M3 18h18M3 14c3-2 6 2 9 0s6-2 9 0M7 21h2M15 21h2M11 10V3M8 6l3-3 3 3" />],
  ["power", "actPower", "HT power line", "HT power lines over or near this survey (map check)", <path d="M12 2 8 22M12 2l4 20M7 7h10M6 12h12M9.5 17h5" />],
  ["burial", "actBurial", "Burial ground", "Burial ground on or near this survey (map check)", <path d="M12 3v18M7 8h10M5 21h14" />],
  [
    "nearby",
    "actNearby",
    "Nearby",
    "Schools, hospitals, transport, IT parks and landfills near this survey",
    <>
      <circle cx="12" cy="10" r="3" />
      <path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
    </>,
  ],
  [
    "tasmac",
    "actTasmac",
    "TASMAC shop",
    "Distance from this survey to the nearest TASMAC shops (map check)",
    <>
      <path d="M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z" />
      <path d="M8 13h8" />
    </>,
  ],
  ["flood", "actFlood", "Flood hazard", "Chennai flood hazard zone of this survey (map check)", <path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />],
  ["railway", "actRailway", "Railway", "Railway track or railway land on or near this survey (map check, approximate)", <path d="M8 3 6 21M16 3l2 18M7 7h10M6.5 12h11M6 17h12" />],
  ["aerodrome", "actAerodrome", "Aerodrome", "Distance to the nearest aerodrome for height clearance (map check, approximate)", <path d="M12 3v7l8 4v2l-8-2v4l3 2v1l-3-1-3 1v-1l3-2v-4l-8 2v-2l8-4z" />],
  ["quarry", "actQuarry", "Quarry", "Quarry on or near this survey (map check, approximate)", <path d="M3 20h18L15 8l-3 4-2-3z" />],
  ["defence", "actDefence", "Defence land", "Defence land on or near this survey (map check, approximate)", <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z" />],
];

/** `checks` = {key: check result | null}; `onJump(key)` scrolls to that check's details */
export default function DocTiles({ facts, checks, onJump }) {
  const meta = useStore((s) => s.meta);
  const parcel = useStore((s) => s.parcel);
  const ap = plotIsAP(parcel, meta);
  const records = ap ? AP_RECORDS : RECORDS;
  const visibleChecks = ap ? CHECKS.filter(([k]) => k !== "tasmac" && k !== "flood") : CHECKS;
  return (
    <>
      <div className="actions-title">Documents and checks</div>
      <div className="actions">
        {records.map(([id, label, title, icon, onClick]) => {
          const t = typeof label === "function" ? label(facts) : { tone: "", text: label };
          return (
            <Tile key={id} id={id} tone={t.tone} title={title} icon={icon} onClick={onClick}>
              {t.text}
            </Tile>
          );
        })}
        {visibleChecks.map(([k, id, label, title, icon]) => (
          <Tile
            key={id}
            id={id}
            ready={false}
            showTone
            tone={checks[k]?.tone || ""}
            disabled={!checks[k]}
            title={title}
            icon={icon}
            onClick={() => onJump(k)}
          >
            {label}
          </Tile>
        ))}
        <Tile
          id="actUpload"
          title={ap ? "Upload an EC, 1-B or Adangal PDF you already have" : "Upload an EC or Patta you already have"}
          icon={<path d="M12 16V4M6 9l6-6 6 6M5 20h14" />}
          onClick={open("upload")}
        >
          {ap ? "Upload EC / 1-B" : "Upload EC / Patta"}
        </Tile>
        <Tile
          id="actReport"
          title="Prepare the land report"
          icon={<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />}
          onClick={() => openReport()}
        >
          Land report
        </Tile>
      </div>
    </>
  );
}

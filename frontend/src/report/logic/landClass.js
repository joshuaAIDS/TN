import { CLEAR, ADVERSE, CONFIRM, NOT_CHECKED } from "./checkStatus.js";

// Land that Section 22-A of the Registration Act keeps out of private sale, read from words in the A-Register's
// land types (backend flags plus English / Tamil labels) and the patta's "Land type".
// Water words are not read from the patta: its land type often names the irrigation source ("tank-fed").
// Bhoodan grants are not marked in the online records, so an unmatched Bhoodan chip stays "confirm", never clear.
const LAND_CLASSES = [
  { id: "poramboke", label: "Poramboke", flags: ["poramboke", "road"], re: /poramboke|purambokku|gayalu|dotted|புறம்போக்கு|గయాలు/i },
  { id: "government", label: "Government land", flags: ["government"], re: /\bgovernment\b|\bgovt\b|assigned|\bdkt\b|அரசு|anadheen|அனாதீன|ప్రభుత్వ/i },
  { id: "temple", label: "Temple / devasthanam", flags: ["temple"], re: /temple|devasthanam|endowment|தேவஸ்தான|கோவில்|கோயில்|அறநிலைய|దేవాదాయ/i },
  { id: "waqf", label: "Waqf", flags: [], re: /waqf|wakf|வக்ஃ?பு|వక్ఫ్/i },
  { id: "bhoodan", label: "Bhoodan", flags: [], re: /bhoodan|bhudan|பூதான|భూదాన/i, manual: true },
  {
    id: "water",
    label: "Water body",
    flags: ["water_body"],
    re: /water ?body|\beri\b|cheruvu|kunta|vagu|ஏரி|குளம்|கண்மாய்|ஓடை|\blake\b|\bpond\b|\bkulam\b|\bodai\b|\briver\b|\bcanal\b|வாய்க்கால்|చెరువు|కుంట|వాగు/i,
    notInPatta: true,
  },
  { id: "burial", label: "Burial ground", flags: ["burial"], re: /burial|cemetery|cremat|மயான|சுடுகாடு|இடுகாடு|mayanam|శ్మశాన/i },
  { id: "natham", label: "Natham / inam", flags: [], re: /natham|நத்தம்|\binam\b|இனாம்|గ్రామకంఠం|ఇనాం/i, confirmOnly: true },
];

/** Each class with `hit`: "areg" | "patta" | null (where its keyword was found). */
export function landClasses(f) {
  const A = f.areg?.land;
  const flags = new Set(A?.flags || []);
  const aregText = (A?.labels || []).join(" ");
  const pattaType = f.patta?.fields?.["Land type"] || "";
  return LAND_CLASSES.map((c) => ({
    ...c,
    hit:
      c.flags.some((x) => flags.has(x)) || c.re.test(aregText)
        ? "areg"
        : !c.notInPatta && c.re.test(pattaType)
          ? "patta"
          : null,
  }));
}

const HIT_SOURCE = { areg: "A-Register", patta: "Patta land type" };

/**
 * The restricted-land chips shown in the report, from the classification check and the Waqf check
 * (`C` is the resolved check map). Each: { id, label, status, source }.
 */
export function landChips(C) {
  const cls = C.classification;
  const { classes, isPrivate, aregRead, aregSource } = cls.data;
  const base = isPrivate ? CLEAR : aregRead ? CONFIRM : NOT_CHECKED;
  return classes.map((c) => {
    if (c.hit) return { id: c.id, label: c.label, status: c.confirmOnly ? CONFIRM : ADVERSE, source: HIT_SOURCE[c.hit] };
    if (c.manual)
      return { id: c.id, label: c.label, status: CONFIRM, source: "Not in online records: confirm at the Sub-Registrar office" };
    if (c.id === "waqf" && C.waqf.status !== NOT_CHECKED)
      return { id: c.id, label: c.label, status: C.waqf.status, source: C.waqf.source };
    if (c.id === "temple" && C.hrce?.status !== NOT_CHECKED)
      return { id: c.id, label: c.label, status: C.hrce.status, source: C.hrce.source };
    return { id: c.id, label: c.label, status: base, source: base === NOT_CHECKED ? "A-Register not read" : aregSource };
  });
}

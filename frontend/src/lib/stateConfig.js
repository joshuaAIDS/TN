// State-level UI helpers driven by /api/meta (defaults cleanly to Tamil Nadu when unset).
import { SURVEY_ATTRIBUTION } from "./dataSource.js";

export const isAP = (meta) => meta?.state === "AP";

export const isMultiState = (meta) => meta?.state === "ALL" || (meta?.states?.length || 0) > 1;

export const plotIsAP = (parcel, meta) => (parcel?.state ? parcel.state === "AP" : isAP(meta));

export const stateName = (meta, parcel = null) =>
  parcel?.state
    ? parcel.state === "AP"
      ? "Andhra Pradesh"
      : "Tamil Nadu"
    : isMultiState(meta)
      ? "Tamil Nadu & Andhra Pradesh"
      : isAP(meta)
        ? "Andhra Pradesh"
        : "Tamil Nadu";

export const subdistrictLabel = (meta, parcel = null) => (plotIsAP(parcel, meta) ? "Mandal" : "Taluk");

export const subdistrictWord = (meta, parcel = null) => (plotIsAP(parcel, meta) ? "mandal" : "taluk");

export const surveyAttribution = (meta) => meta?.survey_attribution || SURVEY_ATTRIBUTION;

export const AP_SALE_DEED = {
  stampDutyPct: 6.5,
  registrationFeePct: 1.0,
  checked: "December 2026",
  source: "IGRS AP (registration.ap.gov.in) sale deed: 5% stamp duty + 1.5% transfer duty + 1% registration fee",
  live: false,
};

// Land and registration words used in Tamil Nadu records, in plain English (pure data + search, no React).
// Each entry: term, tamil (the word in Tamil where there is one), group, meaning, and related terms.
import { SALE_DEED } from "./stampDuty.js";

export const GLOSSARY = [
  // revenue records
  { term: "Patta", tamil: "பட்டா", group: "Revenue records", meaning: "The revenue record that names the owner(s) of a piece of land, with its survey number, extent and land type. Issued by the Revenue Department; it is proof of possession and revenue liability, not by itself a title deed.", see: ["Chitta", "Patta transfer"] },
  { term: "Chitta", tamil: "சிட்டா", group: "Revenue records", meaning: "The village register of land held by each owner: survey numbers, extent and whether the land is wet or dry. Now issued together with the patta (\"Patta / Chitta\").", see: ["Patta", "Adangal"] },
  { term: "Adangal", tamil: "அடங்கல்", group: "Revenue records", meaning: "The village account kept by the VAO for each survey number: who cultivates it, what is grown and how it is irrigated.", see: ["VAO", "Chitta"] },
  { term: "A-Register", tamil: "அ-பதிவேடு", group: "Revenue records", meaning: "The basic village land register prepared at the survey (resurvey). For each survey number it records the land's classification, such as private (ryotwari), government, poramboke or temple land.", see: ["Poramboke", "Ryotwari", "UDR"] },
  { term: "FMB", tamil: "புல வரைபடம்", group: "Revenue records", meaning: "Field Measurement Book sketch: the measured drawing of one survey number, with its boundary lengths and sub-divisions.", see: ["Survey number", "Sub-division"] },
  { term: "Survey number", tamil: "புல எண்", group: "Revenue records", meaning: "The number given to a piece of land in a village at the government survey. Land is identified by district, taluk, village and survey number.", see: ["Sub-division", "FMB"] },
  { term: "Sub-division", tamil: "உட்பிரிவு", group: "Revenue records", meaning: "A part of a survey number created when the land is divided (for example 148/1A). Each sub-division can have its own patta.", see: ["Survey number"] },
  { term: "UDR", tamil: "நில உடைமை மேம்பாட்டுத் திட்டம்", group: "Revenue records", meaning: "Updating Registry scheme (1980s) that resurveyed land and updated the revenue records. Survey numbers and extents after UDR can differ from older documents.", see: ["A-Register"] },
  { term: "TSLR", tamil: "நகர நில அளவைப் பதிவேடு", group: "Revenue records", meaning: "Town Survey Land Register: the land register for town areas, identified by ward, block and town survey number instead of village and survey number.", see: ["A-Register"] },
  { term: "ULPIN", tamil: "", group: "Revenue records", meaning: "Unique Land Parcel Identification Number (\"Bhu-Aadhaar\"): a 14-character national ID for a land parcel.", see: [] },
  { term: "Patta transfer", tamil: "பட்டா மாறுதல்", group: "Revenue records", meaning: "Changing the name on the patta after a sale, gift, partition or inheritance (also called mutation). Applied for online; done by the Tahsildar.", see: ["Patta", "Tahsildar"] },
  { term: "Kist", tamil: "கிஸ்தி", group: "Revenue records", meaning: "Land revenue (tax) payable to the government on agricultural land.", see: [] },

  // land types
  { term: "Ryotwari", tamil: "ரயத்துவாரி", group: "Land types", meaning: "Privately held land on which the holder pays land revenue directly to the government. Ordinary private land in the A-Register.", see: ["A-Register"] },
  { term: "Poramboke", tamil: "புறம்போக்கு", group: "Land types", meaning: "Government land kept for public use and not assessed for revenue: water bodies, roads, burial grounds, grazing land. It cannot be sold privately.", see: ["A-Register", "Natham"] },
  { term: "Natham", tamil: "நத்தம்", group: "Land types", meaning: "Land set apart for houses in a village (the village site). Natham land has its own patta (natham patta).", see: [] },
  { term: "Nanjai", tamil: "நஞ்சை", group: "Land types", meaning: "Wet land: irrigated land, usually under paddy.", see: ["Punjai", "Manavari"] },
  { term: "Punjai", tamil: "புஞ்சை", group: "Land types", meaning: "Dry land: land not under regular irrigation.", see: ["Nanjai", "Manavari"] },
  { term: "Manavari", tamil: "மானாவாரி", group: "Land types", meaning: "Rain-fed land, cultivated only with rain.", see: ["Punjai"] },
  { term: "Inam", tamil: "இனாம்", group: "Land types", meaning: "Land once granted free of revenue (for example to temples or for services). Most inams were abolished and converted to ryotwari; check the record before buying.", see: ["Ryotwari"] },
  { term: "Assigned land", tamil: "ஒப்படை நிலம்", group: "Land types", meaning: "Government land given (assigned) to landless people. It usually cannot be sold for a period, or without permission; a sale against the conditions can be cancelled.", see: ["Panchami land"] },
  { term: "Panchami land", tamil: "பஞ்சமி நிலம்", group: "Land types", meaning: "Land assigned to Scheduled Caste families from the 1890s onwards, with restrictions on transfer to others.", see: ["Assigned land"] },
  { term: "Temple land", tamil: "கோயில் நிலம்", group: "Land types", meaning: "Land owned by a temple, administered under the HR&CE Department. Generally it cannot be bought privately.", see: ["A-Register"] },
  { term: "Waqf land", tamil: "வக்ஃபு நிலம்", group: "Land types", meaning: "Land dedicated for religious or charitable purposes under Muslim law, administered by the Tamil Nadu Waqf Board. It cannot be sold privately.", see: [] },

  // registration
  { term: "EC", tamil: "வில்லங்கச் சான்று", group: "Registration", meaning: "Encumbrance Certificate: the list of registered documents (sales, mortgages, releases, leases…) for a property over a period, from the Registration Department.", see: ["Nil EC", "Encumbrance"] },
  { term: "Nil EC", tamil: "", group: "Registration", meaning: "An EC showing no registered document for the period searched (Form 16). Entries are shown in Form 15.", see: ["EC"] },
  { term: "Encumbrance", tamil: "வில்லங்கம்", group: "Registration", meaning: "A claim or charge on a property, such as a mortgage or lease, that reduces a buyer's clear title.", see: ["EC", "Mortgage"] },
  { term: "Guideline value", tamil: "வழிகாட்டி மதிப்பு", group: "Registration", meaning: "The minimum value fixed by the Registration Department for land in each area. Stamp duty is paid on the guideline value or the sale price, whichever is higher.", see: ["Stamp duty"] },
  { term: "Stamp duty", tamil: "முத்திரைத் தீர்வை", group: "Registration", meaning: `Tax paid to the state on a document such as a sale deed. In Tamil Nadu a sale deed pays ${SALE_DEED.stampDutyPct}% stamp duty plus a ${SALE_DEED.registrationFeePct}% registration fee.`, see: ["Guideline value"] },
  { term: "SRO", tamil: "சார் பதிவாளர் அலுவலகம்", group: "Registration", meaning: "Sub-Registrar's Office: where documents for properties in its area are registered and ECs are issued.", see: [] },
  { term: "Sale deed", tamil: "கிரய பத்திரம்", group: "Registration", meaning: "The registered document that transfers ownership from seller to buyer for a price.", see: ["Parent document"] },
  { term: "Settlement deed", tamil: "தான செட்டில்மென்ட்", group: "Registration", meaning: "A transfer of property, usually to family members, without a price. Family settlements pay lower stamp duty.", see: ["Gift deed"] },
  { term: "Gift deed", tamil: "தான பத்திரம்", group: "Registration", meaning: "A transfer of property as a gift, without a price, accepted by the person receiving it.", see: ["Settlement deed"] },
  { term: "Release deed", tamil: "விடுதலைப் பத்திரம்", group: "Registration", meaning: "A document by which a co-owner gives up their share in favour of the other co-owner(s).", see: ["Partition deed"] },
  { term: "Partition deed", tamil: "பாகப்பிரிவினைப் பத்திரம்", group: "Registration", meaning: "A document dividing a jointly owned property between the co-owners.", see: ["Release deed"] },
  { term: "Mortgage", tamil: "அடமானம்", group: "Registration", meaning: "Pledging a property as security for a loan. A registered mortgage shows in the EC until a receipt or release is registered.", see: ["EC", "Encumbrance"] },
  { term: "Power of attorney", tamil: "பவர் பத்திரம்", group: "Registration", meaning: "A document that lets another person act for the owner, for example to sell. Check that it is registered and not cancelled.", see: [] },
  { term: "Parent document", tamil: "மூலப் பத்திரம்", group: "Registration", meaning: "The earlier deeds through which the seller got the property (also called mother deed). Together they form the chain of title.", see: ["Sale deed"] },
  { term: "Legal heir certificate", tamil: "வாரிசுச் சான்றிதழ்", group: "Registration", meaning: "A certificate from the Tahsildar naming the legal heirs of a person who has died, needed to transfer their property.", see: ["Tahsildar"] },
  { term: "1-B (ROR)", tamil: "", group: "Revenue records", meaning: "Andhra Pradesh Record of Rights extract (Form 1-B) showing owner (pattadar) name(s), khata number, survey numbers and extent on Meebhoomi.", see: ["Patta", "Adangal"] },
  { term: "Meebhoomi", tamil: "", group: "Offices and planning", meaning: "Andhra Pradesh Revenue Department land portal (meebhoomi.ap.gov.in) for 1-B (ROR), Adangal / Pahani and FMB / LP Map extracts.", see: ["1-B (ROR)", "Adangal"] },
  { term: "Mandal", tamil: "", group: "Offices and planning", meaning: "Administrative sub-district in Andhra Pradesh (equivalent to a Taluk in Tamil Nadu), headed by a Tahsildar / MRO.", see: ["Tahsildar", "MRO"] },
  { term: "MRO", tamil: "", group: "Offices and planning", meaning: "Mandal Revenue Officer (Tahsildar) in Andhra Pradesh: head of the mandal revenue office.", see: ["Mandal", "Tahsildar"] },
  { term: "Section 22-A", tamil: "", group: "Registration", meaning: "Prohibited Properties list under Section 22-A of the Registration Act (Andhra Pradesh): land barred from private registration such as government, assigned, endowment, or wakf land.", see: ["Poramboke", "Assigned land"] },
  { term: "CERSAI", tamil: "", group: "Registration", meaning: "Central Registry of Securitisation Asset Reconstruction and Security Interest of India: a national register of property mortgaged to banks and lenders.", see: ["Mortgage"] },

  // offices and planning
  { term: "VAO", tamil: "கிராம நிர்வாக அலுவலர்", group: "Offices and planning", meaning: "Village Administrative Officer: keeps the village revenue accounts and certifies local facts.", see: ["Adangal"] },
  { term: "Tahsildar", tamil: "வட்டாட்சியர்", group: "Offices and planning", meaning: "Head of the taluk revenue office: orders patta transfers and issues certificates such as legal heir certificates.", see: ["Patta transfer"] },
  { term: "DTCP", tamil: "நகர் ஊரமைப்பு இயக்ககம்", group: "Offices and planning", meaning: "Directorate of Town and Country Planning: approves layouts and buildings outside the Chennai metropolitan area.", see: ["CMDA", "Approved layout"] },
  { term: "CMDA", tamil: "சென்னை பெருநகர வளர்ச்சிக் குழுமம்", group: "Offices and planning", meaning: "Chennai Metropolitan Development Authority: approves layouts and buildings in the Chennai metropolitan area and prepares its master plan.", see: ["DTCP"] },
  { term: "Approved layout", tamil: "அங்கீகரிக்கப்பட்ட மனைப்பிரிவு", group: "Offices and planning", meaning: "A plot layout approved by DTCP or CMDA, with roads and open space handed over. Plots in unapproved layouts need regularisation before building approval.", see: ["DTCP", "CMDA"] },
  { term: "RERA", tamil: "", group: "Offices and planning", meaning: "Real Estate Regulatory Authority (TNRERA in Tamil Nadu): projects above a size must be registered with it before sale.", see: [] },
  { term: "FSI", tamil: "தள பரப்புக் குறியீடு", group: "Offices and planning", meaning: "Floor Space Index: total built floor area allowed divided by the plot area, set by the building rules for the road width and zone.", see: [] },
  { term: "UDS", tamil: "பிரிக்கப்படாத பங்கு", group: "Offices and planning", meaning: "Undivided Share of land: the share of the land that goes with a flat in an apartment building.", see: [] },
  { term: "Plinth area", tamil: "அடிப்பரப்பு", group: "Offices and planning", meaning: "The built-up area of a building at floor level, including walls. Building value for registration is worked out on it.", see: [] },
];

export const GROUPS = [...new Set(GLOSSARY.map((g) => g.group))];

const norm = (s) => String(s ?? "").toLowerCase().trim();

/** entries whose term, Tamil word or meaning contains the text; term matches first, then alphabetical */
export function searchGlossary(text, entries = GLOSSARY) {
  const q = norm(text);
  const hits = q
    ? entries.filter((e) => norm(e.term).includes(q) || norm(e.tamil).includes(q) || norm(e.meaning).includes(q))
    : [...entries];
  return hits.sort(
    (a, b) =>
      Number(!norm(a.term).startsWith(q)) - Number(!norm(b.term).startsWith(q)) ||
      Number(!norm(a.term).includes(q)) - Number(!norm(b.term).includes(q)) ||
      a.term.localeCompare(b.term),
  );
}

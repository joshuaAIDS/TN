// Offices a buyer is sent to, named from the plot's own records where we have them.
export const sroOffice = (p, f) => {
  const sro = f.ec?.sro || p.sro;
  return sro ? `the ${sro} Sub-Registrar office` : "the Sub-Registrar office for this village";
};
export const tahsildarOffice = (p) => {
  if (p.state === "AP") return p.taluk ? `the ${p.taluk} Mandal Tahsildar (MRO) office` : "the mandal Tahsildar (MRO) office";
  return p.taluk ? `the ${p.taluk} Tahsildar office` : "the taluk Tahsildar office";
};
export const vaoOffice = (p) => {
  if (p.state === "AP")
    return p.village ? `the Village Revenue Officer (VRO) of ${p.village}` : "the Village Revenue Officer (VRO)";
  return p.village ? `the Village Administrative Officer (VAO) of ${p.village}` : "the Village Administrative Officer (VAO)";
};

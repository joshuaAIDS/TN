_FAC_LABELS_JS = r"""() => {
  // the N-Facility box: the smallest visible block that holds the heading and the category pictures
  const heads = [...document.querySelectorAll('*')].filter(e => e.offsetParent !== null && /Nearby Facilities Information/i.test(e.innerText || '') && (e.innerText || '').length < 20000);
  let box = null;
  for (const h of heads) { if (h.querySelectorAll('img').length >= 4 && (!box || h.innerText.length < box.innerText.length)) box = h; }
  if (!box) return [];
  document.querySelectorAll('[data-pc-fac]').forEach(e => e.removeAttribute('data-pc-fac'));
  // a category = the smallest element holding one picture and a short label
  const out = [];
  for (const img of box.querySelectorAll('img')) {
    let el = img.parentElement;
    for (let up = 0; up < 4 && el && el !== box; up++) {
      const t = (el.innerText || '').trim();
      if (t.length >= 3 && t.length <= 60 && el.querySelectorAll('img').length === 1) {
        if (!out.some(o => o.label === t)) { el.setAttribute('data-pc-fac', String(out.length)); out.push({label: t.replace(/\s+/g, ' ')}); }
        break;
      }
      el = el.parentElement;
    }
  }
  return out.map(o => o.label);
}"""


_FAC_TEXT_JS = r"""() => {
  const heads = [...document.querySelectorAll('*')].filter(e => e.offsetParent !== null && /Nearby Facilities Information/i.test(e.innerText || '') && (e.innerText || '').length < 20000);
  let box = null; for (const h of heads) { if (!box || h.innerText.length < box.innerText.length) { if (/\d+(\.\d+)?\s*Km/i.test(h.innerText) || !box) box = h; } }
  return box ? box.innerText : '';
}"""

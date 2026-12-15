export const years = (a, b) =>
  a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 3.15576e10)) : 0;

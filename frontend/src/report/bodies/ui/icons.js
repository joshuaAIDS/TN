// Line-icon geometry (20px, no fill, 1.6 stroke, round caps), drawn by Icon.jsx.
const P = (d) => ({ t: "path", d });

export const ICONS = {
  plot: [P("M4 20 9 4l6 3 5-3-3 16-6-3z"), P("M9 4l2 13M15 7l-4 10")],
  coin: [
    { t: "circle", cx: 12, cy: 12, r: 8 },
    P("M9 9h6M9 12h6M11 9c3 0 3 6-2 6l5 3"),
  ],
  road: [P("M8 3 5 21M16 3l3 18M12 4v3M12 10v3M12 16v3")],
  doc: [P("M7 3h7l4 4v14H7z"), P("M14 3v4h4M10 12h5M10 16h5")],
  ruler: [P("M4 16 16 4l4 4L8 20z"), P("M8 12l2 2M11 9l2 2M14 6l2 2")],
  arrow: [P("M5 12h14M13 6l6 6-6 6")],
  check: [P("m5 12 4 4 10-10")],
  alert: [P("M12 4 2.5 20h19z"), P("M12 10v4M12 17v.5")],
  down: [P("M12 4v12M6 11l6 6 6-6M5 20h14")],
  close: [P("M6 6l12 12M18 6 6 18")],
  open: [P("M14 4h6v6M20 4l-9 9M18 14v6H4V6h6")],
};

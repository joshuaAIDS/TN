// All report CSS as one string (the preview iframe gets it inlined), in cascade order; the @font-face rules first.
import fonts from "./reportFonts.js";
import p0 from "./report/01-base.css?raw";
import p1 from "./report/02-masthead.css?raw";
import p2 from "./report/03-header-score-verdict.css?raw";
import p3 from "./report/04-sections.css?raw";
import p4 from "./report/05-sketch-footer-print.css?raw";
import p5 from "./report/06-preview-modal.css?raw";

export default [fonts, p0, p1, p2, p3, p4, p5].join("\n");

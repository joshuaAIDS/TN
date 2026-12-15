// Report fonts as CSS text (@font-face rules), self-hosted from @fontsource: Vite copies the .woff2 files into
// /assets/ and rewrites the url()s, so no request goes to a third-party font CDN.
// IBM Plex Sans covers Latin (IBM Plex has no Tamil cut); Noto Sans Tamil fills in Tamil glyphs (owner names,
// village names) via the font stack.
// The iframe report, the "open in new window" snapshot and Save-as-PDF all get these through reportCssText.js
// (the frame document has <base href=origin>, so the /assets/ urls resolve there too).
import plex from "@fontsource-variable/ibm-plex-sans/wght.css?inline";
import plexItalic from "@fontsource-variable/ibm-plex-sans/wght-italic.css?inline";
import tamil from "@fontsource-variable/noto-sans-tamil/wght.css?inline";

export default [plex, plexItalic, tamil].join("\n");

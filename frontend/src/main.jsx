import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles/app.css";
import "@fontsource-variable/ibm-plex-sans/wght.css"; // app + report preview modal (the report iframe inlines its own copy)
import "@fontsource-variable/ibm-plex-sans/wght-italic.css"; // <em> accents
import "@fontsource-variable/noto-sans-tamil/wght.css";
import "./styles/report.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

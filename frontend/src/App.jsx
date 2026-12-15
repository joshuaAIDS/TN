import { Suspense, lazy, useEffect, useState } from "react";
import Header from "./components/Header.jsx";
import Home from "./components/Home.jsx";
import ToolsPanel from "./components/ToolsPanel.jsx";
import Footer from "./components/Footer.jsx";
import MapView from "./map/MapView.jsx";
import PlotPanel from "./panel/PlotPanel.jsx";
import DialogHost from "./docs/DialogHost.jsx";
import TngisBadge from "./docs/TngisBadge.jsx";
import { useMapPage } from "./lib/route.js";
import { useStore } from "./store/useStore.js";

// the report preview is loaded the first time a report is opened
const LandReportHost = lazy(() => import("./report/LandReport.jsx"));

/** The map page. Mounted the first time it is opened and then kept (hidden on the home page), so going home and
 * back keeps the map where it was and the plot that was open. An open report is shown again on return: it locks the
 * page's scrolling, so it is not kept behind the home page. */
function MapPage({ shown }) {
  const hint = useStore((s) => s.hint);
  const reportOpen = useStore((s) => !!s.report);
  return (
    <div className="map-page" hidden={!shown}>
      <Header />
      <MapView />
      <div className="hint" id="hint" role="status">
        {hint}
      </div>
      <ToolsPanel />
      <PlotPanel />
      <Footer />
      <TngisBadge />
      {reportOpen && shown && (
        <Suspense fallback={null}>
          <LandReportHost />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  const onMap = useMapPage();
  const meta = useStore((s) => s.meta);
  const [started, setStarted] = useState(onMap);
  useEffect(() => {
    if (onMap) setStarted(true);
  }, [onMap]);
  useEffect(() => {
    if (meta?.state_name) document.title = `PlotChoice: land check by survey number, ${meta.state_name}`;
  }, [meta?.state_name]);
  return (
    <>
      {!onMap && <Home />}
      {started && <MapPage shown={onMap} />}
      <DialogHost />
    </>
  );
}

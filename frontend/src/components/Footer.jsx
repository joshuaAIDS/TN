import { fmtIN } from "../lib/format.js";
import { useStore } from "../store/useStore.js";

export const sourceText = (meta) =>
  meta === false
    ? "The map server is not responding. Survey data is unavailable."
    : meta
      ? `Data: ${meta.source} · ${fmtIN(meta.parcels)} survey plots · ${fmtIN(meta.villages)} villages`
      : "";

export default function Footer() {
  const coords = useStore((s) => s.coords);
  const status = useStore((s) => s.status);
  const meta = useStore((s) => s.meta);
  return (
    <footer>
      <span id="coords">{coords}</span>
      <span id="srcName">{sourceText(meta)}</span>
      <span id="status">{status}</span>
    </footer>
  );
}

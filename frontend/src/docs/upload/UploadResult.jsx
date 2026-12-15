// What the uploaded document says, for the plot it was applied to.
import EcUploadResult from "./EcUploadResult.jsx";
import PattaUploadResult from "./PattaUploadResult.jsx";

export default function UploadResult({ res, onFetchEC }) {
  const { p, r, hasEC } = res;
  if (r.kind === "ec") return <EcUploadResult p={p} r={r} />;
  return <PattaUploadResult p={p} r={r} hasEC={hasEC} onFetchEC={onFetchEC} />;
}

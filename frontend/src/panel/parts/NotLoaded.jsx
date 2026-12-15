import Title from "./Title.jsx";

/** "<what>: data not loaded", with the command that builds the data; `children` is an extra first step */
export default function NotLoaded({ what, cmd, children }) {
  return (
    <>
      <Title>{what}: data not loaded</Title>
      <div className="m">
        {children ? <>{children} </> : null}Run <code>{cmd}</code> once, then restart the map server.
      </div>
    </>
  );
}

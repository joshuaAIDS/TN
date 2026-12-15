// A mapped feature's name with its kind in small type: "Perumal tank (tank)" / "water body".
export default function ItemName({ x }) {
  return (
    <>
      {x.name || x.kind}
      {x.name ? (
        <>
          {" "}
          <small>({x.kind})</small>
        </>
      ) : null}
    </>
  );
}

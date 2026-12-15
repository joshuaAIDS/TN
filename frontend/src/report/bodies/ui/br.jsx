import { Fragment } from "react";

/** The items separated by line breaks. */
export const br = (items) =>
  items.map((it, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {it}
    </Fragment>
  ));

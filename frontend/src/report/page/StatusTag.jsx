import { STATUS_CLASS } from "../logic/checkStatus.js";

/** Card badge of a resolved check: its short badge text, coloured by its status. */
export const StatusTag = ({ c }) => (
  <span className={`tag ${STATUS_CLASS[c.status]}`} data-check={c.id}>
    {c.badge}
  </span>
);

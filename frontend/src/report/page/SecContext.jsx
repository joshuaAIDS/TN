// Tags every report section with an id (data-sec on its <section>), so one section can be printed on its own.
import { createContext } from "react";

export const SecContext = createContext(null);

export function Sec({ id, children }) {
  return <SecContext.Provider value={id}>{children}</SecContext.Provider>;
}

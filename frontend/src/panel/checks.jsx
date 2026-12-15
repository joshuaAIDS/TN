// The map checks of the plot panel, one file per check in ./checks/. Each `xxxCheck(data)` returns null (the plot
// has no such data) or {tone, cls, body}: tone is a lib/status.js value, cls the details box class, body the JSX.
export { rwCheck } from "./checks/rwCheck.jsx";
export { waterCheck } from "./checks/waterCheck.jsx";
export { gwCheck } from "./checks/gwCheck.jsx";
export { powerCheck } from "./checks/powerCheck.jsx";
export { burialCheck } from "./checks/burialCheck.jsx";
export { nearbyCheck } from "./checks/nearbyCheck.jsx";
export { tasmacCheck } from "./checks/tasmacCheck.jsx";
export { floodCheck } from "./checks/floodCheck.jsx";
export { soilCheck } from "./checks/soilCheck.jsx";
export { shapeCheck } from "./checks/shapeCheck.jsx";
export { railwayCheck, aerodromeCheck, quarryCheck, defenceCheck } from "./checks/zoneChecks.jsx";

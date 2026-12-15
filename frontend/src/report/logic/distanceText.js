/** "850 m" below a kilometre, else kilometres to one decimal ("1.2 km", "5 km"). */
export const distanceText = (m) => (m < 1000 ? `${Math.round(m)} m` : `${+(m / 1000).toFixed(1)} km`);

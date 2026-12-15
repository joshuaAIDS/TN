// The mobile number of the last OTP request, remembered in this browser ("" when storage is off).
const KEY = "lv_mobile";

export const readMobile = () => {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
};

export const saveMobile = (m) => {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* storage is off */
  }
};

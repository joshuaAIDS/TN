// Captcha image + typed text; a new image focuses the input.
import { useEffect, useRef, useState } from "react";

export function useCaptcha() {
  const [cap, setCap] = useState({ visible: false, img: "", text: "", n: 0 });
  const capRef = useRef(null);
  useEffect(() => {
    if (cap.n) capRef.current?.focus();
  }, [cap.n]);
  const showCaptcha = (b64) => setCap((c) => ({ visible: true, img: b64, text: "", n: c.n + 1 }));
  return { cap, setCap, capRef, showCaptcha };
}

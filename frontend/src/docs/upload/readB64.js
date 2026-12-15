// A file as a data: URL string (rejects with a readable error).
export const readB64 = (file) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });

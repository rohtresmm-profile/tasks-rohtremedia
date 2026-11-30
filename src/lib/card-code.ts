// "TFV" + 42 -> "TFV-042". Plain function, safe on the server and in the browser.
export const cardCode = (code: string, n: number) => `${code}-${String(n).padStart(3, "0")}`;

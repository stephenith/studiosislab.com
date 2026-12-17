/** Browser stand-in so the WOFF2 decoder's Node branch can be parsed. It is not called in the browser. */
const unused = {};

export function readFileSync(): never {
  throw new Error("File access is not available in the browser.");
}

export function dirname(value: string): string {
  return value;
}

export default unused;

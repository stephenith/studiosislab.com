/**
 * wawoff2 only assigns module.exports inside its Node branch. In the browser that
 * leaves an empty export, so the decoder's ready callback never fires. Export the
 * same Module object on every platform. npm install on Vercel runs this first.
 */
const fs = require("fs");
const path = require("path");

const target = path.join(__dirname, "..", "node_modules", "wawoff2", "build", "decompress_binding.js");
const marker = "/* studiosis-export-module */";
const source = fs.readFileSync(target, "utf8");
if (source.includes(marker)) process.exit(0);
fs.writeFileSync(target, `${source}\nmodule.exports = Module;\n${marker}\n`);

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildDocument } from "./registry.js";

const out = fileURLToPath(new URL("../../openapi.json", import.meta.url));
writeFileSync(out, `${JSON.stringify(buildDocument(), null, 2)}\n`, "utf8");
console.log(`OpenAPI written to ${out}`);

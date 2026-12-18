import { app } from "./app.js";
import { env } from "./config/env.js";

app.listen(env.CATALOG_PORT, () => {
  console.log(
    `Catalog API running on http://localhost:${env.CATALOG_PORT}`
  );
});

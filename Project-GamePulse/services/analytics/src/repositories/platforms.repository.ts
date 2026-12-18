import { db } from "../db/client.js";

export async function getPlatformSummary() {
  return db.selectFrom("marts.platformSummary").selectAll().orderBy("gamesCount", "desc").execute();
}

export async function getStorePriceGap() {
  return db.selectFrom("marts.storePriceGap").selectAll().orderBy("storeName").execute();
}

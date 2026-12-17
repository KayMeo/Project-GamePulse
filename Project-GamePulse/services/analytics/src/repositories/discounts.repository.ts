import { db } from "../db/client.js";

export async function getTopDiscounts(limit: number, minDiscount: number) {
  return db
    .selectFrom("marts.topDiscounts")
    .selectAll()
    .where("discountPct", ">=", minDiscount)
    .orderBy("rank")
    .limit(limit)
    .execute();
}

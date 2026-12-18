import { sql } from "kysely";
import { db } from "../db/client.js";

export async function getGenrePriceStats(taxonomy: string, genre?: string) {
  let q = db.selectFrom("marts.genrePriceStats").selectAll().where("taxonomy", "=", taxonomy);
  if (genre) q = q.where(sql<boolean>`lower(genre_name) = lower(${genre})`);
  return q.orderBy("gamesCount", "desc").orderBy("genreName").execute();
}

export async function getPriceBuckets() {
  return db
    .selectFrom("marts.priceBuckets")
    .select(["bucketType", "bucketLabel", "bucketMin", "bucketMax", "gamesCount"])
    .orderBy("bucketType")
    .orderBy(sql`bucket_min`)
    .orderBy(sql`bucket_max nulls last`)
    .execute();
}

export async function getSummaryDataAsOf(): Promise<Date | null> {
  const row = await db
    .selectFrom("marts.gameSummary")
    .select(sql<Date | null>`max(data_as_of)`.as("d"))
    .executeTakeFirst();
  return row?.d ?? null;
}

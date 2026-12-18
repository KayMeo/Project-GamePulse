import { sql } from "kysely";
import { db } from "../db/client.js";

export async function getLatestTrendDate(taxonomy: string): Promise<string | null> {
  const row = await db
    .selectFrom("marts.genreDailyTrends")
    .select(sql<string | null>`max(date)::text`.as("d"))
    .where("taxonomy", "=", taxonomy)
    .executeTakeFirst();
  return row?.d ?? null;
}

export async function getGenreTrends(taxonomy: string, from: string, to: string, genre?: string) {
  let q = db
    .selectFrom("marts.genreDailyTrends")
    .select([
      "genreId",
      "genreName",
      sql<string>`date::text`.as("date"),
      "gamesCount",
      "playerVolume",
      "playerReach",
      "medianGamePlayers",
      "growth7d",
    ])
    .where("taxonomy", "=", taxonomy)
    .where(sql<boolean>`date between ${from}::date and ${to}::date`);
  if (genre) q = q.where(sql<boolean>`lower(genre_name) = lower(${genre})`);
  return q.orderBy("genreName").orderBy("date").execute();
}

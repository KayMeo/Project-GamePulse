import { sql } from "kysely";
import { db } from "../db/client.js";

export async function getKpis() {
  return db
    .selectFrom("marts.gameSummary")
    .select([
      sql<number>`count(*)`.as("trackedGames"),
      sql<number | null>`sum(current_players)`.as("totalCurrentPlayers"),
      sql<number>`count(*) filter (where current_price is not null)`.as("pricedGames"),
      sql<number>`count(*) filter (where discount_pct > 0)`.as("onSale"),
      sql<number>`count(*) filter (where is_at_historical_low and discount_pct > 0)`.as("atHistoricalLow"),
      sql<Date | null>`max(data_as_of)`.as("dataAsOf"),
    ])
    .executeTakeFirstOrThrow();
}

export async function getTopPlayers(limit: number) {
  return db
    .selectFrom("marts.gameSummary")
    .select(["gameId", "name", "slug", "headerImageUrl", "currentPlayers", "playerGrowth7d"])
    .where("currentPlayers", "is not", null)
    .orderBy("currentPlayers", "desc")
    .limit(limit)
    .execute();
}

/** Thể loại (taxonomy steam) ở ngày mới nhất, xếp theo growth_7d (NULL xếp cuối). */
export async function getRisingGenres(limit: number) {
  return db
    .selectFrom("marts.genreDailyTrends")
    .select(["genreId", "genreName", "playerVolume", "growth7d"])
    .where("taxonomy", "=", "steam")
    .where("date", "=", (eb) =>
      eb.selectFrom("marts.genreDailyTrends").select(sql<Date>`max(date)`.as("d")).where("taxonomy", "=", "steam"),
    )
    .orderBy(sql`growth_7d desc nulls last`)
    .orderBy("playerVolume", "desc")
    .limit(limit)
    .execute();
}

export async function getBestDeals(limit: number) {
  return db
    .selectFrom("marts.topDiscounts")
    .select(["gameId", "name", "currency", "currentPrice", "regularPrice", "discountPct", "isAtHistoricalLow"])
    .orderBy("rank")
    .limit(limit)
    .execute();
}

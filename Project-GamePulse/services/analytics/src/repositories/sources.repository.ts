import { sql } from "kysely";
import { db } from "../db/client.js";

export async function getSourceStatus() {
  return db
    .selectFrom("marts.sourceStatus")
    .select([
      "source",
      "status",
      "lastSuccessAt",
      sql<number>`extract(epoch from freshness_threshold) / 3600`.as("freshnessThresholdHours"),
      "recordsLastRun",
      "matchRate",
      "dqTestsPassed",
      "dqTestsFailed",
    ])
    .orderBy("source")
    .execute();
}

export async function getMetricCatalog() {
  return db.selectFrom("marts.metricCatalog").selectAll().orderBy("metricCode").execute();
}

/** Lần chạy gần nhất (không trả error_sample để tránh lộ chi tiết nội bộ). */
export async function getRecentRuns(limit: number) {
  return db
    .selectFrom("ops.pipelineRun")
    .select([
      sql<string>`run_id::text`.as("runId"),
      "flowName",
      "source",
      "status",
      "startedAt",
      "finishedAt",
      "recordsFetched",
      "recordsLoaded",
      "errorCount",
    ])
    .orderBy("startedAt", "desc")
    .limit(limit)
    .execute();
}

export async function ping(): Promise<void> {
  await sql`select 1`.execute(db);
}

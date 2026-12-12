/** Runtime configuration read from environment variables. */

export type DataSourceName = "mock" | "supabase";

/** DATA_SOURCE: "supabase" reads the database; anything else uses mock data. */
export function dataSourceName(): DataSourceName {
  return process.env.DATA_SOURCE === "supabase" ? "supabase" : "mock";
}

/** True when figures are generated demo data. Drives the "Demo data" badge. */
export function isDemoData(): boolean {
  return dataSourceName() === "mock";
}

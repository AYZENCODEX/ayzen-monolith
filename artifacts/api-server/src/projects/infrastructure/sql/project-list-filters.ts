// projects/infrastructure/sql/project-list-filters.ts
// Parameterised WHERE fragments for the columns that are NOT in the Drizzle `projectsTable`
// definition (`project_type`, `exchange_sub_type`, `account_category`).
//
// Why this file exists (security): `listProjectsPage()` used to build these three predicates with
// `sql.raw(`project_type = '${value.replace(/'/g, "''")}'`)`. That is string concatenation with
// hand-rolled quoting. It happened to be safe against quote-breakout under PostgreSQL's default
// `standard_conforming_strings = on`, but the safety of an endpoint reachable by an unauthenticated
// `GET /projects?type=...` depended on a database setting rather than on the driver. These fragments
// bind the value as a parameter instead, so the query text is a constant and the user's input can
// never be parsed as SQL, whatever the server's string settings are.

import { sql, type SQL } from "drizzle-orm";

/** Columns that only exist in raw SQL (absent from the Drizzle `projectsTable` definition). */
export const RAW_TEXT_FILTER_COLUMNS = ["project_type", "exchange_sub_type", "account_category"] as const;

export interface ProjectListTextFilters {
  type?: string | null;
  exchangeSubType?: string | null;
  accountCategory?: string | null;
}

/**
 * Same matching semantics as before, but every user-supplied value is a bound parameter:
 *  - `type`            : exact match, skipped for the "all" sentinel
 *  - `exchangeSubType` : exact match when present
 *  - `accountCategory` : exact match OR the shared "both" bucket
 */
export function buildProjectListTextConditions(filters: ProjectListTextFilters): SQL[] {
  const conditions: SQL[] = [];

  if (filters.type && filters.type !== "all") {
    conditions.push(sql`project_type = ${filters.type}`);
  }

  if (filters.exchangeSubType) {
    conditions.push(sql`exchange_sub_type = ${filters.exchangeSubType}`);
  }

  if (filters.accountCategory && filters.accountCategory !== "all") {
    conditions.push(sql`(account_category = ${filters.accountCategory} OR account_category = 'both')`);
  }

  return conditions;
}

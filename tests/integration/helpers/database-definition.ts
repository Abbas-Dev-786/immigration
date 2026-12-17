import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export interface ColumnDefinition {
  readonly name: string;
  readonly type: string;
  readonly notNull: boolean;
  readonly defaultValue: string | null;
}

export type PolicyOperation = "select" | "insert" | "update" | "delete";

export interface PolicyDefinition {
  readonly name: string;
  readonly table: string;
  readonly operation: PolicyOperation;
  readonly role: string;
  readonly expression: string;
}

export interface TableDefinition {
  readonly name: string;
  readonly columns: Record<string, ColumnDefinition>;
  readonly checks: readonly string[];
  readonly rlsEnabled: boolean;
  readonly policies: readonly PolicyDefinition[];
}

export interface DatabaseDefinition {
  readonly tables: Record<string, TableDefinition>;
}

const CREATE_TABLE_PATTERN =
  /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\n\);/gi;
const COLUMN_PATTERN =
  /^\s*([a-z_][a-z0-9_]*)\s+([a-z_][a-z0-9_]*(?:\([^)]*\))?(?:\[\])?)(.*),?$/i;
const CHECK_PATTERN = /\bcheck\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/gi;
const DEFAULT_PATTERN = /\bdefault\s+([^\n]+)/i;
const POLICY_PATTERN =
  /create\s+policy\s+([a-z_][a-z0-9_]*)\s+on\s+(?:public\.)?([a-z_][a-z0-9_]*)\s+for\s+(select|insert|update|delete)\s+to\s+([a-z_][a-z0-9_]*)\s+(?:using|with\s+check)\s*\(([\s\S]*?)\)\s*;/gi;
const RLS_PATTERN =
  /alter\s+table\s+public\.([a-z_][a-z0-9_]*)\s+enable\s+row\s+level\s+security\s*;/gi;

function removeSqlComments(sql: string): string {
  return sql.replace(/^\s*--.*$/gm, "");
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function parseColumns(tableBody: string): Record<string, ColumnDefinition> {
  const columns: Record<string, ColumnDefinition> = {};

  for (const rawDefinition of tableBody.split(/,\n/)) {
    const columnMatch = COLUMN_PATTERN.exec(rawDefinition.trim());
    if (!columnMatch) continue;

    const modifiers = (columnMatch[3] ?? "").toLowerCase();
    const defaultMatch = DEFAULT_PATTERN.exec(modifiers);

    columns[columnMatch[1]] = {
      name: columnMatch[1],
      type: columnMatch[2].replace(/\s+/g, " ").trim(),
      notNull: modifiers.includes("not null") || modifiers.includes("primary key"),
      defaultValue: defaultMatch ? defaultMatch[1].trim() : null,
    };
  }

  return columns;
}

function parseChecks(tableBody: string): string[] {
  const checks: string[] = [];
  for (const checkMatch of tableBody.matchAll(CHECK_PATTERN)) {
    checks.push(normalizeWhitespace(checkMatch[1] ?? ""));
  }
  return checks;
}

function parsePolicies(sql: string, tableName: string): PolicyDefinition[] {
  const policies: PolicyDefinition[] = [];
  for (const match of sql.matchAll(POLICY_PATTERN)) {
    if (match[2] !== tableName) continue;

    policies.push({
      name: match[1],
      table: match[2],
      operation: match[3] as PolicyOperation,
      role: match[4],
      expression: normalizeWhitespace(match[5] ?? ""),
    });
  }
  return policies;
}

function parseCreateTable(match: RegExpExecArray, migrationSql: string): TableDefinition {
  const tableBody = removeSqlComments(match[2] ?? "");
  const rlsEnabled = [...migrationSql.matchAll(RLS_PATTERN)].some(
    (rlsMatch) => rlsMatch[1] === match[1],
  );

  return {
    name: match[1],
    columns: parseColumns(tableBody),
    checks: parseChecks(tableBody),
    rlsEnabled,
    policies: parsePolicies(migrationSql, match[1]),
  };
}

export async function loadDatabaseDefinition(): Promise<DatabaseDefinition> {
  const migrationDirectory = join(process.cwd(), "supabase", "migrations");
  const migrations = (await readdir(migrationDirectory)).filter((filename) =>
    filename.endsWith(".sql"),
  );
  const tables: Record<string, TableDefinition> = {};

  for (const filename of migrations) {
    const sql = removeSqlComments(await readFile(join(migrationDirectory, filename), "utf8"));
    for (const match of sql.matchAll(CREATE_TABLE_PATTERN)) {
      tables[match[1]] = parseCreateTable(match, sql);
    }
  }

  return { tables };
}

export const definition = await loadDatabaseDefinition();

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export interface ColumnDefinition {
  readonly name: string;
  readonly type: string;
  readonly notNull: boolean;
  readonly defaultValue: string | null;
}

export interface TableDefinition {
  readonly name: string;
  readonly columns: Record<string, ColumnDefinition>;
}

export interface DatabaseDefinition {
  readonly tables: Record<string, TableDefinition>;
}

const CREATE_TABLE_PATTERN =
  /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\n\);/gi;
const COLUMN_PATTERN =
  /^\s*([a-z_][a-z0-9_]*)\s+([a-z_][a-z0-9_]*(?:\([^)]*\))?)(.*),?$/i;

function removeSqlComments(sql: string): string {
  return sql.replace(/^\s*--.*$/gm, "");
}

function parseCreateTable(match: RegExpExecArray): TableDefinition {
  const columns: Record<string, ColumnDefinition> = {};
  const body = removeSqlComments(match[2] ?? "");
  const rawDefinitions = body.split(/,\n/);

  for (const rawDefinition of rawDefinitions) {
    const columnMatch = COLUMN_PATTERN.exec(rawDefinition.trim());
    if (!columnMatch) continue;

    const modifiers = (columnMatch[3] ?? "").toLowerCase();
    columns[columnMatch[1]] = {
      name: columnMatch[1],
      type: columnMatch[2].replace(/\s+/g, " ").trim(),
      notNull: modifiers.includes("not null"),
      defaultValue: null,
    };
  }

  return { name: match[1], columns };
}

export async function loadDatabaseDefinition(): Promise<DatabaseDefinition> {
  const migrationDirectory = join(process.cwd(), "supabase", "migrations");
  const migrations = (await readdir(migrationDirectory)).filter((filename) =>
    filename.endsWith(".sql"),
  );
  const tables: Record<string, TableDefinition> = {};

  for (const filename of migrations) {
    const sql = removeSqlComments(await readFile(join(migrationDirectory, filename), "utf8"));
    for (let match = CREATE_TABLE_PATTERN.exec(sql); match; match = CREATE_TABLE_PATTERN.exec(sql)) {
      tables[match[1]] = parseCreateTable(match);
    }
  }

  return { tables };
}

export const definition = await loadDatabaseDefinition();

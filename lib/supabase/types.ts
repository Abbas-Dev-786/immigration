import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";

/** Supabase client bound to our generated `Database` schema types. */
export type TypedSupabaseClient = SupabaseClient<Database, "public">;

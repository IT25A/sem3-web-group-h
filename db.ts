import { Pool } from "pg";

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

// Without a handler Node exits when the database closes an idle connection, for example on a restart.
// The pool drops the broken connection itself and opens a new one for the next query.
pool.on("error", (err) => console.error("idle database connection lost:", err.message));

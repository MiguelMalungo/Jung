// The part of sql.js (SQLite compiled to WebAssembly) that the database stand-in uses.
// The package ships no types of its own.
declare module 'sql.js' {
  export type SqlValue = number | string | Uint8Array | null;

  export interface SqlJsStatement {
    bind(values?: SqlValue[]): boolean;
    step(): boolean;
    getAsObject(): Record<string, SqlValue>;
    free(): boolean;
  }

  export interface SqlJsResult {
    columns: string[];
    values: SqlValue[][];
  }

  export interface SqlJsDatabase {
    run(sql: string, params?: SqlValue[]): SqlJsDatabase;
    exec(sql: string, params?: SqlValue[]): SqlJsResult[];
    prepare(sql: string): SqlJsStatement;
    getRowsModified(): number;
    /** The database as a file. Closes and reopens it: statements and per-connection settings are lost. */
    export(): Uint8Array;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | null) => SqlJsDatabase;
  }

  export interface SqlJsConfig {
    locateFile?: (file: string) => string;
    wasmBinary?: ArrayBuffer | Uint8Array;
  }

  const initSqlJs: (config?: SqlJsConfig) => Promise<SqlJsStatic>;
  export default initSqlJs;
}

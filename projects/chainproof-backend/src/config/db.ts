import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

let connection: Promise<Database> | undefined;
export function initDB() {
  return connection ??= setup();
}

async function setup() {
  const filename = process.env.DB_PATH || './chainproof.db';
  if (filename !== ':memory:') await mkdir(dirname(filename), { recursive: true });
  const db = await open({ filename, driver: sqlite3.Database });
  await db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY, file_hash TEXT UNIQUE, secondary_hash TEXT, metadata_hash TEXT,
      metadata TEXT, owner TEXT, txn_id TEXT, timestamp INTEGER
    );
    CREATE TABLE IF NOT EXISTS custody (
      id INTEGER PRIMARY KEY AUTOINCREMENT, evidence_id TEXT, from_owner TEXT, to_owner TEXT,
      txn_id TEXT, timestamp INTEGER, FOREIGN KEY(evidence_id) REFERENCES evidence(id)
    );
    CREATE TABLE IF NOT EXISTS verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT, evidence_id TEXT, trust_score INTEGER, result TEXT, timestamp INTEGER
    );
  `);
  const evidence = await db.all<{name: string}[]>('PRAGMA table_info(evidence)');
  for (const [name, type] of [['registration_owner', 'TEXT'], ['last_txn_id', 'TEXT'], ['proof_version', 'INTEGER DEFAULT 0']]) {
    if (!evidence.some(column => column.name === name)) await db.exec(`ALTER TABLE evidence ADD COLUMN ${name} ${type}`);
  }
  await db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS evidence_v2_txn ON evidence(txn_id) WHERE proof_version = 2;
    CREATE UNIQUE INDEX IF NOT EXISTS custody_proof_txn ON custody(txn_id) WHERE txn_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS custody_evidence ON custody(evidence_id, id);
    CREATE INDEX IF NOT EXISTS verification_evidence ON verifications(evidence_id, timestamp);
    CREATE TRIGGER IF NOT EXISTS update_custody_owner AFTER INSERT ON custody
    WHEN NEW.txn_id IS NOT NULL
    BEGIN
      UPDATE evidence SET owner = NEW.to_owner, last_txn_id = NEW.txn_id WHERE id = NEW.evidence_id;
    END;
  `);
  return db;
}

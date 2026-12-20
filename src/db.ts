import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';

fs.mkdirSync(config.DATA_DIR, { recursive: true });
export const db = new Database(path.join(config.DATA_DIR, 'reelrelay.sqlite'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS channels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  destination TEXT NOT NULL CHECK(destination IN ('youtube','rtmp')),
  publish_url TEXT NOT NULL,
  encrypted_key TEXT,
  logo_path TEXT,
  playback_mode TEXT NOT NULL DEFAULT 'sequential' CHECK(playback_mode IN ('random','sequential')),
  playlist_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'stopped',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

export type Channel = {
  id: number; name: string; destination: 'youtube'|'rtmp'; publish_url: string;
  encrypted_key: string|null; logo_path: string|null; playback_mode: 'random'|'sequential';
  playlist_json: string; status: string;
};
export const channels = {
  all: () => db.prepare('SELECT * FROM channels ORDER BY id DESC').all() as Channel[],
  get: (id: number) => db.prepare('SELECT * FROM channels WHERE id=?').get(id) as Channel|undefined,
  create: (c: Omit<Channel,'id'|'status'>) => Number(db.prepare(`
    INSERT INTO channels(name,destination,publish_url,encrypted_key,logo_path,playback_mode,playlist_json)
    VALUES(@name,@destination,@publish_url,@encrypted_key,@logo_path,@playback_mode,@playlist_json)
  `).run(c).lastInsertRowid),
  status: (id:number, status:string) => db.prepare('UPDATE channels SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(status,id),
  delete: (id:number) => db.prepare('DELETE FROM channels WHERE id=?').run(id).changes > 0
};

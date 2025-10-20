const Database = require('better-sqlite3');
const { homedir } = require('os');
const path = require('path');
const fs = require('fs');

export interface Proposition {
  id: number;
  text: string;
  reasoning: string;
  confidence: number;
  decay: number;
  created_at: string;
  updated_at: string;
  revision_group: string;
  version: number;
}

const DEFAULT_DB_PATH = path.join(homedir(), '.cache', 'gum', 'gum.db');

let db: any = null;
let currentDbPath: string | null = null;
let dbWatcher: any = null;
let lastKnownCount: number = 0;

export function initDatabase(dbPath?: string, onNewPropositions?: (newProps: Proposition[]) => void) {
  try {
    const pathToUse = dbPath || DEFAULT_DB_PATH;
    
    if (dbWatcher) {
      dbWatcher.close();
    }
    
    db = new Database(pathToUse, { readonly: true });
    currentDbPath = pathToUse;
    
    const initialProps = getPropositions();
    lastKnownCount = initialProps.length;
    
    if (onNewPropositions && fs.existsSync(pathToUse)) {
      dbWatcher = fs.watch(pathToUse, (eventType: string) => {
        if (eventType === 'change') {
          try {
            db.close();
            db = new Database(pathToUse, { readonly: true });
            
            const currentProps = getPropositions();
            if (currentProps.length > lastKnownCount) {
              const newProps = currentProps.slice(0, currentProps.length - lastKnownCount);
              lastKnownCount = currentProps.length;
              onNewPropositions(newProps);
            }
          } catch (error) {
            console.error('Error checking for new propositions:', error);
          }
        }
      });
    }
    
    console.log('Database connected:', pathToUse);
    return true;
  } catch (error) {
    console.error('Failed to connect to database:', error);
    return false;
  }
}

export function getCurrentDbPath(): string | null {
  return currentDbPath;
}

export function closeDatabase() {
  if (dbWatcher) {
    dbWatcher.close();
    dbWatcher = null;
  }
  if (db) {
    db.close();
    db = null;
  }
}

export function getPropositions(): Proposition[] {
  if (!db) {
    console.error('Database not initialized');
    return [];
  }

  try {
    const stmt = db.prepare('SELECT * FROM propositions ORDER BY updated_at DESC');
    const rows = stmt.all() as Proposition[];
    console.log(`Loaded ${rows.length} propositions from database`);
    return rows;
  } catch (error) {
    console.error('Error querying propositions:', error);
    return [];
  }
}

export function getPropositionById(id: number): Proposition | null {
  if (!db) {
    console.error('Database not initialized');
    return null;
  }

  try {
    const stmt = db.prepare('SELECT * FROM propositions WHERE id = ?');
    const row = stmt.get(id) as Proposition | undefined;
    return row || null;
  } catch (error) {
    console.error('Error querying proposition:', error);
    return null;
  }
}

export function getRecentPropositions(limit: number = 5): Proposition[] {
  if (!db) {
    console.error('Database not initialized');
    return [];
  }

  try {
    const stmt = db.prepare('SELECT * FROM propositions ORDER BY created_at DESC LIMIT ?');
    const rows = stmt.all(limit) as Proposition[];
    return rows;
  } catch (error) {
    console.error('Error querying recent propositions:', error);
    return [];
  }
}

module.exports = {
  initDatabase,
  closeDatabase,
  getPropositions,
  getPropositionById,
  getRecentPropositions,
  getCurrentDbPath
};

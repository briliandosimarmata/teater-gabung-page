import {drizzle} from 'drizzle-orm/better-sqlite3';
import {database} from '../lib/database.ts';
import * as schema from './schema';
export function getDb(){return drizzle(database(),{schema});}

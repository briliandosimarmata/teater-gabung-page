import {drizzle} from 'drizzle-orm/mysql2';
import {database} from '../lib/database.ts';
import * as schema from './schema';
export function getDb(){return drizzle(database().pool,{schema,mode:'default'});}

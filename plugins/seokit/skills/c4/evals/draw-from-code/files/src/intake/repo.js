import { pool } from '../db.js';
export async function saveReturns(mall, rows) { /* INSERT ... ON CONFLICT DO NOTHING */ }
export async function listReturns() { return (await pool.query('select * from returns')).rows; }

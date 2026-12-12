import { saveReturns } from './repo.js';
export async function parseExcel(body) { return saveReturns('C', body.rows ?? []); }

import { fetchReturns } from './client.js';
import { saveReturns } from '../intake/repo.js';
export async function syncAllMalls(since = new Date(Date.now() - 864e5).toISOString()) {
  for (const mall of ['A', 'B']) await saveReturns(mall, await fetchReturns(mall, since));
}

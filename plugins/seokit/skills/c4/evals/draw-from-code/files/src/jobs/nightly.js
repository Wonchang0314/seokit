import cron from 'node-cron';
import { syncAllMalls } from '../malls/sync.js';
export function scheduleNightlySync() {
  cron.schedule('0 4 * * *', () => syncAllMalls()); // 매일 04:00
}

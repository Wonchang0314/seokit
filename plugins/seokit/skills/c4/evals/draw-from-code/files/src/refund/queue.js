import { pool } from '../db.js';
import { notify } from '../notify/slack.js';
// 몰 A·C 는 회수 확인 뒤, 몰 B 는 입금 확인만(ADR-0002)
export async function queue() {
  const rows = (await pool.query('select * from returns where refundable')).rows;
  if (rows.length > 50) await notify(`환불 대기 ${rows.length}건`);
  return rows;
}

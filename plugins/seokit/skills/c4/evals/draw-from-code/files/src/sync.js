// 사람이 손으로 돌리는 한 번짜리 동기화(밀린 날 다시 받을 때)
import { syncAllMalls } from './malls/sync.js';
await syncAllMalls();
process.exit(0);

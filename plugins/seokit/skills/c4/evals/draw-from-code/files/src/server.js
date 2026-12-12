// 상시 실행: CS 담당이 쓰는 반품·환불 화면 API + 매일 새벽 반품 동기화
import express from 'express';
import { intakeRoutes } from './intake/routes.js';
import { refundRoutes } from './refund/routes.js';
import { scheduleNightlySync } from './jobs/nightly.js';

const app = express();
app.use(express.json());
app.use('/intake', intakeRoutes);
app.use('/refund', refundRoutes);
app.use(express.static('public')); // CS 담당용 화면(정적 파일)
scheduleNightlySync();
app.listen(3000);

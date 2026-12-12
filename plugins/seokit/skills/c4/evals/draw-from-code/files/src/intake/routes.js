import { Router } from 'express';
import { listReturns } from './repo.js';
import { parseExcel } from './upload.js';
export const intakeRoutes = Router();
intakeRoutes.get('/', async (_req, res) => res.json(await listReturns()));
intakeRoutes.post('/upload', async (req, res) => res.json(await parseExcel(req.body))); // 몰 C 엑셀

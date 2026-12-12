import { Router } from 'express';
import { queue } from './queue.js';
export const refundRoutes = Router();
refundRoutes.get('/queue', async (_req, res) => res.json(await queue()));

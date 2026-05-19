import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import catalogRouter from './routes/catalog.js';
import plansRouter from './routes/plans.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(cors());
app.use(express.static('/root/project/demo/frontend/dist'));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'health-planner-api' });
});

app.use('/api/catalog', catalogRouter);
app.use('/api/plans', plansRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.statusCode ?? 500;
  const message = status === 500 ? '服务器内部错误' : err.message;
  res.status(status).json({ error: message });
});

app.listen(port, () => {
  console.log(`Health planner API listening on http://127.0.0.1:${port}`);
});

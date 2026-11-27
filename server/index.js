import express from 'express';
import cors from 'cors';
import path from 'path';
import { initDatabase } from './database.js';
import { startScheduler, runScheduledTasks } from './services/scheduler.js';

import authRoutes from './routes/auth.js';
import leadsRoutes from './routes/leads.js';
import webhooksRoutes from './routes/webhooks.js';
import empreendimentosRoutes from './routes/empreendimentos.js';
import dashboardRoutes from './routes/dashboard.js';
import rodizioRoutes from './routes/rodizio.js';
import configRoutes from './routes/config.js';
import metasRoutes from './routes/metas.js';
import usuariosRoutes from './routes/usuarios.js';
import uploadRoutes from './routes/upload.js';
import pushRoutes from './routes/push.js';

const app = express();

app.use(cors());
app.options('*', cors());

// Parser tolerante para webhooks do Make (aceita quebras de linha dentro de strings JSON)
app.use('/api/webhooks', express.text({ type: '*/*', limit: '50mb' }), (req, res, next) => {
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      req.body = JSON.parse(req.body);
    } catch (e) {
      try {
        // Substitui quebras de linha literais dentro de valores JSON por espaço
        const sanitized = req.body.replace(/"((?:[^"\\]|\\.)*)"/gs, (match) =>
          match.replace(/\r?\n/g, ' ')
        );
        req.body = JSON.parse(sanitized);
      } catch (e2) {
        console.error('[Webhook JSON Parse Fallback Error]:', e2.message);
        req.body = {};
      }
    }
  }
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve static uploads (local/Render only)
if (!process.env.VERCEL) {
  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
}

app.get('/', (req, res) => {
  res.json({ success: true, service: 'CRM Sheets Park API', status: 'ok' });
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, service: 'CRM Sheets Park API', status: 'ok' });
});

app.get('/api/cron', async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  try {
    await runScheduledTasks();
    res.json({ success: true, message: 'Scheduled tasks executed' });
  } catch (err) {
    console.error('Erro ao executar cron:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/webhooks', webhooksRoutes);
app.use('/api/empreendimentos', empreendimentosRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/rodizio', rodizioRoutes);
app.use('/api/config', configRoutes);
app.use('/api/metas', metasRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/push', pushRoutes);
app.use('/api', empreendimentosRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ success: false, error: err.message || 'Internal server error' });
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3001;
  initDatabase()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`\n🏠 CRM Sheets Park API rodando na porta ${PORT}`);
        console.log(`   http://localhost:${PORT}/api\n`);
        startScheduler();
      });
    })
    .catch(err => {
      console.error('Falha ao iniciar o servidor:', err);
      process.exit(1);
    });
}

export default app;

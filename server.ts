import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_SERVICES } from './backend/seedData.ts';
import { buildSqlCatalogPayload } from './backend/sqlCatalog.ts';
import {
  createResourceRecord,
  deleteResourceRecord,
  downsizeResourceRecord,
  getAllBillingRecords,
  getDashboardOverview,
  getServiceWiseAnalytics,
  getTimelineAnalytics,
  getWorkspaceDb,
  hydrateWorkspaceDb,
  listResources,
  resetWorkspaceDb,
  updateResourceRecord,
  type AnalyticsFilter,
} from './backend/sqlEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const WORKSPACE_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function getWorkspaceKey(req: Request): string {
  const header = req.header('x-workspace-id');
  if (header && WORKSPACE_REGEX.test(header)) {
    return header;
  }
  return 'default';
}

function parseFilter(req: Request): AnalyticsFilter {
  const startDateRaw = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
  const endDateRaw = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
  const serviceIdRaw = typeof req.query.serviceId === 'string' ? Number(req.query.serviceId) : NaN;

  return {
    startDate: DATE_REGEX.test(startDateRaw) ? startDateRaw : undefined,
    endDate: DATE_REGEX.test(endDateRaw) ? endDateRaw : undefined,
    serviceId: Number.isInteger(serviceIdRaw) && serviceIdRaw >= 1 && serviceIdRaw <= 5 ? serviceIdRaw : undefined,
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Master Cloud Services catalog
  app.get('/api/services', (_req: Request, res: Response) => {
    res.json({ services: CLOUD_SERVICES });
  });

  // Overview KPIs calculated dynamically via SQL
  app.get('/api/dashboard/overview', async (req: Request, res: Response) => {
    try {
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const filter = parseFilter(req);
      const overview = getDashboardOverview(db, filter);
      res.json(overview);
    } catch (error) {
      console.error('Overview SQL error:', error);
      res.status(500).json({ error: 'Failed to compute dashboard overview metrics.' });
    }
  });

  // Service-wise expenditure & percentage share via SQL
  app.get('/api/analytics/services', async (req: Request, res: Response) => {
    try {
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const filter = parseFilter(req);
      const services = getServiceWiseAnalytics(db, filter);
      res.json({ services });
    } catch (error) {
      console.error('Service analytics SQL error:', error);
      res.status(500).json({ error: 'Failed to compute service-wise cost analysis.' });
    }
  });

  // Date-wise daily / weekly / monthly expenditure via SQL
  app.get('/api/analytics/timeline', async (req: Request, res: Response) => {
    try {
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const filter = parseFilter(req);
      const granRaw = typeof req.query.granularity === 'string' ? req.query.granularity : 'daily';
      const granularity = granRaw === 'weekly' || granRaw === 'monthly' ? granRaw : 'daily';
      const points = getTimelineAnalytics(db, { ...filter, granularity });
      res.json({ granularity, points });
    } catch (error) {
      console.error('Timeline analytics SQL error:', error);
      res.status(500).json({ error: 'Failed to compute date-wise expenditure timeline.' });
    }
  });

  // Resource inventory & low-utilization list via SQL
  app.get('/api/resources', async (req: Request, res: Response) => {
    try {
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const serviceIdRaw = typeof req.query.serviceId === 'string' ? Number(req.query.serviceId) : NaN;
      const utilRaw = typeof req.query.utilizationFilter === 'string' ? req.query.utilizationFilter : 'all';
      const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'cost';
      const sortDirRaw = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

      const resources = listResources(db, {
        search,
        serviceId: Number.isInteger(serviceIdRaw) && serviceIdRaw >= 1 && serviceIdRaw <= 5 ? serviceIdRaw : undefined,
        utilizationFilter: utilRaw === 'underutilized' || utilRaw === 'healthy' ? utilRaw : 'all',
        sortBy: ['cost', 'utilization', 'hours', 'code'].includes(sortByRaw)
          ? (sortByRaw as 'cost' | 'utilization' | 'hours' | 'code')
          : 'cost',
        sortDir: sortDirRaw === 'asc' ? 'asc' : 'desc',
      });
      res.json({ resources });
    } catch (error) {
      console.error('List resources SQL error:', error);
      res.status(500).json({ error: 'Failed to fetch cloud resources.' });
    }
  });

  // Create new cloud resource + initial billing record
  app.post('/api/resources', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const resourceCode = String(body.resourceCode ?? '').trim();
      const name = String(body.name ?? '').trim();
      const region = String(body.region ?? '').trim();
      const instanceTier = String(body.instanceTier ?? '').trim();
      const serviceId = Number(body.serviceId);
      const usageHours = Number(body.usageHours);
      const utilizationPct = Number(body.utilizationPct);
      const monthlyCost = Number(body.monthlyCost);
      const billingDate = typeof body.billingDate === 'string' && DATE_REGEX.test(body.billingDate)
        ? body.billingDate
        : undefined;
      const firestoreId = typeof body.firestoreId === 'string' ? body.firestoreId : undefined;

      if (!resourceCode || resourceCode.length < 2 || resourceCode.length > 64 || !/^[a-zA-Z0-9._-]+$/.test(resourceCode)) {
        res.status(400).json({ error: 'Resource ID must be 2-64 alphanumeric, dot, underscore, or hyphen characters.' });
        return;
      }
      if (!name || name.length < 2 || name.length > 100) {
        res.status(400).json({ error: 'Resource name must be 2-100 characters.' });
        return;
      }
      if (!Number.isInteger(serviceId) || serviceId < 1 || serviceId > 5) {
        res.status(400).json({ error: 'Service must be a valid cloud service (1-5).' });
        return;
      }
      if (!Number.isFinite(usageHours) || usageHours < 0 || usageHours > 10000) {
        res.status(400).json({ error: 'Usage hours must be between 0 and 10,000.' });
        return;
      }
      if (!Number.isFinite(utilizationPct) || utilizationPct < 0 || utilizationPct > 100) {
        res.status(400).json({ error: 'Utilization percentage must be between 0 and 100.' });
        return;
      }
      if (!Number.isFinite(monthlyCost) || monthlyCost < 0 || monthlyCost > 1000000) {
        res.status(400).json({ error: 'Monthly cost must be between 0 and 1,000,000.' });
        return;
      }

      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const created = createResourceRecord(db, {
        resourceCode,
        serviceId,
        name,
        region: region || 'us-east-1',
        instanceTier: instanceTier || 'standard.medium',
        usageHours,
        utilizationPct,
        monthlyCost,
        billingDate,
        firestoreId,
      });

      res.status(201).json({ resource: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'A resource with that Resource ID already exists.' });
        return;
      }
      console.error('Create resource SQL error:', error);
      res.status(500).json({ error: 'Failed to create cloud resource.' });
    }
  });

  // Update cloud resource
  app.patch('/api/resources/:id', async (req: Request, res: Response) => {
    try {
      const resourceId = Number(req.params.id);
      if (!Number.isInteger(resourceId) || resourceId <= 0) {
        res.status(400).json({ error: 'Invalid resource ID.' });
        return;
      }
      const body = req.body ?? {};
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const updated = updateResourceRecord(db, resourceId, {
        resourceCode: typeof body.resourceCode === 'string' ? body.resourceCode : undefined,
        serviceId: body.serviceId !== undefined ? Number(body.serviceId) : undefined,
        name: typeof body.name === 'string' ? body.name : undefined,
        region: typeof body.region === 'string' ? body.region : undefined,
        instanceTier: typeof body.instanceTier === 'string' ? body.instanceTier : undefined,
        usageHours: body.usageHours !== undefined ? Number(body.usageHours) : undefined,
        utilizationPct: body.utilizationPct !== undefined ? Number(body.utilizationPct) : undefined,
        monthlyCost: body.monthlyCost !== undefined ? Number(body.monthlyCost) : undefined,
        status: typeof body.status === 'string' ? body.status : undefined,
      });

      if (!updated) {
        res.status(404).json({ error: 'Cloud resource not found.' });
        return;
      }
      res.json({ resource: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'Another resource already uses that Resource ID.' });
        return;
      }
      console.error('Update resource SQL error:', error);
      res.status(500).json({ error: 'Failed to update cloud resource.' });
    }
  });

  // One-click resource downsizing commit
  app.post('/api/resources/:id/downsize', async (req: Request, res: Response) => {
    try {
      const resourceId = Number(req.params.id);
      if (!Number.isInteger(resourceId) || resourceId <= 0) {
        res.status(400).json({ error: 'Invalid resource ID.' });
        return;
      }
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const result = downsizeResourceRecord(db, resourceId);
      if (!result) {
        res.status(404).json({ error: 'Cloud resource not found.' });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Downsize resource SQL error:', error);
      res.status(500).json({ error: 'Failed to apply downsizing plan.' });
    }
  });

  // Delete cloud resource and cascading billing records
  app.delete('/api/resources/:id', async (req: Request, res: Response) => {
    try {
      const resourceId = Number(req.params.id);
      if (!Number.isInteger(resourceId) || resourceId <= 0) {
        res.status(400).json({ error: 'Invalid resource ID.' });
        return;
      }
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const removed = deleteResourceRecord(db, resourceId);
      if (!removed) {
        res.status(404).json({ error: 'Cloud resource not found.' });
        return;
      }
      res.json({ deleted: true, resourceId });
    } catch (error) {
      console.error('Delete resource SQL error:', error);
      res.status(500).json({ error: 'Failed to delete cloud resource.' });
    }
  });

  // Live SQL Queries catalog & downloadable scripts
  app.get('/api/sql-catalog', async (req: Request, res: Response) => {
    try {
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const catalog = buildSqlCatalogPayload(db);
      res.json(catalog);
    } catch (error) {
      console.error('SQL catalog error:', error);
      res.status(500).json({ error: 'Failed to execute SQL query catalog.' });
    }
  });

  // Raw billing ledger export (used for Firestore cloud backup & CSV export)
  app.get('/api/billing', async (req: Request, res: Response) => {
    try {
      const db = await getWorkspaceDb(getWorkspaceKey(req));
      const billing = getAllBillingRecords(db);
      res.json({ billing });
    } catch (error) {
      console.error('Billing fetch SQL error:', error);
      res.status(500).json({ error: 'Failed to fetch billing ledger.' });
    }
  });

  // Hydrate workspace SQL engine from authenticated Firestore snapshot
  app.post('/api/workspace/hydrate', async (req: Request, res: Response) => {
    try {
      const workspaceKey = getWorkspaceKey(req);
      const { resources, billing } = req.body ?? {};
      if (!Array.isArray(resources) || !Array.isArray(billing)) {
        res.status(400).json({ error: 'Resources and billing arrays are required.' });
        return;
      }
      await hydrateWorkspaceDb(workspaceKey, resources, billing);
      res.json({ hydrated: true, resourceCount: resources.length, billingCount: billing.length });
    } catch (error) {
      console.error('Workspace hydrate error:', error);
      res.status(500).json({ error: 'Failed to hydrate workspace SQL engine.' });
    }
  });

  // Reset workspace to default 45-record SaaS dataset
  app.post('/api/workspace/reset', async (req: Request, res: Response) => {
    try {
      await resetWorkspaceDb(getWorkspaceKey(req));
      res.json({ reset: true });
    } catch (error) {
      console.error('Workspace reset error:', error);
      res.status(500).json({ error: 'Failed to reset workspace dataset.' });
    }
  });

  // Vite middleware in development, static dist serving in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cloud Cost Analyzer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

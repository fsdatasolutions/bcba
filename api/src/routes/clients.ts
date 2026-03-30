import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { clientService } from '../services/ClientService';
import { behaviorService } from '../services/BehaviorService';
import { auditService } from '../services/AuditService';
import { AgeRange, ClientSetting, BehaviorFunction, MeasurementType, BehaviorStatus } from '@bcba/shared';
import documentRouter from './documents';
import sessionRouter from './sessions';

const router = Router();

// All client routes require auth
router.use(requireAuth);

const createClientSchema = z.object({
  alias: z.string().min(1).max(100),
  ageRange: z.nativeEnum(AgeRange),
  diagnosisCodes: z.array(z.string().regex(/^[A-Z][0-9]{2}(\.[0-9A-Z]{0,4})?$/, 'Must be a valid ICD-10 code')).default([]),
  setting: z.nativeEnum(ClientSetting),
});

const createBehaviorSchema = z.object({
  label: z.string().min(1).max(200),
  operationalDefinition: z.string().min(1),
  topography: z.array(z.string()).default([]),
  functionHypothesis: z.nativeEnum(BehaviorFunction),
  baselineFrequency: z.string().optional(),
  measurementType: z.nativeEnum(MeasurementType),
});

const updateBehaviorSchema = z.object({
  label: z.string().min(1).max(200).optional(),
  operationalDefinition: z.string().min(1).optional(),
  topography: z.array(z.string()).optional(),
  functionHypothesis: z.nativeEnum(BehaviorFunction).optional(),
  baselineFrequency: z.string().optional(),
  measurementType: z.nativeEnum(MeasurementType).optional(),
  status: z.nativeEnum(BehaviorStatus).optional(),
});

// GET /clients
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;
    const clients = await clientService.listByAccount(accountId);
    res.json({ clients });
  } catch (err) {
    next(err);
  }
});

// POST /clients
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId, userId } = req.user!;
    const body = createClientSchema.parse(req.body);

    const client = await clientService.create({ ...body, accountId, userId });

    await auditService.log({
      accountId,
      userId,
      clientId: client.id,
      eventType: 'client_created',
      module: 'clients',
    });

    res.status(201).json({ client });
  } catch (err) {
    next(err);
  }
});

// GET /clients/:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId, userId } = req.user!;
    const client = await clientService.findById(req.params.id, accountId);

    await auditService.log({
      accountId,
      userId,
      clientId: client.id,
      eventType: 'client_viewed',
      module: 'clients',
    });

    res.json({ client });
  } catch (err) {
    next(err);
  }
});

// POST /clients/:id/behaviors
router.post('/:id/behaviors', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId, userId } = req.user!;
    const body = createBehaviorSchema.parse(req.body);

    // Verify client exists in account first
    await clientService.findById(req.params.id, accountId);

    const behavior = await behaviorService.create({
      ...body,
      clientId: req.params.id,
      accountId,
    });

    await auditService.log({
      accountId,
      userId,
      clientId: req.params.id,
      eventType: 'behavior_created',
      module: 'behaviors',
      metadata: { behaviorId: behavior.id },
    });

    res.status(201).json({ behavior });
  } catch (err) {
    next(err);
  }
});

// GET /clients/:id/behaviors
router.get('/:id/behaviors', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;
    // Verify client belongs to account
    await clientService.findById(req.params.id, accountId);

    const behaviors = await behaviorService.listByClient(req.params.id, accountId);
    res.json({ behaviors });
  } catch (err) {
    next(err);
  }
});

// PUT /clients/:id/behaviors/:behaviorId
router.put('/:id/behaviors/:behaviorId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId, userId } = req.user!;
    const body = updateBehaviorSchema.parse(req.body);

    const behavior = await behaviorService.update(
      req.params.behaviorId,
      req.params.id,
      accountId,
      body
    );

    await auditService.log({
      accountId,
      userId,
      clientId: req.params.id,
      eventType: 'behavior_updated',
      module: 'behaviors',
      metadata: { behaviorId: behavior.id },
    });

    res.json({ behavior });
  } catch (err) {
    next(err);
  }
});

// Mount document sub-routes: /clients/:id/documents/*
router.use('/:id/documents', documentRouter);

// Mount session sub-routes: /clients/:id/sessions/*
router.use('/:id/sessions', sessionRouter);

export default router;

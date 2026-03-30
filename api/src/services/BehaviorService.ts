import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import {
  BehaviorFunction,
  MeasurementType,
  BehaviorStatus,
  BehaviorDto,
} from '@bcba/shared';

export interface CreateBehaviorParams {
  clientId: string;
  accountId: string;
  label: string;
  operationalDefinition: string;
  topography: string[];
  functionHypothesis: BehaviorFunction;
  baselineFrequency?: string;
  measurementType: MeasurementType;
}

export interface UpdateBehaviorParams {
  label?: string;
  operationalDefinition?: string;
  topography?: string[];
  functionHypothesis?: BehaviorFunction;
  baselineFrequency?: string;
  measurementType?: MeasurementType;
  status?: BehaviorStatus;
}

function toDto(b: {
  id: string;
  clientId: string;
  accountId: string;
  label: string;
  operationalDefinition: string;
  topography: string[];
  functionHypothesis: string;
  baselineFrequency: string | null;
  measurementType: string;
  status: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}): BehaviorDto {
  return {
    id: b.id,
    clientId: b.clientId,
    accountId: b.accountId,
    label: b.label,
    operationalDefinition: b.operationalDefinition,
    topography: b.topography,
    functionHypothesis: b.functionHypothesis as BehaviorFunction,
    baselineFrequency: b.baselineFrequency,
    measurementType: b.measurementType as MeasurementType,
    status: b.status as BehaviorStatus,
    version: b.version,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

export class BehaviorService {
  async create(params: CreateBehaviorParams): Promise<BehaviorDto> {
    // SCOPE: account_id enforced — verify client belongs to account
    const client = await prisma.client.findFirst({
      where: { id: params.clientId, accountId: params.accountId }, // SCOPE: account_id enforced
    });
    if (!client) throw ApiError.notFound('Client not found');

    const behavior = await prisma.behavior.create({
      data: {
        id: uuidv4(),
        clientId: params.clientId,
        accountId: params.accountId,
        label: params.label,
        operationalDefinition: params.operationalDefinition,
        topography: params.topography,
        functionHypothesis: params.functionHypothesis,
        baselineFrequency: params.baselineFrequency ?? null,
        measurementType: params.measurementType,
      },
    });

    return toDto(behavior);
  }

  async update(
    behaviorId: string,
    clientId: string,
    accountId: string,
    params: UpdateBehaviorParams
  ): Promise<BehaviorDto> {
    // SCOPE: account_id enforced
    const existing = await prisma.behavior.findFirst({
      where: { id: behaviorId, clientId, accountId }, // SCOPE: account_id enforced
    });
    if (!existing) throw ApiError.notFound('Behavior not found');

    const behavior = await prisma.behavior.update({
      where: { id: behaviorId },
      data: {
        ...params,
        version: { increment: 1 },
      },
    });

    return toDto(behavior);
  }

  async listByClient(clientId: string, accountId: string): Promise<BehaviorDto[]> {
    // SCOPE: account_id enforced
    const behaviors = await prisma.behavior.findMany({
      where: { clientId, accountId }, // SCOPE: account_id enforced
      orderBy: { createdAt: 'desc' },
    });

    return behaviors.map(toDto);
  }
}

export const behaviorService = new BehaviorService();

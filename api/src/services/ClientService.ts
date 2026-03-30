import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import { AgeRange, ClientSetting, ClientDto } from '@bcba/shared';

export interface CreateClientParams {
  alias: string;
  ageRange: AgeRange;
  diagnosisCodes: string[];
  setting: ClientSetting;
  accountId: string;
  userId: string;
}

function toDto(client: {
  id: string;
  accountId: string;
  alias: string;
  ageRange: string;
  diagnosisCodes: string[];
  setting: string;
  active: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}): ClientDto {
  return {
    id: client.id,
    accountId: client.accountId,
    alias: client.alias,
    ageRange: client.ageRange as AgeRange,
    diagnosisCodes: client.diagnosisCodes,
    setting: client.setting as ClientSetting,
    active: client.active,
    createdBy: client.createdBy,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };
}

export class ClientService {
  async create(params: CreateClientParams): Promise<ClientDto> {
    const { alias, ageRange, diagnosisCodes, setting, accountId, userId } = params;

    // BAA gate: check if account has signed BAA
    // SCOPE: account_id enforced
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { baaSignedAt: true },
    });

    if (!account) {
      throw ApiError.forbidden('Account not found');
    }

    if (!account.baaSignedAt) {
      throw ApiError.forbidden(
        'Client records cannot be created until a Business Associate Agreement has been completed. Please contact your administrator.',
        'BAA_REQUIRED'
      );
    }

    const client = await prisma.client.create({
      data: {
        id: uuidv4(),
        accountId,
        alias,
        ageRange,
        diagnosisCodes,
        setting,
        createdBy: userId,
      },
    });

    return toDto(client);
  }

  async findById(clientId: string, accountId: string): Promise<ClientDto> {
    // SCOPE: account_id enforced
    const client = await prisma.client.findFirst({
      where: {
        id: clientId,
        accountId, // SCOPE: account_id enforced
      },
    });

    if (!client) {
      throw ApiError.notFound('Client not found');
    }

    return toDto(client);
  }

  async listByAccount(accountId: string): Promise<ClientDto[]> {
    // SCOPE: account_id enforced
    const clients = await prisma.client.findMany({
      where: {
        accountId, // SCOPE: account_id enforced
        active: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return clients.map(toDto);
  }
}

export const clientService = new ClientService();

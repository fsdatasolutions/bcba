import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { encrypt, decrypt } from '../utils/encryption';
import { ApiError } from '../utils/ApiError';
import { AuthTokens, JwtPayload, UserRole } from '@bcba/shared';

const SALT_ROUNDS = 12;
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL = '7d';

export class AuthService {
  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  generateTokens(payload: JwtPayload): AuthTokens {
    const jwtSecret = process.env.JWT_SECRET;
    const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;

    if (!jwtSecret || !jwtRefreshSecret) {
      throw new Error('JWT secrets not configured');
    }

    const accessToken = jwt.sign(payload, jwtSecret, { expiresIn: ACCESS_TOKEN_TTL });
    const refreshToken = jwt.sign(payload, jwtRefreshSecret, { expiresIn: REFRESH_TOKEN_TTL });

    return { accessToken, refreshToken };
  }

  async register(params: {
    email: string;
    password: string;
    displayName: string;
    accountName: string;
  }): Promise<{ user: { id: string; email: string; displayName: string; role: UserRole }; tokens: AuthTokens }> {
    const { email, password, displayName, accountName } = params;

    // Encrypt email for storage
    const encryptedEmail = encrypt(email.toLowerCase());

    // Check for existing user by encrypted email — scan is necessary since email is encrypted
    // In production, consider a deterministic encryption or hash index for lookups
    const existingUsers = await prisma.user.findMany({
      select: { email: true },
    });

    const emailExists = existingUsers.some((u: { email: string }) => {
      try {
        return decrypt(u.email).toLowerCase() === email.toLowerCase();
      } catch {
        return false;
      }
    });

    if (emailExists) {
      throw ApiError.badRequest('Email already registered', 'EMAIL_TAKEN');
    }

    const passwordHash = await this.hashPassword(password);

    // Create account + admin user in a transaction
    const result = await prisma.$transaction(async (tx: typeof prisma) => {
      const account = await tx.account.create({
        data: {
          id: uuidv4(),
          name: accountName,
        },
      });

      const user = await tx.user.create({
        data: {
          id: uuidv4(),
          accountId: account.id,
          email: encryptedEmail,
          displayName,
          passwordHash,
          role: 'ADMIN',
        },
      });

      return { account, user };
    });

    const tokens = this.generateTokens({
      userId: result.user.id,
      accountId: result.user.accountId,
      role: result.user.role as UserRole,
      email: email.toLowerCase(),
    });

    return {
      user: {
        id: result.user.id,
        email: email.toLowerCase(),
        displayName: result.user.displayName,
        role: result.user.role as UserRole,
      },
      tokens,
    };
  }

  async login(params: {
    email: string;
    password: string;
  }): Promise<{ user: { id: string; email: string; displayName: string; role: UserRole; accountId: string }; tokens: AuthTokens }> {
    const { email, password } = params;

    // Find user by decrypting all emails (necessary with AES-256-CBC — non-deterministic)
    const allUsers = await prisma.user.findMany({
      select: {
        id: true,
        accountId: true,
        email: true,
        displayName: true,
        passwordHash: true,
        role: true,
      },
    });

    const matchedUser = allUsers.find((u: { id: string; accountId: string; email: string; displayName: string; passwordHash: string; role: string }) => {
      try {
        return decrypt(u.email).toLowerCase() === email.toLowerCase();
      } catch {
        return false;
      }
    });

    if (!matchedUser) {
      throw ApiError.unauthorized('Invalid credentials');
    }

    const passwordValid = await this.verifyPassword(password, matchedUser.passwordHash);
    if (!passwordValid) {
      throw ApiError.unauthorized('Invalid credentials');
    }

    const tokens = this.generateTokens({
      userId: matchedUser.id,
      accountId: matchedUser.accountId,
      role: matchedUser.role as UserRole,
      email: email.toLowerCase(),
    });

    return {
      user: {
        id: matchedUser.id,
        accountId: matchedUser.accountId,
        email: email.toLowerCase(),
        displayName: matchedUser.displayName,
        role: matchedUser.role as UserRole,
      },
      tokens,
    };
  }

  async refreshToken(token: string): Promise<AuthTokens> {
    const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;
    if (!jwtRefreshSecret) throw new Error('JWT_REFRESH_SECRET not configured');

    try {
      const payload = jwt.verify(token, jwtRefreshSecret) as JwtPayload;

      // Verify user still exists
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, accountId: true, role: true },
      });

      if (!user) {
        throw ApiError.unauthorized('User not found');
      }

      return this.generateTokens({
        userId: user.id,
        accountId: user.accountId,
        role: user.role as UserRole,
        email: payload.email,
      });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw ApiError.unauthorized('Invalid refresh token');
    }
  }
}

export const authService = new AuthService();

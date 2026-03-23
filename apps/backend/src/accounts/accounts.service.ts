import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Wallet } from 'ethers';
import { PrismaService } from '../database/prisma.service';

export interface CreateAccountInput {
  name: string;
  walletAddress: string;
  signatureType: number;
  privateKey: string;
  apiKey: string;
  secret: string;
  passphrase: string;
}

export interface AccountPublicView {
  id: string;
  name: string;
  walletAddress: string;
  signerAddress: string;
  signatureType: number;
  isActive: boolean;
  createdAt: Date;
}

export interface TradingAccountCredentials {
  walletAddress: string;
  signerAddress: string;
  signatureType: number;
  privateKey: string;
}

@Injectable()
export class AccountsService {
  private static readonly AAD = Buffer.from('sentinel:account:private-key', 'utf8');

  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async create(input: CreateAccountInput): Promise<AccountPublicView> {
    // Derivar signerAddress automaticamente da privateKey
    const signer = new Wallet(input.privateKey);
    const signerAddress = signer.address.toLowerCase();

    // Encriptar credenciais secretas
    const encryptedKey = this.encryptPrivateKey(input.privateKey);
    const encryptedApiKey = this.encryptCredential(input.apiKey);
    const encryptedSecret = this.encryptCredential(input.secret);
    const encryptedPassphrase = this.encryptCredential(input.passphrase);

    return this.prismaService.account.create({
      data: {
        name: input.name,
        walletAddress: input.walletAddress,
        signerAddress,
        signatureType: input.signatureType,
        encryptedKey,
        encryptedApiKey,
        encryptedSecret,
        encryptedPassphrase,
        apiKeyDerivedAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        walletAddress: true,
        signerAddress: true,
        signatureType: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async findAll(): Promise<AccountPublicView[]> {
    return this.prismaService.account.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        walletAddress: true,
        signerAddress: true,
        signatureType: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async findOne(id: string): Promise<AccountPublicView | null> {
    return this.prismaService.account.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        walletAddress: true,
        signerAddress: true,
        signatureType: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async toggleActive(id: string): Promise<AccountPublicView> {
    const account = await this.prismaService.account.findUnique({
      where: { id },
      select: {
        isActive: true,
      },
    });

    if (!account) {
      throw new Error('Conta nao encontrada para alternar status.');
    }

    return this.prismaService.account.update({
      where: { id },
      data: {
        isActive: !account.isActive,
      },
      select: {
        id: true,
        name: true,
        walletAddress: true,
        signerAddress: true,
        signatureType: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async getTradingCredentials(accountId: string): Promise<TradingAccountCredentials> {
    const account = await this.prismaService.account.findUnique({
      where: { id: accountId },
      select: {
        walletAddress: true,
        signerAddress: true,
        signatureType: true,
      },
    });

    if (!account) {
      throw new Error('Conta nao encontrada para inicializar cliente CLOB.');
    }

    const privateKey = await this.getDecryptedKey(accountId);

    return {
      walletAddress: account.walletAddress,
      signerAddress: account.signerAddress,
      signatureType: account.signatureType,
      privateKey,
    };
  }

  async getTradingCredentialsWithApiKeys(
    accountId: string,
  ): Promise<TradingAccountCredentials & { apiKey: string; secret: string; passphrase: string }> {
    const account = await this.prismaService.account.findUnique({
      where: { id: accountId },
      select: {
        walletAddress: true,
        signerAddress: true,
        signatureType: true,
        encryptedApiKey: true,
        encryptedSecret: true,
        encryptedPassphrase: true,
      },
    });

    if (!account) {
      throw new Error('Conta nao encontrada.');
    }

    if (!account.encryptedApiKey || !account.encryptedSecret || !account.encryptedPassphrase) {
      throw new Error('Credenciais de API nao configuradas para esta conta.');
    }

    const privateKey = await this.getDecryptedKey(accountId);
    const apiKey = this.decryptCredential(account.encryptedApiKey);
    const secret = this.decryptCredential(account.encryptedSecret);
    const passphrase = this.decryptCredential(account.encryptedPassphrase);

    return {
      walletAddress: account.walletAddress,
      signerAddress: account.signerAddress,
      signatureType: account.signatureType,
      privateKey,
      apiKey,
      secret,
      passphrase,
    };
  }

  private async getDecryptedKey(id: string): Promise<string> {
    const account = await this.prismaService.account.findUnique({
      where: { id },
      select: {
        encryptedKey: true,
      },
    });

    if (!account) {
      throw new Error('Conta nao encontrada para decriptar chave.');
    }

    return this.decryptPrivateKey(account.encryptedKey);
  }

  private encryptPrivateKey(privateKey: string): string {
    const encryptionKey = this.getEncryptionKey();
    const iv = randomBytes(12);

    const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
    cipher.setAAD(AccountsService.AAD);

    const encrypted = Buffer.concat([
      cipher.update(privateKey, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
      iv.toString('base64url'),
      authTag.toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }

  private decryptPrivateKey(encryptedPayload: string): string {
    const encryptionKey = this.getEncryptionKey();
    const parts = encryptedPayload.split('.');

    if (parts.length !== 3) {
      throw new Error('Formato de chave encriptada invalido.');
    }

    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');

    const decipher = createDecipheriv('aes-256-gcm', encryptionKey, iv);
    decipher.setAAD(AccountsService.AAD);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  private getEncryptionKey(): Buffer {
    const jwtSecret = this.configService.get<string>('auth.jwtSecret');

    if (!jwtSecret) {
      throw new Error('JWT secret nao configurado para encriptacao de chaves.');
    }

    return createHash('sha256').update(jwtSecret, 'utf8').digest();
  }

  private encryptCredential(credential: string): string {
    const encryptionKey = this.getEncryptionKey();
    const iv = randomBytes(12);

    const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
    cipher.setAAD(AccountsService.AAD);

    const encrypted = Buffer.concat([
      cipher.update(credential, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
      iv.toString('base64url'),
      authTag.toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }

  private decryptCredential(encryptedPayload: string): string {
    const encryptionKey = this.getEncryptionKey();
    const parts = encryptedPayload.split('.');

    if (parts.length !== 3) {
      throw new Error('Formato de credencial encriptada invalido.');
    }

    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');

    const decipher = createDecipheriv('aes-256-gcm', encryptionKey, iv);
    decipher.setAAD(AccountsService.AAD);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }
}

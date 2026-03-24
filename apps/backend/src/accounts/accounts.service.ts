import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Wallet } from 'ethers';
import { PrismaService } from '../database/prisma.service';
import { EncryptionService } from '../common/encryption.service';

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
  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService,
    private readonly encryptionService: EncryptionService,
  ) {}

  async create(input: CreateAccountInput): Promise<AccountPublicView> {
    const normalizedWalletAddress = input.walletAddress.toLowerCase();

    // Derivar signerAddress automaticamente da privateKey
    const signer = new Wallet(input.privateKey);
    const signerAddress = signer.address.toLowerCase();

    // Encriptar credenciais secretas usando serviço centralizado
    const encryptedKey = this.encryptionService.encrypt(input.privateKey);
    const encryptedApiKey = this.encryptionService.encrypt(input.apiKey);
    const encryptedSecret = this.encryptionService.encrypt(input.secret);
    const encryptedPassphrase = this.encryptionService.encrypt(input.passphrase);

    const existingAccount = await this.prismaService.account.findUnique({
      where: { walletAddress: normalizedWalletAddress },
      select: { id: true },
    });

    if (existingAccount) {
      return this.prismaService.account.update({
        where: { id: existingAccount.id },
        data: {
          name: input.name,
          walletAddress: normalizedWalletAddress,
          signerAddress,
          signatureType: input.signatureType,
          encryptedKey,
          encryptedApiKey,
          encryptedSecret,
          encryptedPassphrase,
          apiKeyDerivedAt: new Date(),
          isActive: true,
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

    return this.prismaService.account.create({
      data: {
        name: input.name,
        walletAddress: normalizedWalletAddress,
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
        encryptedKey: true,
        encryptedApiKey: true,
        encryptedSecret: true,
        encryptedPassphrase: true,
      },
    });

    if (!account) {
      throw new Error('Conta não encontrada.');
    }

    if (!account.encryptedApiKey || !account.encryptedSecret || !account.encryptedPassphrase) {
      throw new Error('Credenciais de API não configuradas para esta conta.');
    }

    const privateKey = this.encryptionService.decrypt(account.encryptedKey);
    const apiKey = this.encryptionService.decrypt(account.encryptedApiKey);
    const secret = this.encryptionService.decrypt(account.encryptedSecret);
    const passphrase = this.encryptionService.decrypt(account.encryptedPassphrase);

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
      throw new Error('Conta não encontrada para decriptar chave.');
    }

    return this.encryptionService.decrypt(account.encryptedKey);
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClobClient, OrderType } from '@polymarket/clob-client';
import { Contract, providers, Wallet } from 'ethers';
import { AccountsService } from '../accounts/accounts.service';
import { PrismaService } from '../database/prisma.service';
import { EncryptionService } from '../common/encryption.service';

interface DerivedApiCredentials {
  apiKey: string;
  secret: string;
  passphrase: string;
}

export type BalanceAllowanceAssetType = 'COLLATERAL' | 'CONDITIONAL';

export interface GetBalanceAllowanceParams {
  assetType: BalanceAllowanceAssetType;
  tokenId?: string;
}

export interface BalanceAllowanceView {
  assetType: BalanceAllowanceAssetType;
  tokenId?: string;
  balance: string;
  allowance: string;
}

export type TradingReadinessStatus =
  | 'PRONTA_PARA_OPERAR'
  | 'SALDO_INSUFICIENTE'
  | 'CREDENCIAL_INVALIDA';

export type TradingOrderSide = 'BUY' | 'SELL';

export interface GetTradingReadinessParams {
  side: TradingOrderSide;
  requiredAmount: string;
  tokenId?: string;
}

export interface TradingReadinessView {
  status: TradingReadinessStatus;
  reason?: string;
  side: TradingOrderSide;
  requiredAmount: string;
  assetType: BalanceAllowanceAssetType;
  tokenId?: string;
  balance?: string;
  allowance?: string;
}

export interface AuthSignaturePreflightView {
  l1L2Valid: boolean;
  eip712Valid: boolean;
  accountId: string;
  walletAddress: string;
  signerAddress: string;
  signatureType: number;
  tokenId: string;
  reason?: string;
  validatedAt: number;
}

export type AllowanceReleaseScope = 'EXATO' | 'MAX';

export interface ReleaseAllowanceParams {
  side: TradingOrderSide;
  scope: AllowanceReleaseScope;
  amount?: string;
  negRisk?: boolean;
}

export interface ReleaseAllowanceResult {
  txHashes: string[];
}

interface SdkBalanceAllowanceParams {
  asset_type: BalanceAllowanceAssetType;
  token_id?: string;
}

interface SdkBalanceAllowanceResponse {
  balance: string;
  allowance: string;
}

interface SdkOrderLevel {
  price: string;
  size: string;
}

interface SdkOrderBookSummary {
  market: string;
  asset_id: string;
  timestamp: string;
  bids: SdkOrderLevel[];
  asks: SdkOrderLevel[];
  min_order_size?: string;
  tick_size?: string;
  neg_risk?: boolean;
  hash?: string;
}

interface SdkMidpointResponse {
  mid: string;
}

interface SdkSpreadResponse {
  spread: string;
}

interface SdkTickSizeResponse {
  minimum_tick_size?: string;
  tick_size?: string;
}

export interface OrderBookLevel {
  price: string;
  size: string;
}

export interface OrderBookView {
  market: string;
  assetId: string;
  timestamp: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  minOrderSize?: string;
  tickSize?: string;
  negRisk?: boolean;
  hash?: string;
}

export interface SpreadView {
  spread: string;
}

export interface PlaceOrderParams {
  tokenId: string;
  side: TradingOrderSide;
  amount: number;
  requiredAmount: string;
  price?: number;
  orderType?: OrderType;
  negRisk?: boolean;
}

export interface PlaceOrderResult {
  orderId: string;
  status: string;
  makingAmount?: string;
  takingAmount?: string;
  transactionsHashes: string[];
  feeRateBps: number;
  tickSize: string;
  nonce: string;
  salt: string;
}

interface SdkOrderResponse {
  success: boolean;
  orderID?: string;
  status?: string;
  makingAmount?: string;
  takingAmount?: string;
  transactionsHashes?: string[];
  errorMsg?: string;
}

interface SdkCancelOrdersResponse {
  canceled?: string[];
  not_canceled?: Record<string, string>;
}

interface SdkOpenOrder {
  id: string;
  status?: string;
  market?: string;
  asset_id?: string;
  side?: string;
  original_size?: string;
  size_matched?: string;
  price?: string;
  created_at?: number;
  expiration?: string;
  order_type?: string;
}

export interface CancelOrderResult {
  canceled: string[];
  notCanceled: Record<string, string>;
}

export interface OpenOrderView {
  id: string;
  status?: string;
  market?: string;
  assetId?: string;
  side?: string;
  originalSize?: string;
  sizeMatched?: string;
  price?: string;
  createdAt?: number;
  expiration?: string;
  orderType?: string;
}

@Injectable()
export class ClobService {
  private readonly logger = new Logger(ClobService.name);
  private readonly clientsByAccountId = new Map<string, ClobClient>();
  private readonly clientsWithL2CredsByAccountId = new Map<string, ClobClient>();

  constructor(
    private readonly configService: ConfigService,
    private readonly accountsService: AccountsService,
    private readonly prismaService: PrismaService,
    private readonly encryptionService: EncryptionService,
  ) {}

  async initClient(accountId: string): Promise<ClobClient> {
	const cachedClient = this.clientsWithL2CredsByAccountId.get(accountId);

	if (cachedClient) {
	  return cachedClient;
	}

	const host = this.configService.get<string>('polymarket.clobHost');
	const chainId = this.configService.get<number>('polymarket.polygonChainId');

	if (!host || !chainId) {
	  throw new Error('Configuracao da Polymarket incompleta para inicializar ClobClient.');
	}

	const credentials = await this.accountsService.getTradingCredentials(accountId);
	const apiCreds = await this.deriveCredentials(accountId);
	const signer = new Wallet(credentials.privateKey);
	const funderAddress = credentials.walletAddress;

	if (signer.address.toLowerCase() !== credentials.signerAddress.toLowerCase()) {
	  throw new Error('Signer address da conta nao corresponde a private key cadastrada.');
	}

	const client = new ClobClient(
	  host,
	  chainId,
	  signer,
	  {
		key: apiCreds.apiKey,
		secret: apiCreds.secret,
		passphrase: apiCreds.passphrase,
	  },
	  credentials.signatureType,
	  funderAddress,
	);

	this.clientsWithL2CredsByAccountId.set(accountId, client);

	return client;
  }

  async deriveCredentials(accountId: string): Promise<DerivedApiCredentials> {
    const account = await this.prismaService.account.findUnique({
      where: { id: accountId },
      select: {
        walletAddress: true,
        signerAddress: true,
        encryptedApiKey: true,
        encryptedSecret: true,
        encryptedPassphrase: true,
      },
    });

    if (!account) {
      throw new Error('Conta nao encontrada para derivar credenciais L2.');
    }

    // Regra principal: cada conta usa suas proprias credenciais salvas no banco.
    if (account.encryptedApiKey && account.encryptedSecret && account.encryptedPassphrase) {
      return {
        apiKey: this.encryptionService.decrypt(account.encryptedApiKey),
        secret: this.encryptionService.decrypt(account.encryptedSecret),
        passphrase: this.encryptionService.decrypt(account.encryptedPassphrase),
      };
    }

    // Fallback temporario controlado: usar .env apenas quando a conta corrente
    // for exatamente a conta principal definida no ambiente.
    const envWallet = this.configService.get<string>('POLY_WALLET_ADDRESS_1')?.trim().toLowerCase();
    const envSigner = this.configService.get<string>('POLY_SIGNER_ADDRESS_1')?.trim().toLowerCase();
    const envApiKey = this.configService.get<string>('polymarket.account1.apiKey')?.trim();
    const envSecret = this.configService.get<string>('polymarket.account1.secret')?.trim();
    const envPassphrase = this.configService.get<string>('polymarket.account1.passphrase')?.trim();

    const isPrincipalAccount =
      Boolean(envWallet && account.walletAddress.toLowerCase() === envWallet) ||
      Boolean(envSigner && account.signerAddress.toLowerCase() === envSigner);

    if (isPrincipalAccount && envApiKey && envSecret && envPassphrase) {
      await this.prismaService.account.update({
        where: { id: accountId },
        data: {
          encryptedApiKey: this.encryptionService.encrypt(envApiKey),
          encryptedSecret: this.encryptionService.encrypt(envSecret),
          encryptedPassphrase: this.encryptionService.encrypt(envPassphrase),
          apiKeyDerivedAt: new Date(),
        },
      });

      return {
        apiKey: envApiKey,
        secret: envSecret,
        passphrase: envPassphrase,
      };
    }

    // Sem credenciais no banco para esta conta: derivar via L1 e persistir.
    const client = await this.initL1ClientForDerivation(accountId);
    const apiCreds = await client.createOrDeriveApiKey();

    await this.prismaService.account.update({
      where: { id: accountId },
      data: {
        encryptedApiKey: this.encryptionService.encrypt(apiCreds.key),
        encryptedSecret: this.encryptionService.encrypt(apiCreds.secret),
        encryptedPassphrase: this.encryptionService.encrypt(apiCreds.passphrase),
        apiKeyDerivedAt: new Date(),
      },
    });

    return {
      apiKey: apiCreds.key,
      secret: apiCreds.secret,
      passphrase: apiCreds.passphrase,
    };
  }

  private async initL1ClientForDerivation(accountId: string): Promise<ClobClient> {
	const cachedClient = this.clientsByAccountId.get(accountId);

	if (cachedClient) {
	  return cachedClient;
	}

	const host = this.configService.get<string>('polymarket.clobHost');
	const chainId = this.configService.get<number>('polymarket.polygonChainId');

	if (!host || !chainId) {
	  throw new Error('Configuracao da Polymarket incompleta para inicializar cliente L1.');
	}

	const credentials = await this.accountsService.getTradingCredentials(accountId);
	const signer = new Wallet(credentials.privateKey);
	const funderAddress = credentials.walletAddress;

	if (signer.address.toLowerCase() !== credentials.signerAddress.toLowerCase()) {
	  throw new Error('Signer address da conta nao corresponde a private key cadastrada.');
	}

	const client = new ClobClient(
	  host,
	  chainId,
	  signer,
	  undefined,
	  credentials.signatureType,
	  funderAddress,
	);

	this.clientsByAccountId.set(accountId, client);
	return client;
  }

  async getBalanceAllowance(
	accountId: string,
	params: GetBalanceAllowanceParams,
  ): Promise<BalanceAllowanceView> {
	const normalizedTokenId = params.tokenId?.trim();

	if (params.assetType === 'CONDITIONAL' && !normalizedTokenId) {
	  throw new Error('tokenId e obrigatorio para consultar allowance de ativo CONDITIONAL.');
	}

	const client = await this.getTradingClientWithCredentials(accountId);
	const sdkParams: SdkBalanceAllowanceParams = {
	  asset_type: params.assetType,
	};

	if (normalizedTokenId) {
	  sdkParams.token_id = normalizedTokenId;
	}

	await client.updateBalanceAllowance(
	  sdkParams as unknown as Parameters<ClobClient['updateBalanceAllowance']>[0],
	);
	const response = (await client.getBalanceAllowance(
	  sdkParams as unknown as Parameters<ClobClient['getBalanceAllowance']>[0],
	)) as unknown;

	const responseRecord = this.asRecord(response);
	const credentials = await this.accountsService.getTradingCredentials(accountId);
	const isProxyWallet = credentials.signatureType === 2;
	let finalBalance = this.normalizeBaseUnitsFromUnknown(responseRecord.balance, 'balance');

	// Proxy wallets podem retornar zero no cache do CLOB; fallback RPC garante leitura on-chain.
	if (isProxyWallet && params.assetType === 'COLLATERAL' && finalBalance === '0') {
	  try {
		const rpcBalance = await this.getUsdcBalanceViaRpc(credentials.walletAddress);
		if (rpcBalance !== '0') {
		  finalBalance = rpcBalance;
		  this.logger.log(
			`Saldo via RPC (fallback) para proxy wallet ${credentials.walletAddress}: ${rpcBalance}`,
		  );
		}
	  } catch (rpcError: unknown) {
		this.logger.warn(
		  `Fallback RPC de saldo falhou para ${credentials.walletAddress}: ${this.getErrorMessage(rpcError)}`,
		);
	  }
	}

	const allowance = this.normalizeBaseUnitsFromUnknown(responseRecord.allowance, 'allowance');

	return {
	  assetType: params.assetType,
	  tokenId: normalizedTokenId,
	  balance: finalBalance,
	  allowance,
	};
  }

  private async getUsdcBalanceViaRpc(walletAddress: string): Promise<string> {
	const rpcUrl = this.configService.get<string>('blockchain.rpcUrl');
	const usdcAddress = this.configService.get<string>('contracts.usdc');

	if (!rpcUrl || !usdcAddress) {
	  throw new Error('Configuracao de RPC/USDC incompleta para leitura de saldo via RPC.');
	}

	const provider = new providers.JsonRpcProvider(rpcUrl);
	const erc20Abi = [
	  'function balanceOf(address owner) view returns (uint256)',
	  'function decimals() view returns (uint8)',
	];
	const usdcContract = new Contract(usdcAddress, erc20Abi, provider);

	const [rawBalance] = (await Promise.all([
	  usdcContract.balanceOf(walletAddress),
	  usdcContract.decimals(),
	])) as [unknown, unknown];

	if (
	  typeof rawBalance !== 'object' ||
	  rawBalance === null ||
	  !("toString" in rawBalance) ||
	  typeof (rawBalance as { toString: unknown }).toString !== 'function'
	) {
	  throw new Error('Saldo retornado via RPC em formato invalido.');
	}

	return (rawBalance as { toString(): string }).toString();
  }

  private asRecord(value: unknown): Record<string, unknown> {
	if (typeof value === 'object' && value !== null) {
	  return value as Record<string, unknown>;
	}

	throw new Error('Resposta de balance-allowance em formato invalido.');
  }

  private normalizeBaseUnitsFromUnknown(value: unknown, fieldName: string): string {
	if (value === undefined || value === null) {
	  return '0';
	}

	if (typeof value === 'string') {
	  const normalized = value.trim();
	  if (!/^\d+$/.test(normalized)) {
		throw new Error(`Campo ${fieldName} em formato invalido.`);
	  }

	  return normalized;
	}

	if (typeof value === 'number') {
	  if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
		throw new Error(`Campo ${fieldName} numerico invalido.`);
	  }

	  return String(value);
	}

	if (typeof value === 'bigint') {
	  if (value < 0n) {
		throw new Error(`Campo ${fieldName} bigint invalido.`);
	  }

	  return value.toString();
	}

	throw new Error(`Campo ${fieldName} em formato nao suportado.`);
  }

  async getTradingReadiness(
	accountId: string,
	orderParams: GetTradingReadinessParams,
  ): Promise<TradingReadinessView> {
	if (!accountId.trim()) {
	  throw new Error('accountId e obrigatorio para verificar prontidao de trading.');
	}

	const requiredAmount = this.parseBaseUnitsAmount(orderParams.requiredAmount);
	const credentials = await this.accountsService.getTradingCredentials(accountId);
	const isProxyWallet = credentials.signatureType === 2;
	const normalizedTokenId = orderParams.tokenId?.trim();
	const requestedAssetType: BalanceAllowanceAssetType =
	  orderParams.side === 'BUY' ? 'COLLATERAL' : 'CONDITIONAL';
	const assetType: BalanceAllowanceAssetType = isProxyWallet ? 'COLLATERAL' : requestedAssetType;

	if (!isProxyWallet && orderParams.side === 'SELL' && !normalizedTokenId) {
	  throw new Error('tokenId e obrigatorio para SELL na verificacao de prontidao.');
	}

	try {
	  const balanceAllowance = await this.getBalanceAllowance(accountId, {
		assetType,
		tokenId: assetType === 'CONDITIONAL' ? normalizedTokenId : undefined,
	  });

	  if (!isProxyWallet) {
		const allowance = this.parseBaseUnitsAmount(balanceAllowance.allowance);
		if (allowance < requiredAmount) {
		  return {
			status: 'SALDO_INSUFICIENTE',
			reason: 'Allowance abaixo do valor minimo para operar.',
			side: orderParams.side,
			requiredAmount: orderParams.requiredAmount,
			assetType,
			tokenId: normalizedTokenId,
			balance: balanceAllowance.balance,
			allowance: balanceAllowance.allowance,
		  };
		}
	  }

	  const balance = this.parseBaseUnitsAmount(balanceAllowance.balance);
	  if (balance < requiredAmount) {
		return {
		  status: 'SALDO_INSUFICIENTE',
		  reason: 'Saldo USDC abaixo do valor minimo para operar.',
		  side: orderParams.side,
		  requiredAmount: orderParams.requiredAmount,
		  assetType,
		  tokenId: normalizedTokenId,
		  balance: balanceAllowance.balance,
		  allowance: balanceAllowance.allowance,
		};
	  }

	  return {
		status: 'PRONTA_PARA_OPERAR',
		side: orderParams.side,
		requiredAmount: orderParams.requiredAmount,
		assetType,
		tokenId: normalizedTokenId,
		balance: balanceAllowance.balance,
		allowance: balanceAllowance.allowance,
	  };
	} catch (error: unknown) {
	  if (this.isAccountNotFoundError(error)) {
		throw error;
	  }

	  return {
		status: 'CREDENCIAL_INVALIDA',
		reason: this.getErrorMessage(error),
		side: orderParams.side,
		requiredAmount: orderParams.requiredAmount,
		assetType,
		tokenId: normalizedTokenId,
	  };
	}
  }

  async validateAuthAndSignaturePreflight(
	accountId: string,
	tokenId: string,
  ): Promise<AuthSignaturePreflightView> {
	const normalizedAccountId = accountId.trim();
	const normalizedTokenId = tokenId.trim();

	if (!normalizedAccountId) {
	  throw new Error('accountId e obrigatorio para preflight de autenticacao.');
	}

	if (!normalizedTokenId) {
	  throw new Error('tokenId e obrigatorio para preflight de assinatura EIP-712.');
	}

	const credentials = await this.accountsService.getTradingCredentials(normalizedAccountId);
	const validatedAt = Date.now();

	try {
	  const client = await this.getTradingClientWithCredentials(normalizedAccountId);
	  const preflightRequiredAmount = this.configService.get<string>(
		'preflight.requiredAmountBaseUnits',
		'1000000',
	  );
	  const feeRateBps = await this.getFeeRate(normalizedTokenId);
	  const tickSize = await this.getTickSize(normalizedTokenId);
	  const midpoint = this.clampProbability(await this.getMidpoint(normalizedTokenId));
	  const negRisk = await this.getNegRisk(normalizedTokenId);

	  const signedOrder = await this.createSignedMarketOrder(
		client,
		{
		  tokenId: normalizedTokenId,
		  side: 'BUY',
		  amount: 1,
		  requiredAmount: preflightRequiredAmount,
		  price: midpoint,
		},
		feeRateBps,
		tickSize,
		negRisk,
	  );

	  const eip712Valid = this.hasSignedOrderSignature(signedOrder) && this.hasSignedOrderSalt(signedOrder);

	  return {
		l1L2Valid: true,
		eip712Valid,
		accountId: normalizedAccountId,
		walletAddress: credentials.walletAddress,
		signerAddress: credentials.signerAddress,
		signatureType: credentials.signatureType,
		tokenId: normalizedTokenId,
		validatedAt,
		reason: eip712Valid ? undefined : 'Signed order sem assinatura/salt valido no preflight.',
	  };
	} catch (error: unknown) {
	  return {
		l1L2Valid: false,
		eip712Valid: false,
		accountId: normalizedAccountId,
		walletAddress: credentials.walletAddress,
		signerAddress: credentials.signerAddress,
		signatureType: credentials.signatureType,
		tokenId: normalizedTokenId,
		validatedAt,
		reason: this.getErrorMessage(error),
	  };
	}
  }

  private parseBaseUnitsAmount(value: string): bigint {
	const normalizedValue = value.trim();

	if (!/^\d+$/.test(normalizedValue)) {
	  throw new Error('requiredAmount deve estar em unidades base inteiras (string numerica).');
	}

	return BigInt(normalizedValue);
  }

  private clampProbability(value: number): number {
	if (!Number.isFinite(value)) {
	  return 0.5;
	}

	if (value < 0.01) {
	  return 0.01;
	}

	if (value > 0.99) {
	  return 0.99;
	}

	return value;
  }

  private getErrorMessage(error: unknown): string {
	if (error instanceof Error && error.message) {
	  return error.message;
	}

	return 'Falha ao validar credenciais da conta para trading.';
  }

  private isAccountNotFoundError(error: unknown): boolean {
	if (!(error instanceof Error)) {
	  return false;
	}

	return error.message.toLowerCase().includes('conta nao encontrada');
  }

  async getOrderBook(tokenId: string): Promise<OrderBookView> {
	if (!tokenId.trim()) {
	  throw new Error('tokenId e obrigatorio para consultar orderbook.');
	}

	const client = await this.getPublicClient();
	const response = (await client.getOrderBook(tokenId)) as SdkOrderBookSummary;

	return {
	  market: response.market,
	  assetId: response.asset_id,
	  timestamp: response.timestamp,
	  bids: response.bids.map((level) => ({
		price: level.price,
		size: level.size,
	  })),
	  asks: response.asks.map((level) => ({
		price: level.price,
		size: level.size,
	  })),
	  minOrderSize: response.min_order_size,
	  tickSize: response.tick_size,
	  negRisk: response.neg_risk,
	  hash: response.hash,
	};
  }

  async getMidpoint(tokenId: string): Promise<number> {
	if (!tokenId.trim()) {
	  throw new Error('tokenId e obrigatorio para consultar midpoint.');
	}

	const client = await this.getPublicClient();
	const response = (await client.getMidpoint(tokenId)) as unknown;
	const midpointValue = this.extractMidpointValue(response);
	const midpoint = Number(midpointValue);

	if (!Number.isFinite(midpoint)) {
	  throw new Error('Midpoint retornado pela Polymarket em formato invalido.');
	}

	return midpoint;
  }

  async getSpread(tokenId: string): Promise<SpreadView> {
	if (!tokenId.trim()) {
	  throw new Error('tokenId e obrigatorio para consultar spread.');
	}

	const client = await this.getPublicClient();
	const response = (await client.getSpread(tokenId)) as unknown;

	if (typeof response === 'string') {
	  return { spread: response };
	}

	if (typeof response === 'object' && response !== null) {
	  const sdkResponse = response as SdkSpreadResponse;
	  if (typeof sdkResponse.spread === 'string') {
		return { spread: sdkResponse.spread };
	  }
	}

	throw new Error('Resposta de spread sem campo valido.');
  }

  async getTickSize(tokenId: string): Promise<string> {
	if (!tokenId.trim()) {
	  throw new Error('tokenId e obrigatorio para consultar tick size.');
	}

	const client = await this.getPublicClient();
	const response = (await client.getTickSize(tokenId)) as unknown;

	if (typeof response === 'string') {
	  return response;
	}

	if (typeof response === 'object' && response !== null) {
	  const sdkResponse = response as SdkTickSizeResponse;
	  if (typeof sdkResponse.minimum_tick_size === 'string') {
		return sdkResponse.minimum_tick_size;
	  }
	  if (typeof sdkResponse.tick_size === 'string') {
		return sdkResponse.tick_size;
	  }
	}

	throw new Error('Resposta de tick size em formato invalido.');
  }

  async getFeeRate(tokenId: string): Promise<number> {
	if (!tokenId.trim()) {
	  throw new Error('tokenId e obrigatorio para consultar fee rate.');
	}

	const client = await this.getPublicClient();
	const feeRateBps = await client.getFeeRateBps(tokenId);

	if (!Number.isFinite(feeRateBps)) {
	  throw new Error('Fee rate retornado pela Polymarket em formato invalido.');
	}

	return feeRateBps;
  }

  async placeOrder(accountId: string, orderParams: PlaceOrderParams): Promise<PlaceOrderResult> {
	if (!orderParams.tokenId.trim()) {
	  throw new Error('tokenId e obrigatorio para placeOrder.');
	}

	if (!Number.isFinite(orderParams.amount) || orderParams.amount <= 0) {
	  throw new Error('amount deve ser numero positivo para placeOrder.');
	}

	this.parseBaseUnitsAmount(orderParams.requiredAmount);

	const readiness = await this.getTradingReadiness(accountId, {
	  side: orderParams.side,
	  requiredAmount: orderParams.requiredAmount,
	  tokenId: orderParams.tokenId,
	});

	if (readiness.status !== 'PRONTA_PARA_OPERAR') {
	  throw new Error(
		`Conta nao pronta para operar: ${readiness.status}${readiness.reason ? ` (${readiness.reason})` : ''}.`,
	  );
	}

	const client = await this.getTradingClientWithCredentials(accountId);
	const tickSize = await this.getTickSize(orderParams.tokenId);
	const feeRateBps = await this.getFeeRate(orderParams.tokenId);
	const negRisk =
	  typeof orderParams.negRisk === 'boolean'
		? orderParams.negRisk
		: await this.getNegRisk(orderParams.tokenId);

	const postOrderType = orderParams.orderType ?? OrderType.FOK;
	const firstSignedOrder = await this.createSignedMarketOrder(
	  client,
	  orderParams,
	  feeRateBps,
	  tickSize,
	  negRisk,
	);

	const firstSalt = this.extractSignedOrderSalt(firstSignedOrder);
	const firstAttempt = await this.tryPostOrder(client, firstSignedOrder, postOrderType);

	if (firstAttempt.success) {
	  return this.finalizeOrderResult(accountId, firstAttempt.response, {
		feeRateBps,
		tickSize,
		salt: firstSalt,
	  });
	}

	if (!this.isDuplicatedOrderError(firstAttempt.errorMessage)) {
	  throw new Error(firstAttempt.errorMessage);
	}

	const secondSignedOrder = await this.createSignedMarketOrder(
	  client,
	  orderParams,
	  feeRateBps,
	  tickSize,
	  negRisk,
	);
	const secondSalt = this.extractSignedOrderSalt(secondSignedOrder);
	const secondAttempt = await this.tryPostOrder(client, secondSignedOrder, postOrderType);

	if (!secondAttempt.success) {
	  throw new Error(secondAttempt.errorMessage);
	}

	return this.finalizeOrderResult(accountId, secondAttempt.response, {
	  feeRateBps,
	  tickSize,
	  salt: secondSalt,
	});
  }

  async cancelOrder(accountId: string, orderId: string): Promise<CancelOrderResult> {
	if (!accountId.trim()) {
	  throw new Error('accountId e obrigatorio para cancelar ordem.');
	}

	if (!orderId.trim()) {
	  throw new Error('orderId e obrigatorio para cancelar ordem.');
	}

	const client = await this.getTradingClientWithCredentials(accountId);
	const cancelPayload = {
	  orderID: orderId,
	  id: orderId,
	};
	const response = (await client.cancelOrder(
	  cancelPayload as unknown as Parameters<ClobClient['cancelOrder']>[0],
	)) as SdkCancelOrdersResponse;

	return {
	  canceled: response.canceled ?? [],
	  notCanceled: response.not_canceled ?? {},
	};
  }

  async getOpenOrders(accountId: string): Promise<OpenOrderView[]> {
	if (!accountId.trim()) {
	  throw new Error('accountId e obrigatorio para listar ordens abertas.');
	}

	const client = await this.getTradingClientWithCredentials(accountId);
	const response = (await client.getOpenOrders()) as SdkOpenOrder[];

	return response.map((order) => ({
	  id: order.id,
	  status: order.status,
	  market: order.market,
	  assetId: order.asset_id,
	  side: order.side,
	  originalSize: order.original_size,
	  sizeMatched: order.size_matched,
	  price: order.price,
	  createdAt: order.created_at,
	  expiration: order.expiration,
	  orderType: order.order_type,
	}));
  }

  async releaseAllowance(
	accountId: string,
	params: ReleaseAllowanceParams,
  ): Promise<ReleaseAllowanceResult> {
	const credentials = await this.accountsService.getTradingCredentials(accountId);

	if (credentials.signatureType !== 2) {
	  throw new Error('releaseAllowance manual desabilitado para contas fora do tipo 2 (proxy wallet).');
	}

	// Para contas criadas no polymarket.com (Gnosis Safe/proxy), allowances sao gerenciadas no fluxo da propria plataforma.
	void params;
	return { txHashes: [] };
  }

  private async getTradingClientWithCredentials(accountId: string): Promise<ClobClient> {
	return this.initClient(accountId);
  }

  private async getPublicClient(): Promise<ClobClient> {
	const host = this.configService.get<string>('polymarket.clobHost');
	const chainId = this.configService.get<number>('polymarket.polygonChainId');

	if (!host || !chainId) {
	  throw new Error('Configuracao da Polymarket incompleta para cliente publico do CLOB.');
	}

	return new ClobClient(host, chainId);
  }

  private extractMidpointValue(response: unknown): string {
	if (typeof response === 'string') {
	  return response;
	}

	if (typeof response === 'object' && response !== null) {
	  const maybeMid = (response as Record<string, unknown>).mid;
	  if (typeof maybeMid === 'string') {
		return maybeMid;
	  }
	}

	throw new Error('Resposta de midpoint sem campo mid.');
  }

  private async getNegRisk(tokenId: string): Promise<boolean> {
	const client = await this.getPublicClient();
	return client.getNegRisk(tokenId);
  }

  private async createSignedMarketOrder(
	client: ClobClient,
	orderParams: PlaceOrderParams,
	feeRateBps: number,
	tickSize: string,
	negRisk: boolean,
  ): Promise<unknown> {
	const userMarketOrder = {
	  tokenID: orderParams.tokenId,
	  side: orderParams.side,
	  amount: orderParams.amount,
	  price: orderParams.price,
	  feeRateBps,
	  nonce: 0,
	};

	const createOrderOptions = {
	  tickSize,
	  negRisk,
	};

	return client.createMarketOrder(
	  userMarketOrder as Parameters<ClobClient['createMarketOrder']>[0],
	  createOrderOptions as Parameters<ClobClient['createMarketOrder']>[1],
	);
  }

  private extractSignedOrderSalt(signedOrder: unknown): string {
	if (typeof signedOrder === 'object' && signedOrder !== null) {
	  const maybeSalt = (signedOrder as Record<string, unknown>).salt;
	  if (typeof maybeSalt === 'string' || typeof maybeSalt === 'number') {
		return String(maybeSalt);
	  }
	}

	throw new Error('Signed order sem salt para unicidade da ordem.');
  }

  private hasSignedOrderSalt(signedOrder: unknown): boolean {
	if (typeof signedOrder !== 'object' || signedOrder === null) {
	  return false;
	}

	const maybeSalt = (signedOrder as Record<string, unknown>).salt;
	return typeof maybeSalt === 'string' || typeof maybeSalt === 'number';
  }

  private hasSignedOrderSignature(signedOrder: unknown): boolean {
	if (typeof signedOrder !== 'object' || signedOrder === null) {
	  return false;
	}

	const maybeSignature = (signedOrder as Record<string, unknown>).signature;
	return typeof maybeSignature === 'string' && maybeSignature.trim().length > 0;
  }

  private async tryPostOrder(
	client: ClobClient,
	signedOrder: unknown,
	orderType: OrderType,
  ): Promise<
	| { success: true; response: SdkOrderResponse }
	| { success: false; errorMessage: string }
  > {
	try {
	  const response = (await client.postOrder(
		signedOrder as Parameters<ClobClient['postOrder']>[0],
		orderType,
	  )) as SdkOrderResponse;

	  if (!response.success) {
		return {
		  success: false,
		  errorMessage:
			response.errorMsg ?? 'Falha ao enviar ordem para Polymarket (success=false).',
		};
	  }

	  return { success: true, response };
	} catch (error: unknown) {
	  return {
		success: false,
		errorMessage: this.getErrorMessage(error),
	  };
	}
  }

  private isDuplicatedOrderError(errorMessage: string): boolean {
	return errorMessage.toUpperCase().includes('INVALID_ORDER_DUPLICATED');
  }

  private async finalizeOrderResult(
	accountId: string,
	response: SdkOrderResponse,
	context: { feeRateBps: number; tickSize: string; salt: string },
  ): Promise<PlaceOrderResult> {
	if (!response.orderID) {
	  throw new Error('Resposta da Polymarket sem orderID.');
	}

	await this.prismaService.botLog.create({
	  data: {
		accountId,
		level: 'TRADE',
		message: 'Order enviada para Polymarket com sucesso.',
		metadata: {
		  orderId: response.orderID,
		  status: response.status ?? 'unknown',
		  salt: context.salt,
		  nonce: '0',
		},
	  },
	});

	return {
	  orderId: response.orderID,
	  status: response.status ?? 'unknown',
	  makingAmount: response.makingAmount,
	  takingAmount: response.takingAmount,
	  transactionsHashes: response.transactionsHashes ?? [],
	  feeRateBps: context.feeRateBps,
	  tickSize: context.tickSize,
	  nonce: '0',
	  salt: context.salt,
	};
  }

  private encryptCredential(credential: string): string {
	return this.encryptionService.encrypt(credential);
  }

  private decryptCredential(encryptedPayload: string): string {
	return this.encryptionService.decrypt(encryptedPayload);
  }
}

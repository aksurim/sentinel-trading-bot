import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Serviço centralizado de encriptação/decriptação.
 * Garante que todas as credenciais sensíveis usem a mesma chave e AAD.
 */
@Injectable()
export class EncryptionService {
  private static readonly AAD = Buffer.from('sentinel:credentials', 'utf8');
  private static readonly ALGORITHM = 'aes-256-gcm';

  constructor(private readonly configService: ConfigService) {}

  /**
   * Encriptar uma credencial sensível (private key, API key, secret, passphrase, etc.)
   */
  encrypt(plaintext: string): string {
    const key = this.getEncryptionKey();
    const iv = randomBytes(12);

    const cipher = createCipheriv(EncryptionService.ALGORITHM, key, iv);
    cipher.setAAD(EncryptionService.AAD);

    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
      iv.toString('base64url'),
      authTag.toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }

  /**
   * Decriptar uma credencial sensível
   */
  decrypt(encryptedPayload: string): string {
    const key = this.getEncryptionKey();
    const parts = encryptedPayload.split('.');

    if (parts.length !== 3) {
      throw new Error(
        'Formato de credencial encriptada inválido (esperado 3 partes separadas por ponto).',
      );
    }

    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');

    const decipher = createDecipheriv(EncryptionService.ALGORITHM, key, iv);
    decipher.setAAD(EncryptionService.AAD);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  /**
   * Derivar a chave de encriptação a partir do JWT secret
   */
  private getEncryptionKey(): Buffer {
    const jwtSecret = this.configService.get<string>('auth.jwtSecret');

    if (!jwtSecret) {
      throw new Error('JWT secret não configurado para encriptação de credenciais.');
    }

    return createHash('sha256').update(jwtSecret, 'utf8').digest();
  }
}


import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';

interface AuthenticatedUser {
  username: string;
}

interface LoginResponse {
  access_token: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  login(username: string, password: string): LoginResponse | null {
    const user = this.validateUser(username, password);

    if (!user) {
      return null;
    }

    const payload = {
      sub: user.username,
      username: user.username,
    };

    return {
      access_token: this.jwtService.sign(payload),
    };
  }

  validateUser(username: string, password: string): AuthenticatedUser | null {
    const expectedUsername = this.configService.get<string>('auth.dashboardUsername');
    const expectedPassword = this.configService.get<string>('auth.dashboardPassword');

    if (!expectedUsername || !expectedPassword) {
      return null;
    }

    if (!this.safeEqual(username, expectedUsername)) {
      return null;
    }

    if (!this.safeEqual(password, expectedPassword)) {
      return null;
    }

    return { username: expectedUsername };
  }

  private safeEqual(input: string, expected: string): boolean {
    const inputBuffer = Buffer.from(input, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');

    if (inputBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return timingSafeEqual(inputBuffer, expectedBuffer);
  }
}


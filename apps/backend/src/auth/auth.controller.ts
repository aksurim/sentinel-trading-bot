import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

interface LoginRequest {
  username: string;
  password: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() credentials: LoginRequest): { access_token: string } {
    const result = this.authService.login(credentials.username, credentials.password);

    if (!result) {
      throw new UnauthorizedException('Credenciais invalidas');
    }

    return result;
  }
}


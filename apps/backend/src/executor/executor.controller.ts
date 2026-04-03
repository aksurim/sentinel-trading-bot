import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ExecutorService } from './executor.service';

class SetExecutorModeDto {
  mode!: 'SIMULADO' | 'REAL';
}

@UseGuards(JwtAuthGuard)
@Controller('executor')
export class ExecutorController {
  constructor(private readonly executorService: ExecutorService) {}

  @Get('mode')
  getMode() {
    return {
      success: true,
      ...this.executorService.getOperationMode(),
    };
  }

  @Post('mode')
  setMode(@Body() body: SetExecutorModeDto) {
    const requestedMode = body.mode === 'REAL' ? 'REAL' : 'SIMULADO';
    return this.executorService.setOperationMode(requestedMode);
  }
}


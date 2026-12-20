import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from '../../entities/user.entity';
import { Public } from '../../common/roles.decorator';

const SERVICE_NAME = 'modern-ledger-copilot-api';
const VERSION = '1.0.0';

@Controller()
export class HealthController {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
  ) {}

  @Public()
  @Get('health')
  async health() {
    let database = 'DOWN';
    try {
      await this.users.query('SELECT 1');
      database = 'UP';
    } catch {
      database = 'DOWN';
    }
    return {
      status: database === 'UP' ? 'UP' : 'DEGRADED',
      service: SERVICE_NAME,
      version: VERSION,
      database,
    };
  }
}

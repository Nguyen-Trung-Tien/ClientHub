import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { Public } from '../../common/decorators/public.decorator';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Health check for API and PostgreSQL' })
  async check(): Promise<{ status: string; db: string; timestamp: string }> {
    await this.db.execute(sql`SELECT 1`);
    return {
      status: 'ok',
      db: 'up',
      timestamp: new Date().toISOString(),
    };
  }
}

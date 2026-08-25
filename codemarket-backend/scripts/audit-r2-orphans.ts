import { NestFactory } from '@nestjs/core';
import { R2OrphanAuditCliModule } from '../src/storage/r2-orphan-audit-cli.module';
import { R2OrphanAuditService } from '../src/storage/r2-orphan-audit.service';

function numericFlag(name: string) {
  const prefix = `--${name}=`;
  const value = process.argv.find((argument) => argument.startsWith(prefix));
  if (!value) return undefined;
  const parsed = Number(value.slice(prefix.length));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return parsed;
}

async function main() {
  const application = await NestFactory.createApplicationContext(
    R2OrphanAuditCliModule,
    { logger: ['log', 'warn', 'error'] },
  );
  try {
    const service = application.get(R2OrphanAuditService);
    const summary = await service.run({
      deleteMode: process.argv.includes('--delete'),
      graceHours: numericFlag('grace-hours'),
      batchSize: numericFlag('batch-size'),
    });
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } finally {
    await application.close();
  }
}

void main().catch((error) => {
  process.stderr.write(
    `R2 orphan audit failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});

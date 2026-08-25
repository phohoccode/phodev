import { NestFactory } from '@nestjs/core';
import { createWriteStream } from 'fs';
import { once } from 'events';
import { resolve } from 'path';
import { R2OrphanAuditCliModule } from '../src/storage/r2-orphan-audit-cli.module';
import { parseR2OrphanAuditCliOptions } from '../src/storage/r2-orphan-audit-cli-options';
import {
  R2OrphanAuditService,
  type R2OrphanCandidateReport,
} from '../src/storage/r2-orphan-audit.service';

async function main() {
  const options = parseR2OrphanAuditCliOptions(process.argv.slice(2));
  process.env.R2_CLEANUP_CLI_MODE = 'true';
  const report = options.reportPath
    ? createCandidateReport(resolve(options.reportPath))
    : undefined;
  const application = await NestFactory.createApplicationContext(
    R2OrphanAuditCliModule,
    { logger: ['log', 'warn', 'error'] },
  );

  try {
    const service = application.get(R2OrphanAuditService);
    const summary = await service.run({
      deleteMode: options.deleteMode,
      graceHours: options.graceHours,
      batchSize: options.batchSize,
      prefix: options.prefix,
      allowPrefixes: options.allowPrefixes,
      denyPrefixes: options.denyPrefixes,
      onCandidate: report?.writeCandidate,
    });
    await report?.finish(summary);
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } catch (error) {
    report?.abort();
    throw error;
  } finally {
    await application.close();
  }
}

function createCandidateReport(path: string) {
  const stream = createWriteStream(path, { flags: 'w', encoding: 'utf8' });
  let first = true;
  stream.write(
    `${JSON.stringify({ version: 1, generatedAt: new Date().toISOString() }).slice(0, -1)},"candidates":[`,
  );

  return {
    async writeCandidate(candidate: R2OrphanCandidateReport) {
      const accepted = stream.write(
        `${first ? '' : ','}\n${JSON.stringify(candidate)}`,
      );
      first = false;
      if (!accepted) await once(stream, 'drain');
    },
    async finish(summary: unknown) {
      stream.end(`\n],"summary":${JSON.stringify(summary)}}\n`);
      await once(stream, 'finish');
    },
    abort() {
      stream.destroy();
    },
  };
}

void main().catch((error) => {
  process.stderr.write(
    `R2 orphan audit failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});

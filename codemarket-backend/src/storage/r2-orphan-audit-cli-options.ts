export type R2OrphanAuditCliOptions = {
  deleteMode: boolean;
  graceHours?: number;
  batchSize?: number;
  prefix?: string;
  allowPrefixes: string[];
  denyPrefixes: string[];
  reportPath?: string;
};

export function parseR2OrphanAuditCliOptions(
  args: readonly string[],
): R2OrphanAuditCliOptions {
  const olderThan = valueFlag(args, 'older-than');
  const legacyGraceHours = numericFlag(args, 'grace-hours');
  if (olderThan && legacyGraceHours !== undefined) {
    throw new Error('Use either --older-than or --grace-hours, not both.');
  }

  return {
    deleteMode: args.includes('--delete'),
    graceHours: olderThan
      ? durationHours(olderThan)
      : legacyGraceHours,
    batchSize: numericFlag(args, 'batch-size'),
    prefix: valueFlag(args, 'prefix'),
    allowPrefixes: repeatedValueFlags(args, 'allow-prefix'),
    denyPrefixes: repeatedValueFlags(args, 'deny-prefix'),
    reportPath: valueFlag(args, 'report'),
  };
}

function numericFlag(args: readonly string[], name: string) {
  const value = valueFlag(args, name);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return parsed;
}

function valueFlag(args: readonly string[], name: string) {
  const prefix = `--${name}=`;
  const match = args.find((argument) => argument.startsWith(prefix));
  if (!match) return undefined;
  const value = match.slice(prefix.length).trim();
  if (!value) throw new Error(`${name} must not be empty.`);
  return value;
}

function repeatedValueFlags(args: readonly string[], name: string) {
  const prefix = `--${name}=`;
  return args
    .filter((argument) => argument.startsWith(prefix))
    .map((argument) => argument.slice(prefix.length).trim())
    .filter(Boolean);
}

function durationHours(value: string) {
  const match = /^(\d+(?:\.\d+)?)(h|d)$/i.exec(value.trim());
  if (!match) {
    throw new Error('older-than must use a duration such as 24h, 72h, or 7d.');
  }
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('older-than must be a positive duration.');
  }
  return match[2].toLowerCase() === 'd' ? amount * 24 : amount;
}

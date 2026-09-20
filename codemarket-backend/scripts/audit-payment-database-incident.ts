import { Prisma, PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const prisma = new PrismaClient({ log: [] });
const knownIncidentPaymentIds = [
  "cmu9jzzjz0012is1vnslspz3u",
  "cmu9jbo7d000eis1vb74yinej",
];

type ColumnRow = {
  tableName: string;
  ordinalPosition: bigint | number;
  columnName: string;
  columnType: string;
  isNullable: string;
  columnDefault: string | null;
  extra: string;
};

type AppliedMigrationRow = {
  migrationName: string;
  checksum: string;
  finishedAt: Date | null;
  rolledBackAt: Date | null;
  appliedStepsCount: bigint | number;
};

type IncidentPaymentStateRow = {
  paymentId: string;
  [key: string]: unknown;
};

function json(value: unknown) {
  return JSON.stringify(
    value,
    (_key, item) => (typeof item === "bigint" ? item.toString() : item),
    2,
  );
}

function safeDatabaseIdentity() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is required");
  const url = new URL(raw);
  return {
    host: url.hostname,
    port: url.port || "3306",
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    connectionLimit: url.searchParams.get("connection_limit"),
    poolTimeout: url.searchParams.get("pool_timeout"),
  };
}

function localMigrationChecksums() {
  const migrationsDirectory = join(process.cwd(), "prisma", "migrations");
  if (!existsSync(migrationsDirectory)) {
    throw new Error("Local prisma/migrations directory is unavailable");
  }

  return new Map(
    readdirSync(migrationsDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const migrationSql = join(
          migrationsDirectory,
          entry.name,
          "migration.sql",
        );
        if (!existsSync(migrationSql)) {
          throw new Error(`Missing migration.sql for ${entry.name}`);
        }
        const checksum = createHash("sha256")
          .update(readFileSync(migrationSql))
          .digest("hex");
        return [entry.name, checksum] as const;
      }),
  );
}

async function migrationChecksumAudit() {
  const local = localMigrationChecksums();
  const applied = await prisma.$queryRaw<AppliedMigrationRow[]>(Prisma.sql`
    SELECT
      migration_name AS migrationName,
      checksum,
      finished_at AS finishedAt,
      rolled_back_at AS rolledBackAt,
      applied_steps_count AS appliedStepsCount
    FROM _prisma_migrations
    ORDER BY migration_name
  `);
  const appliedByName = new Map(applied.map((row) => [row.migrationName, row]));

  return {
    localMigrationCount: local.size,
    appliedMigrationCount: applied.length,
    missingInDatabase: [...local.keys()].filter(
      (name) => !appliedByName.has(name),
    ),
    missingLocally: applied
      .map((row) => row.migrationName)
      .filter((name) => !local.has(name)),
    checksumMismatches: applied
      .filter(
        (row) =>
          local.has(row.migrationName) &&
          local.get(row.migrationName) !== row.checksum,
      )
      .map((row) => row.migrationName),
    incompleteOrRolledBack: applied
      .filter(
        (row) =>
          row.finishedAt === null ||
          row.rolledBackAt !== null ||
          Number(row.appliedStepsCount) < 1,
      )
      .map((row) => row.migrationName),
  };
}

async function knownIncidentPaymentInternalState() {
  const payments = await prisma.$queryRaw<IncidentPaymentStateRow[]>(Prisma.sql`
    SELECT
      payments.id AS paymentId,
      payments.order_id AS orderId,
      CAST(payments.status AS CHAR) AS paymentStatus,
      CAST(orders.status AS CHAR) AS orderStatus,
      CAST(payments.method AS CHAR) AS paymentMethod,
      payments.provider,
      payments.order_code AS orderCode,
      JSON_UNQUOTE(JSON_EXTRACT(payments.provider_data, '$.status')) AS storedProviderStatus,
      JSON_UNQUOTE(JSON_EXTRACT(payments.provider_data, '$.reconciliationState')) AS storedReconciliationState,
      payments.paid_at AS paymentPaidAt,
      orders.paid_at AS orderPaidAt,
      payments.updated_at AS paymentUpdatedAt,
      orders.updated_at AS orderUpdatedAt,
      (
        SELECT COUNT(*)
        FROM seller_transactions
        WHERE seller_transactions.payment_id = payments.id
      ) AS sellerTransactionCount,
      (
        SELECT COUNT(*)
        FROM coupon_redemptions
        WHERE coupon_redemptions.order_id = payments.order_id
          AND coupon_redemptions.status = 'consumed'
      ) AS consumedCouponCount,
      (
        SELECT COUNT(*)
        FROM order_items
        WHERE order_items.order_id = payments.order_id
      ) AS orderItemCount
    FROM payments
    INNER JOIN orders ON orders.id = payments.order_id
    WHERE payments.id IN (${Prisma.join(knownIncidentPaymentIds)})
    ORDER BY payments.id
  `);
  const foundIds = new Set(payments.map((payment) => payment.paymentId));

  return {
    authoritativeProviderStateQueried: false,
    requestedPaymentIds: knownIncidentPaymentIds,
    missingPaymentIds: knownIncidentPaymentIds.filter(
      (paymentId) => !foundIds.has(paymentId),
    ),
    payments,
  };
}

async function section<T>(name: string, operation: () => Promise<T>) {
  try {
    const result = await operation();
    return { name, ok: true, result };
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "UNKNOWN")
        : "UNKNOWN";
    return {
      name,
      ok: false,
      errorCode: /^P\d{4}$/.test(code) ? code : "UNKNOWN",
    };
  }
}

async function main() {
  const identity = safeDatabaseIdentity();
  const connectivity = await section("connectivity", () =>
    prisma.$queryRaw(Prisma.sql`SELECT 1 AS reachable`),
  );
  if (!connectivity.ok) {
    process.stdout.write(
      `${json({
        event: "production_payment_database_incident_read_only_audit",
        generatedAt: new Date().toISOString(),
        database: identity,
        integrityState: "INCOMPLETE",
        schemaDrift: null,
        migrationDrift: null,
        corruptionFound: null,
        sections: [connectivity],
      })}\n`,
    );
    process.exitCode = 2;
    return;
  }
  // Deliberately sequential: this command may run while connection capacity
  // is degraded, so the audit must not create its own burst of DB work.
  const sections = [
    connectivity,
    await section("schema", () =>
      prisma.$queryRaw<ColumnRow[]>(Prisma.sql`
          SELECT
            TABLE_NAME AS tableName,
            ORDINAL_POSITION AS ordinalPosition,
            COLUMN_NAME AS columnName,
            COLUMN_TYPE AS columnType,
            IS_NULLABLE AS isNullable,
            COLUMN_DEFAULT AS columnDefault,
            EXTRA AS extra
          FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME IN (
              'maintenance_settings',
              'roles',
              'users',
              'user_email_deliveries',
              'admin_notification_deliveries'
            )
          ORDER BY TABLE_NAME, ORDINAL_POSITION
        `),
    ),
    await section("schema_contract", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            expected.tableName,
            expected.columnName,
            expected.expectedKind,
            columns.DATA_TYPE AS actualDataType,
            columns.COLUMN_TYPE AS actualColumnType,
            columns.COLUMN_DEFAULT AS actualDefault,
            CASE
              WHEN columns.COLUMN_NAME IS NULL THEN 'MISSING'
              WHEN expected.expectedKind = 'BOOLEAN_TINYINT'
                AND columns.DATA_TYPE = 'tinyint'
                AND columns.COLUMN_TYPE = 'tinyint(1)' THEN 'MATCH'
              WHEN expected.expectedKind = 'ROLE_ENUM'
                AND columns.COLUMN_TYPE = 'enum(''user'',''seller'',''admin'')' THEN 'MATCH'
              WHEN expected.expectedKind = 'VARCHAR_191'
                AND columns.COLUMN_TYPE = 'varchar(191)' THEN 'MATCH'
              WHEN expected.expectedKind = 'INT'
                AND columns.DATA_TYPE IN ('int', 'integer') THEN 'MATCH'
              WHEN expected.expectedKind = 'USER_EMAIL_STATUS_ENUM'
                AND columns.COLUMN_TYPE = 'enum(''PENDING'',''PROCESSING'',''SENT'',''FAILED'',''SKIPPED'')' THEN 'MATCH'
              WHEN expected.expectedKind = 'ADMIN_STATUS_ENUM'
                AND columns.COLUMN_TYPE = 'enum(''PENDING'',''PROCESSING'',''SENT'',''FAILED'',''SKIPPED'')' THEN 'MATCH'
              ELSE 'DRIFT'
            END AS schemaState
          FROM (
            SELECT 'maintenance_settings' AS tableName, 'enabled' AS columnName, 'BOOLEAN_TINYINT' AS expectedKind
            UNION ALL SELECT 'roles', 'name', 'ROLE_ENUM'
            UNION ALL SELECT 'users', 'role_id', 'VARCHAR_191'
            UNION ALL SELECT 'user_email_deliveries', 'attempts', 'INT'
            UNION ALL SELECT 'user_email_deliveries', 'status', 'USER_EMAIL_STATUS_ENUM'
            UNION ALL SELECT 'admin_notification_deliveries', 'attempts', 'INT'
            UNION ALL SELECT 'admin_notification_deliveries', 'status', 'ADMIN_STATUS_ENUM'
          ) expected
          LEFT JOIN information_schema.COLUMNS columns
            ON columns.TABLE_SCHEMA = DATABASE()
            AND columns.TABLE_NAME = expected.tableName
            AND columns.COLUMN_NAME = expected.columnName
          ORDER BY expected.tableName, expected.columnName
        `),
    ),
    await section("migration_history", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            COUNT(*) AS migrationCount,
            SUM(CASE WHEN finished_at IS NULL OR rolled_back_at IS NOT NULL THEN 1 ELSE 0 END) AS incompleteOrRolledBack,
            MAX(finished_at) AS latestFinishedAt
          FROM _prisma_migrations
        `),
    ),
    await section("migration_checksum_audit", migrationChecksumAudit),
    await section(
      "known_incident_payment_internal_state",
      knownIncidentPaymentInternalState,
    ),
    await section("maintenance_integrity", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            COUNT(*) AS totalRows,
            SUM(CASE WHEN CAST(enabled AS CHAR) NOT IN ('0', '1') THEN 1 ELSE 0 END) AS invalidEnabled,
            SUM(CASE WHEN CAST(enabled AS CHAR) LIKE '%@%' THEN 1 ELSE 0 END) AS emailShapedEnabled
          FROM maintenance_settings
        `),
    ),
    await section("maintenance_invalid_row_samples", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            \`key\` AS rowId,
            CASE
              WHEN CAST(enabled AS CHAR) LIKE '%@%' THEN 'EMAIL_SHAPED_BOOLEAN'
              ELSE 'INVALID_BOOLEAN'
            END AS issue
          FROM maintenance_settings
          WHERE CAST(enabled AS CHAR) NOT IN ('0', '1')
          ORDER BY \`key\`
          LIMIT 100
        `),
    ),
    await section("role_integrity", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            COUNT(*) AS totalRows,
            SUM(CASE WHEN CAST(name AS CHAR) NOT IN ('user', 'seller', 'admin') THEN 1 ELSE 0 END) AS invalidRoleNames,
            SUM(CASE WHEN CAST(name AS CHAR) LIKE '%@%' THEN 1 ELSE 0 END) AS emailShapedRoleNames
          FROM roles
        `),
    ),
    await section("role_invalid_row_samples", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            roles.id AS rowId,
            CASE
              WHEN CAST(roles.name AS CHAR) LIKE '%@%' THEN 'EMAIL_SHAPED_ROLE'
              ELSE 'INVALID_ROLE'
            END AS issue,
            COUNT(users.id) AS impactedUserCount
          FROM roles
          LEFT JOIN users ON users.role_id = roles.id
          WHERE CAST(roles.name AS CHAR) NOT IN ('user', 'seller', 'admin')
          GROUP BY roles.id, roles.name
          ORDER BY roles.id
          LIMIT 100
        `),
    ),
    await section("user_email_delivery_integrity", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            COUNT(*) AS totalRows,
            SUM(CASE WHEN CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$' OR CAST(attempts AS SIGNED) < 0 THEN 1 ELSE 0 END) AS invalidAttempts,
            SUM(CASE WHEN CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED') THEN 1 ELSE 0 END) AS invalidStatuses
          FROM user_email_deliveries
        `),
    ),
    await section("user_email_delivery_invalid_row_samples", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            id AS rowId,
            CASE
              WHEN CAST(attempts AS CHAR) REGEXP '^c[a-z0-9]{20,}$' THEN 'CUID_SHAPED_ATTEMPTS'
              WHEN CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$' OR CAST(attempts AS SIGNED) < 0 THEN 'INVALID_ATTEMPTS'
              ELSE NULL
            END AS attemptsIssue,
            CASE
              WHEN CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED') THEN 'INVALID_STATUS'
              ELSE NULL
            END AS statusIssue
          FROM user_email_deliveries
          WHERE CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$'
             OR CAST(attempts AS SIGNED) < 0
             OR CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED')
          ORDER BY id
          LIMIT 100
        `),
    ),
    await section("admin_notification_delivery_integrity", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            COUNT(*) AS totalRows,
            SUM(CASE WHEN CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$' OR CAST(attempts AS SIGNED) < 0 THEN 1 ELSE 0 END) AS invalidAttempts,
            SUM(CASE WHEN CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED') THEN 1 ELSE 0 END) AS invalidStatuses
          FROM admin_notification_deliveries
        `),
    ),
    await section("admin_notification_delivery_invalid_row_samples", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            id AS rowId,
            CASE
              WHEN CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$' OR CAST(attempts AS SIGNED) < 0 THEN 'INVALID_ATTEMPTS'
              ELSE NULL
            END AS attemptsIssue,
            CASE
              WHEN CAST(status AS CHAR) REGEXP '^[0-9]+$' THEN 'INTEGER_SHAPED_STATUS'
              WHEN CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED') THEN 'INVALID_STATUS'
              ELSE NULL
            END AS statusIssue
          FROM admin_notification_deliveries
          WHERE CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$'
             OR CAST(attempts AS SIGNED) < 0
             OR CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED')
          ORDER BY id
          LIMIT 100
        `),
    ),
    await section("cross_table_invalid_value_fingerprints", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT
            SHA2(invalid.valueText, 256) AS valueFingerprint,
            COUNT(*) AS occurrenceCount,
            GROUP_CONCAT(DISTINCT invalid.sourceField ORDER BY invalid.sourceField) AS sourceFields
          FROM (
            SELECT CAST(enabled AS CHAR) AS valueText, 'maintenance_settings.enabled' AS sourceField
            FROM maintenance_settings
            WHERE CAST(enabled AS CHAR) NOT IN ('0', '1')
            UNION ALL
            SELECT CAST(name AS CHAR), 'roles.name'
            FROM roles
            WHERE CAST(name AS CHAR) NOT IN ('user', 'seller', 'admin')
            UNION ALL
            SELECT CAST(attempts AS CHAR), 'user_email_deliveries.attempts'
            FROM user_email_deliveries
            WHERE CAST(attempts AS CHAR) NOT REGEXP '^[0-9]+$' OR CAST(attempts AS SIGNED) < 0
            UNION ALL
            SELECT CAST(status AS CHAR), 'admin_notification_deliveries.status'
            FROM admin_notification_deliveries
            WHERE CAST(status AS CHAR) NOT IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED')
          ) invalid
          GROUP BY SHA2(invalid.valueText, 256)
          HAVING COUNT(*) > 1
          ORDER BY occurrenceCount DESC, valueFingerprint
          LIMIT 100
        `),
    ),
    await section("connection_capacity", () =>
      prisma.$queryRaw(Prisma.sql`
          SELECT VARIABLE_NAME AS variableName, VARIABLE_VALUE AS variableValue
          FROM performance_schema.global_variables
          WHERE VARIABLE_NAME IN ('max_connections', 'max_user_connections')
          UNION ALL
          SELECT VARIABLE_NAME AS variableName, VARIABLE_VALUE AS variableValue
          FROM performance_schema.global_status
          WHERE VARIABLE_NAME IN (
            'Threads_connected',
            'Threads_running',
            'Max_used_connections',
            'Aborted_connects'
          )
        `),
    ),
  ];
  const incomplete = sections.some((item) => !item.ok);
  const rowsFor = (name: string) => {
    const item = sections.find((candidate) => candidate.name === name);
    if (!item?.ok || !Array.isArray(item.result)) return [];
    return item.result as Array<Record<string, unknown>>;
  };
  const resultFor = (name: string) => {
    const item = sections.find((candidate) => candidate.name === name);
    if (!item?.ok || Array.isArray(item.result)) return undefined;
    return item.result as Record<string, unknown>;
  };
  const schemaDrift = rowsFor("schema_contract").some(
    (row) => row.schemaState !== "MATCH",
  );
  const migrationAudit = resultFor("migration_checksum_audit");
  const migrationDrift = [
    "missingInDatabase",
    "missingLocally",
    "checksumMismatches",
    "incompleteOrRolledBack",
  ].some(
    (field) =>
      Array.isArray(migrationAudit?.[field]) &&
      (migrationAudit?.[field] as unknown[]).length > 0,
  );
  const corruptionFound = [
    "maintenance_invalid_row_samples",
    "role_invalid_row_samples",
    "user_email_delivery_invalid_row_samples",
    "admin_notification_delivery_invalid_row_samples",
  ].some((name) => rowsFor(name).length > 0);
  const integrityState = incomplete
    ? "INCOMPLETE"
    : schemaDrift || migrationDrift || corruptionFound
      ? "FINDINGS_PRESENT"
      : "NO_FINDINGS";
  const output = {
    event: "production_payment_database_incident_read_only_audit",
    generatedAt: new Date().toISOString(),
    database: identity,
    integrityState,
    schemaDrift,
    migrationDrift,
    corruptionFound,
    corruptRowSampleLimit: 100,
    sections,
  };

  process.stdout.write(`${json(output)}\n`);
  if (incomplete) process.exitCode = 2;
  else if (schemaDrift || migrationDrift || corruptionFound)
    process.exitCode = 3;
}

main()
  .catch((error) => {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "UNKNOWN")
        : "UNKNOWN";
    process.stderr.write(
      `${json({ event: "incident_audit_failed", errorCode: code })}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

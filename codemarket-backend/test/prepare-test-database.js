const { spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");

async function main() {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
  if (!testDatabaseUrl) {
    throw new Error(
      "TEST_DATABASE_URL is required. Use .env.test.example as a template and provide the variable in the shell or CI.",
    );
  }

  const parsed = new URL(testDatabaseUrl);
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (
    parsed.protocol !== "mysql:" ||
    !/^[A-Za-z0-9_]+_test$/.test(databaseName)
  ) {
    throw new Error(
      "Refusing to prepare database: MySQL database name must end with _test.",
    );
  }

  const maintenanceUrl = new URL(testDatabaseUrl);
  maintenanceUrl.pathname = "/mysql";
  const prisma = new PrismaClient({ datasourceUrl: maintenanceUrl.toString() });
  try {
    await prisma.$executeRawUnsafe(
      `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await prisma.$disconnect();
  }

  const prismaCli = require.resolve("prisma/build/index.js");
  const migration = spawnSync(
    process.execPath,
    [prismaCli, "migrate", "deploy"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      encoding: "utf8",
      stdio: "inherit",
    },
  );
  if (migration.error) throw migration.error;
  if (migration.status !== 0) {
    throw new Error(
      `Test database migration failed with code ${migration.status}`,
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

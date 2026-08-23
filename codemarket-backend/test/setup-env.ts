const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  throw new Error(
    "TEST_DATABASE_URL is required. Integration tests never fall back to DATABASE_URL.",
  );
}

const parsedTestDatabaseUrl = new URL(testDatabaseUrl);
const testDatabaseName = decodeURIComponent(
  parsedTestDatabaseUrl.pathname.replace(/^\//, ""),
);

if (
  parsedTestDatabaseUrl.protocol !== "mysql:" ||
  !/^[A-Za-z0-9_]+_test$/.test(testDatabaseName)
) {
  throw new Error(
    "TEST_DATABASE_URL must be a MySQL database whose name ends with _test.",
  );
}

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.PLATFORM_COMMISSION_RATE = "10";
process.env.SELLER_TRANSACTION_HOLD_DAYS = "7";
process.env.SELLER_TRANSACTION_RELEASE_WORKER_ENABLED = "false";
process.env.COUPON_RESERVATION_MINUTES = "15";

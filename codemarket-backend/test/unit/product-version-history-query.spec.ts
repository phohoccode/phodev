import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import {
  DEFAULT_VERSION_HISTORY_LIMIT,
  MAX_VERSION_HISTORY_LIMIT,
  ProductVersionHistoryQueryDto,
} from "../../src/common/dto/product-version-history-query.dto";

describe("ProductVersionHistoryQueryDto", () => {
  it("uses a stable first-page default", async () => {
    const query = plainToInstance(ProductVersionHistoryQueryDto, {});

    await expect(validate(query)).resolves.toHaveLength(0);
    expect(query).toMatchObject({
      page: 1,
      limit: DEFAULT_VERSION_HISTORY_LIMIT,
    });
  });

  it("transforms numeric query strings and accepts the maximum limit", async () => {
    const query = plainToInstance(ProductVersionHistoryQueryDto, {
      page: "2",
      limit: String(MAX_VERSION_HISTORY_LIMIT),
    });

    await expect(validate(query)).resolves.toHaveLength(0);
    expect(query).toMatchObject({ page: 2, limit: MAX_VERSION_HISTORY_LIMIT });
  });

  it("rejects limits above the maximum", async () => {
    const query = plainToInstance(ProductVersionHistoryQueryDto, {
      page: "1",
      limit: String(MAX_VERSION_HISTORY_LIMIT + 1),
    });

    const errors = await validate(query);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: "limit" }),
      ]),
    );
  });
});

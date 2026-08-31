import { NotFoundException } from "@nestjs/common";
import { DevAuthController } from "../../src/auth/dev-auth.controller";

describe("DevAuthController production isolation", () => {
  it("rejects dev-login outside development before loading a user", async () => {
    const configService = {
      get: jest.fn().mockReturnValue("production"),
    };
    const usersService = {
      findByEmailWithPassword: jest.fn(),
    };
    const authService = {
      issueTokensForUserId: jest.fn(),
    };
    const controller = new DevAuthController(
      configService as any,
      authService as any,
      usersService as any,
    );

    await expect(controller.login()).rejects.toBeInstanceOf(NotFoundException);
    expect(usersService.findByEmailWithPassword).not.toHaveBeenCalled();
    expect(authService.issueTokensForUserId).not.toHaveBeenCalled();
  });
});

import { CouponsService } from "../../src/coupons/coupons.service";
import { MessengerHandoffService } from "../../src/messenger/messenger-handoff.service";

describe("database performance regressions", () => {
  it("limits global coupon expiration cleanup to one batch per request", async () => {
    const transaction = jest.fn((callback) => callback({}));
    const service = new CouponsService({ $transaction: transaction } as never);
    const expireBatch = jest
      .spyOn(service as never, "expireReservationBatch" as never)
      .mockResolvedValue({
        selectedCount: 100,
        expiredCount: 100,
        realtimeNotifications: [],
      } as never);

    await expect(service.expireReservations()).resolves.toBe(100);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(expireBatch).toHaveBeenCalledTimes(1);
  });

  it("reads a Messenger conversation without updating the polled row", async () => {
    const conversation = {
      id: "conversation-1",
      pageId: "page-1",
      status: "AI_ACTIVE",
    };
    const findUnique = jest.fn().mockResolvedValue(conversation);
    const findMany = jest.fn().mockResolvedValue([]);
    const update = jest.fn();
    const service = new MessengerHandoffService(
      {
        messengerConversation: { findUnique, update },
        messengerMessage: { findMany },
      } as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.getConversation("conversation-1", { limit: 50 }),
    ).resolves.toMatchObject({ id: "conversation-1", messages: [] });

    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });
});

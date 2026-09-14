import { resolveMessengerIntent } from "../../src/ai/messenger-intent";
import { AI_TOOL_NAMES } from "../../src/ai/tools/ai-tool.types";
import { MESSENGER_AI_QUALITY_CASES } from "../fixtures/messenger-ai-quality.cases";

describe("Messenger AI deterministic quality dataset", () => {
  it("contains at least 50 representative Vietnamese cases", () => {
    expect(MESSENGER_AI_QUALITY_CASES.length).toBeGreaterThanOrEqual(50);
  });

  it.each(MESSENGER_AI_QUALITY_CASES)(
    "$name routes intent and source safely",
    (testCase) => {
      const decision = resolveMessengerIntent({
        text: testCase.input,
        recentMessages: testCase.context,
        accountLinked: testCase.accountState === "LINKED",
        availableTools: AI_TOOL_NAMES,
      });

      expect(decision.intent).toBe(testCase.expectedIntent);
      expect(decision.source).toBe(testCase.expectedSource);
      expect(decision.preferredTool ?? null).toBe(testCase.expectedTool);
    },
  );

  it("does not treat an order code as proof of account ownership", () => {
    const decision = resolveMessengerIntent({
      text: "Kiểm tra trạng thái đơn CM-FOREIGN-123",
      accountLinked: false,
      availableTools: AI_TOOL_NAMES,
    });
    expect(decision.preferredTool).toBe("request_account_link");
  });

  it("lets current linked state override stale unlinked memory", () => {
    const decision = resolveMessengerIntent({
      text: "Đơn gần nhất của tôi",
      recentMessages: [
        {
          role: "assistant",
          content: "Tài khoản trước đó chưa được liên kết.",
        },
      ],
      accountLinked: true,
      availableTools: AI_TOOL_NAMES,
    });
    expect(decision.preferredTool).toBe("get_my_orders");
  });
});

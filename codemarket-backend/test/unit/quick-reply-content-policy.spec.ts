import {
  containsBlockedContact,
  detectBlockedContactReason,
} from "../../src/chat/content-policy.util";
import { ChatService } from "../../src/chat/chat.service";

describe("chat contact/link policy", () => {
  const allowedTechnicalText = [
    "readme.md",
    " readme.md ",
    "readme . md",
    "README.md",
    "package.json",
    "next.config.js",
    "vite.config.ts",
    ".env.example",
    "localhost",
    "localhost:3000",
    "127.0.0.1",
    "127.0.0.1:3000",
    "/app/products",
    "/dashboard",
    "/admin",
    "relative/path",
    "src/components/Button.tsx",
    "docs.example",
    "my-domain",
    "file.name",
    "version.1.2.3",
    "v1.2.3",
    "price: 310000",
    "order: 123456",
    "ticket: 20260914",
    "image.png",
    "config.yaml",
    "docker-compose.yml",
    ".env",
    "Dockerfile",
    "@nestjs/common",
    "@types/node",
    "@radix-ui/react-dialog",
    "@tailwindcss/forms",
    "npm install",
    "npm run build",
    "Prisma schema",
    "API endpoint",
  ];

  it.each(allowedTechnicalText)("allows technical text: %s", (value) => {
    expect(containsBlockedContact(value)).toBe(false);
  });

  it.each([
    "test@example.com",
    "hello@example.com",
    "support@example.com",
    "test.user@example.com",
    "user+tag@example.com",
    "0123456789",
    "0901234567",
    "090 123 4567",
    "090-123-4567",
    "(+84) 901234567",
    "+84901234567",
    "https://example.com",
    "http://example.com",
    "www.example.com",
    "example.com",
    "https://example.com/path",
    "https://sub.example.com/path",
    "http://sub.example.com",
    "foo.co.uk",
    "sub.example.dev",
    "zalo.me/support",
    "t.me/example",
    "wa.me/84901234567",
    "facebook.com/example",
    "instagram.com/example",
    "example dot com",
    "example(.)com",
    "example chấm com",
    "user [at] example.com",
    "09 01 23 45 67",
  ])("blocks prohibited content: %s", (value) => {
    expect(containsBlockedContact(value)).toBe(true);
  });

  it("categorizes contact and external-link violations without exposing content", () => {
    expect(detectBlockedContactReason("test@example.com")).toBe("CONTACT");
    expect(detectBlockedContactReason("0901234567")).toBe("CONTACT");
    expect(detectBlockedContactReason("https://example.com")).toBe(
      "EXTERNAL_LINK",
    );
    expect(detectBlockedContactReason("readme.md")).toBeNull();
  });

  it.each([
    "Bạn xem readme.md nhé",
    "Chạy npm install rồi mở readme.md",
    "Bạn mở file readme.md\nđể biết cách cài đặt.",
  ])("allows mixed technical content: %s", (value) => {
    expect(containsBlockedContact(value)).toBe(false);
  });

  it.each([
    ["Hướng dẫn readme.md", "Xem file này.", false],
    ["Liên hệ support@example.com", "...", true],
    ["Hướng dẫn", "https://example.com", true],
  ])(
    "applies the same policy to title and content: %s",
    (title, content, blocked) => {
      expect(containsBlockedContact(`${title}\n${content}`)).toBe(blocked);
    },
  );

  it.each([
    "Bạn xem https://example.com nhé",
    "Liên hệ test@example.com để hỗ trợ",
    "Chạy npm install, sau đó gửi email test@example.com",
    "https://example.com\n/path",
  ])("blocks mixed prohibited content: %s", (value) => {
    expect(containsBlockedContact(value)).toBe(true);
  });

  it("allows the reported quick-reply save case through the service", async () => {
    const created = {
      id: "reply-1",
      sellerId: "seller-1",
      title: "Hướng dẫn cài đặt",
      content: "readme.md",
      sortOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const tx = {
      $queryRaw: jest.fn(),
      quickReply: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue(created),
      },
    };
    const prisma = {
      sellerProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: "seller-1" }),
      },
      $transaction: jest.fn(async (work: (value: typeof tx) => unknown) =>
        work(tx),
      ),
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as any;
    const service = new ChatService(
      prisma,
      {} as any,
      {} as any,
      { assertApproved: jest.fn() } as any,
      {} as any,
    );

    await expect(
      service.createQuickReply("seller-user", {
        title: "Hướng dẫn cài đặt",
        content: "readme.md",
      }),
    ).resolves.toMatchObject({ content: "readme.md" });
    expect(tx.quickReply.create).toHaveBeenCalledWith({
      data: {
        sellerId: "seller-1",
        title: "Hướng dẫn cài đặt",
        content: "readme.md",
        sortOrder: 0,
      },
    });

    await expect(
      service.createQuickReply("seller-user", {
        title: "Hướng dẫn",
        content: "https://example.com",
      }),
    ).rejects.toThrow(
      "Tin nhắn mẫu chứa thông tin liên hệ hoặc liên kết ngoài và không được phép lưu.",
    );
    expect(prisma.auditLog.create).toHaveBeenLastCalledWith({
      data: {
        actorId: "seller-user",
        action: "quick_reply.validation_rejected",
        entityType: "quick_reply",
        entityId: undefined,
        metadata: { sellerId: "seller-1", reason: "EXTERNAL_LINK" },
      },
    });
    expect(tx.quickReply.create).toHaveBeenCalledTimes(1);
  });
});

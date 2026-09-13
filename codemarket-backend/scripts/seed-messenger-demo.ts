import "dotenv/config";
import {
  MessengerConversationStatus,
  MessengerHandoffReason,
  MessengerLinkStatus,
  MessengerMessageDeliveryStatus,
  MessengerMessageDirection,
  MessengerMessageRole,
  MessengerMessageSenderType,
  Prisma,
  PrismaClient,
  RoleName,
} from "@prisma/client";

const FIXTURE_PREFIX = "demo-messenger-";
const FIXTURE_PAGE_ID = "demo-messenger-page";
const FAKE_USER_DOMAIN = "local.invalid";

const demoUsers = [
  {
    id: `${FIXTURE_PREFIX}user-linked`,
    email: `messenger.demo.user@${FAKE_USER_DOMAIN}`,
    username: "messenger-demo-user",
    fullName: "Nguyễn An Demo",
  },
  {
    id: `${FIXTURE_PREFIX}user-qa`,
    email: `messenger.qa@${FAKE_USER_DOMAIN}`,
    username: "messenger-demo-qa",
    fullName: "Trần Minh Test",
  },
  {
    id: `${FIXTURE_PREFIX}user-long-name`,
    email: `messenger.longname@${FAKE_USER_DOMAIN}`,
    username: "messenger-demo-long-name",
    fullName: "Nguyễn Hoàng Minh Anh Demo Messenger",
  },
] as const;

type DemoUserKey = (typeof demoUsers)[number]["id"];
type DemoSender = "CUSTOMER" | "AI" | "ADMIN" | "SYSTEM";

type DemoMessage = {
  sender: DemoSender;
  text: string;
};

type DemoConversationSpec = {
  key: string;
  status: MessengerConversationStatus;
  userId?: DemoUserKey;
  lastMessageMinutesAgo: number;
  handoffReason?: MessengerHandoffReason;
  summary: string;
  messages?: DemoMessage[];
  longHistory?: boolean;
  longMessage?: boolean;
};

type DemoMessageRecord = {
  id: string;
  conversationId: string;
  pageId: string;
  direction: MessengerMessageDirection;
  role: MessengerMessageRole;
  senderType: MessengerMessageSenderType;
  type: string;
  text: string;
  deliveryStatus: MessengerMessageDeliveryStatus;
  occurredAt: Date;
  clientMessageId: null;
  createdAt: Date;
  updatedAt: Date;
};

type DemoConversationRecord = {
  id: string;
  pageId: string;
  psid: string;
  userId: string | null;
  status: MessengerConversationStatus;
  linkStatus: MessengerLinkStatus;
  summary: string;
  summaryUpdatedAt: Date | null;
  summaryRevision: number;
  summaryThroughMessageId: string | null;
  lastIntent: string | null;
  lastMessageAt: Date;
  linkedAt: Date | null;
  revokedAt: Date | null;
  assignedAdminId: string | null;
  handoffReason: MessengerHandoffReason | null;
  handoffSummary: string | null;
  handoffVersion: number;
  handoffRequestedAt: Date | null;
  claimedAt: Date | null;
  firstHumanResponseAt: Date | null;
  humanEndedAt: Date | null;
  adminLastReadAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type DemoFixture = {
  spec: DemoConversationSpec;
  conversation: DemoConversationRecord;
  messages: DemoMessageRecord[];
};

const longSupportMessage = [
  "Mình đã thanh toán đơn hàng source code Next.js vào sáng nay nhưng chưa tải được tệp. ",
  "Trang đơn hàng báo thanh toán thành công, còn nút tải xuống thì cứ quay lại màn hình cũ. ",
  "Mình đã đăng xuất rồi đăng nhập lại, thử thêm trên một trình duyệt khác và kiểm tra thư mục tải xuống. ",
  "Mạng hiện ổn định, các tệp khác tải bình thường; nhờ nhân viên kiểm tra quyền truy cập của đơn giúp mình. ",
  "Nếu cần mình có thể gửi mã đơn trong phần chat riêng, nhưng xin đừng đăng thông tin thanh toán công khai. ",
]
  .join("")
  .repeat(2);

const demoConversationSpecs: DemoConversationSpec[] = [
  {
    key: "conversation-001-ai-search-unlinked",
    status: MessengerConversationStatus.AI_ACTIVE,
    lastMessageMinutesAgo: 3,
    summary: "Khách chưa liên kết tài khoản và đang tìm source code Next.js.",
    messages: [
      { sender: "CUSTOMER", text: "Xin chào" },
      { sender: "AI", text: "Xin chào! Tôi có thể hỗ trợ gì cho bạn?" },
      { sender: "CUSTOMER", text: "Tôi muốn tìm source code Next.js" },
      {
        sender: "AI",
        text: "Mình có thể giúp bạn tìm các source code Next.js theo loại dự án, tính năng và ngân sách mong muốn.",
      },
    ],
  },
  {
    key: "conversation-002-ai-linked",
    status: MessengerConversationStatus.AI_ACTIVE,
    userId: demoUsers[0].id,
    lastMessageMinutesAgo: 40,
    summary: "Khách đã liên kết tài khoản và hỏi cách xem đơn hàng.",
    messages: [
      { sender: "CUSTOMER", text: "Mình muốn kiểm tra đơn hàng gần đây." },
      {
        sender: "AI",
        text: "Mình sẽ hướng dẫn bạn xem trạng thái đơn hàng trong tài khoản CodeMarket.",
      },
      { sender: "CUSTOMER", text: "Cảm ơn bạn." },
    ],
  },
  {
    key: "conversation-003-ai-long-customer-name",
    status: MessengerConversationStatus.AI_ACTIVE,
    userId: demoUsers[2].id,
    lastMessageMinutesAgo: 85,
    summary: "Hội thoại có tên khách hàng dài để kiểm tra bố cục.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Mình đang tìm mẫu dashboard quản lý bán hàng.",
      },
      {
        sender: "AI",
        text: "Bạn có thể cho mình biết công nghệ hoặc tính năng ưu tiên không?",
      },
    ],
  },
  {
    key: "conversation-004-ai-long-history",
    status: MessengerConversationStatus.HUMAN_ACTIVE,
    userId: demoUsers[1].id,
    lastMessageMinutesAgo: 8,
    handoffReason: MessengerHandoffReason.PRODUCT_ISSUE,
    summary:
      "Lịch sử dài để kiểm tra phân trang, cuộn, fullscreen và composer.",
    longHistory: true,
  },
  {
    key: "conversation-005-ai-payment-help",
    status: MessengerConversationStatus.AI_ACTIVE,
    lastMessageMinutesAgo: 290,
    summary: "Khách hỏi phương thức thanh toán được hỗ trợ.",
    messages: [
      { sender: "CUSTOMER", text: "Mình có thể thanh toán bằng cách nào?" },
      {
        sender: "AI",
        text: "Bạn có thể xem các phương thức thanh toán đang được hỗ trợ tại bước thanh toán của CodeMarket.",
      },
    ],
  },
  {
    key: "conversation-006-ai-source-code",
    status: MessengerConversationStatus.AI_ACTIVE,
    lastMessageMinutesAgo: 1440,
    summary:
      "Tin nhắn dự phòng AI đã lưu như hội thoại lịch sử để kiểm tra copy.",
    messages: [
      { sender: "CUSTOMER", text: "Có mẫu website portfolio không?" },
      {
        sender: "AI",
        text: "Hiện tại trợ lý tự động đang tạm thời không phản hồi được. Bạn vui lòng thử lại sau hoặc chờ nhân viên hỗ trợ.",
      },
    ],
  },
  {
    key: "conversation-007-waiting-order",
    status: MessengerConversationStatus.HUMAN_REQUIRED,
    handoffReason: MessengerHandoffReason.CUSTOMER_REQUEST,
    lastMessageMinutesAgo: 4,
    summary: "Khách yêu cầu nhân viên kiểm tra đơn hàng.",
    messages: [
      { sender: "CUSTOMER", text: "Tôi cần nhân viên hỗ trợ về đơn hàng." },
      {
        sender: "SYSTEM",
        text: "Mình đã chuyển yêu cầu tới nhân viên hỗ trợ.",
      },
      { sender: "CUSTOMER", text: "Mình đang chờ được kiểm tra giúp." },
    ],
  },
  {
    key: "conversation-008-waiting-download",
    status: MessengerConversationStatus.HUMAN_REQUIRED,
    handoffReason: MessengerHandoffReason.PRODUCT_ISSUE,
    lastMessageMinutesAgo: 13,
    summary: "Khách chưa tải được tệp sau khi thanh toán.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Mình chưa nhận được file sau khi thanh toán.",
      },
      { sender: "SYSTEM", text: "Yêu cầu hỗ trợ đã được ghi nhận." },
      { sender: "CUSTOMER", text: "Nhờ nhân viên kiểm tra quyền tải xuống." },
    ],
  },
  {
    key: "conversation-009-waiting-refund",
    status: MessengerConversationStatus.HUMAN_REQUIRED,
    userId: demoUsers[0].id,
    handoffReason: MessengerHandoffReason.REFUND_ISSUE,
    lastMessageMinutesAgo: 28,
    summary: "Khách cần nhân viên giải thích chính sách hoàn tiền.",
    messages: [
      { sender: "CUSTOMER", text: "Mình muốn hỏi về yêu cầu hoàn tiền." },
      {
        sender: "SYSTEM",
        text: "Mình đã chuyển nội dung tới nhân viên hỗ trợ.",
      },
      { sender: "CUSTOMER", text: "Mong được hướng dẫn thêm." },
    ],
  },
  {
    key: "conversation-010-waiting-account",
    status: MessengerConversationStatus.HUMAN_REQUIRED,
    handoffReason: MessengerHandoffReason.ACCOUNT_ISSUE,
    lastMessageMinutesAgo: 65,
    summary: "Khách cần hỗ trợ đăng nhập.",
    messages: [
      { sender: "CUSTOMER", text: "Mình không đăng nhập được vào tài khoản." },
      { sender: "SYSTEM", text: "Yêu cầu đã được chuyển tới nhân viên." },
      { sender: "CUSTOMER", text: "Mình sẵn sàng xác minh qua kênh bảo mật." },
    ],
  },
  {
    key: "conversation-011-waiting-linked-test",
    status: MessengerConversationStatus.HUMAN_REQUIRED,
    userId: demoUsers[1].id,
    handoffReason: MessengerHandoffReason.CUSTOMER_REQUEST,
    lastMessageMinutesAgo: 130,
    summary: "Tài khoản đã liên kết, khách muốn gặp nhân viên.",
    messages: [
      { sender: "CUSTOMER", text: "Cho mình gặp nhân viên hỗ trợ nhé." },
      {
        sender: "SYSTEM",
        text: "Mình đã chuyển yêu cầu tới nhân viên hỗ trợ.",
      },
      { sender: "CUSTOMER", text: "Cảm ơn, mình sẽ chờ." },
    ],
  },
  {
    key: "conversation-012-waiting-unread",
    status: MessengerConversationStatus.HUMAN_REQUIRED,
    handoffReason: MessengerHandoffReason.PAYMENT_ISSUE,
    lastMessageMinutesAgo: 195,
    summary:
      "Nhiều tin nhắn khách chờ nhân viên; unread được suy ra từ trạng thái.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Mình đã thử thanh toán nhưng chưa rõ kết quả.",
      },
      { sender: "CUSTOMER", text: "Trang vẫn đang hiển thị trạng thái chờ." },
      {
        sender: "SYSTEM",
        text: "Yêu cầu hỗ trợ đã được chuyển tới nhân viên.",
      },
      { sender: "CUSTOMER", text: "Nhờ kiểm tra giúp mình khi có thể." },
    ],
  },
  {
    key: "conversation-013-human-active-download",
    status: MessengerConversationStatus.HUMAN_ACTIVE,
    userId: demoUsers[0].id,
    handoffReason: MessengerHandoffReason.PRODUCT_ISSUE,
    lastMessageMinutesAgo: 6,
    summary: "Nhân viên đang kiểm tra lỗi tải tệp; composer có thể trả lời.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Tôi không tải được file sau khi thanh toán.",
      },
      { sender: "ADMIN", text: "Chào bạn, mình đang kiểm tra đơn hàng." },
      { sender: "CUSTOMER", text: "Cảm ơn, mình sẽ chờ thông tin." },
    ],
  },
  {
    key: "conversation-014-human-active-linked",
    status: MessengerConversationStatus.HUMAN_ACTIVE,
    userId: demoUsers[1].id,
    handoffReason: MessengerHandoffReason.CUSTOMER_REQUEST,
    lastMessageMinutesAgo: 35,
    summary: "Nhân viên đang hỗ trợ tài khoản đã liên kết.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Mình muốn hỏi về quyền truy cập source code.",
      },
      {
        sender: "ADMIN",
        text: "Mình đang kiểm tra quyền truy cập trong tài khoản.",
      },
    ],
  },
  {
    key: "conversation-015-human-active-long-message",
    status: MessengerConversationStatus.HUMAN_ACTIVE,
    handoffReason: MessengerHandoffReason.PRODUCT_ISSUE,
    lastMessageMinutesAgo: 110,
    summary: "Tin nhắn hỗ trợ dài để kiểm tra ngắt dòng trong khung chat.",
    longMessage: true,
    messages: [
      { sender: "CUSTOMER", text: longSupportMessage },
      {
        sender: "ADMIN",
        text: "Mình đã ghi nhận thông tin và đang kiểm tra giúp bạn.",
      },
    ],
  },
  {
    key: "conversation-016-human-active-reply",
    status: MessengerConversationStatus.HUMAN_ACTIVE,
    userId: demoUsers[2].id,
    handoffReason: MessengerHandoffReason.CUSTOMER_REQUEST,
    lastMessageMinutesAgo: 310,
    summary: "Nhân viên đang hỗ trợ khách có tên hiển thị dài.",
    messages: [
      { sender: "CUSTOMER", text: "Mình cần tư vấn về mẫu dashboard." },
      {
        sender: "ADMIN",
        text: "Mình sẽ gửi bạn thông tin phù hợp ngay tại đây.",
      },
    ],
  },
  {
    key: "conversation-017-paused-ai",
    status: MessengerConversationStatus.PAUSED,
    lastMessageMinutesAgo: 360,
    summary: "Hội thoại AI đang tạm dừng để thử trạng thái bật lại.",
    messages: [
      { sender: "CUSTOMER", text: "Mình muốn tạm dừng trao đổi một lúc." },
      { sender: "AI", text: "Được nhé, bạn có thể tiếp tục khi sẵn sàng." },
    ],
  },
  {
    key: "conversation-018-paused-linked",
    status: MessengerConversationStatus.PAUSED,
    userId: demoUsers[0].id,
    lastMessageMinutesAgo: 920,
    summary: "Hội thoại tài khoản đã liên kết đang tạm dừng.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Mình sẽ quay lại sau khi xem thêm thông tin.",
      },
      { sender: "AI", text: "Mình vẫn sẵn sàng hỗ trợ bạn sau." },
    ],
  },
  {
    key: "conversation-019-paused-support",
    status: MessengerConversationStatus.PAUSED,
    lastMessageMinutesAgo: 2880,
    summary: "Hội thoại hỗ trợ đã tạm dừng.",
    messages: [
      { sender: "CUSTOMER", text: "Mình đã nhận được hướng dẫn, cảm ơn." },
      { sender: "SYSTEM", text: "Cuộc trò chuyện hiện đang tạm dừng." },
    ],
  },
  {
    key: "conversation-020-paused-older",
    status: MessengerConversationStatus.PAUSED,
    lastMessageMinutesAgo: 5760,
    summary: "Hội thoại cũ đang tạm dừng.",
    messages: [
      { sender: "CUSTOMER", text: "Mình cần thêm thời gian để kiểm tra." },
      { sender: "AI", text: "Không sao, bạn có thể nhắn lại khi cần." },
    ],
  },
  {
    key: "conversation-021-closed-simple",
    status: MessengerConversationStatus.CLOSED,
    handoffReason: MessengerHandoffReason.CUSTOMER_REQUEST,
    lastMessageMinutesAgo: 7400,
    summary: "Phiên hỗ trợ đã kết thúc sau khi khách xác nhận.",
    messages: [
      { sender: "CUSTOMER", text: "Mình cần hỏi về tài liệu cài đặt." },
      {
        sender: "SYSTEM",
        text: "Yêu cầu đã được chuyển tới nhân viên hỗ trợ.",
      },
      {
        sender: "ADMIN",
        text: "Tài liệu hướng dẫn nằm trong thư mục docs của sản phẩm.",
      },
      { sender: "CUSTOMER", text: "Mình đã tìm thấy rồi, cảm ơn." },
      { sender: "SYSTEM", text: "Phiên hỗ trợ đã kết thúc." },
      { sender: "CUSTOMER", text: "Chúc bạn một ngày tốt lành." },
    ],
  },
  {
    key: "conversation-022-closed-longer",
    status: MessengerConversationStatus.CLOSED,
    userId: demoUsers[1].id,
    handoffReason: MessengerHandoffReason.PAYMENT_ISSUE,
    lastMessageMinutesAgo: 10200,
    summary: "Hội thoại đã đóng với lịch sử trao đổi đầy đủ.",
    messages: [
      {
        sender: "CUSTOMER",
        text: "Thanh toán của mình có được ghi nhận chưa?",
      },
      {
        sender: "ADMIN",
        text: "Mình đã kiểm tra, giao dịch đã được ghi nhận.",
      },
      { sender: "CUSTOMER", text: "Mình đã thấy đơn hàng trong tài khoản." },
      {
        sender: "ADMIN",
        text: "Bạn có thể mở trang đơn hàng để tải sản phẩm.",
      },
      { sender: "CUSTOMER", text: "Mọi thứ đã ổn rồi." },
      { sender: "SYSTEM", text: "Phiên hỗ trợ đã kết thúc." },
    ],
  },
  {
    key: "conversation-023-closed-older",
    status: MessengerConversationStatus.CLOSED,
    lastMessageMinutesAgo: 4320,
    summary: "Hội thoại đã kết thúc vài ngày trước.",
    messages: [
      { sender: "CUSTOMER", text: "Mình muốn hỏi cách tải bản cập nhật." },
      {
        sender: "ADMIN",
        text: "Bạn vào đơn hàng và tải phiên bản mới nhất nhé.",
      },
      { sender: "CUSTOMER", text: "Mình đã tải được, cảm ơn." },
      { sender: "SYSTEM", text: "Phiên hỗ trợ đã kết thúc." },
      { sender: "CUSTOMER", text: "Đã rõ." },
    ],
  },
  {
    key: "conversation-024-closed-linked",
    status: MessengerConversationStatus.CLOSED,
    userId: demoUsers[2].id,
    handoffReason: MessengerHandoffReason.PRODUCT_ISSUE,
    lastMessageMinutesAgo: 10080,
    summary: "Tài khoản đã liên kết, phiên hỗ trợ cũ đã kết thúc.",
    messages: [
      { sender: "CUSTOMER", text: "Mình cần trợ giúp cấu hình dự án." },
      {
        sender: "ADMIN",
        text: "Mình đã gửi hướng dẫn cấu hình trong hội thoại.",
      },
      { sender: "CUSTOMER", text: "Hướng dẫn rất hữu ích." },
      { sender: "SYSTEM", text: "Phiên hỗ trợ đã kết thúc." },
    ],
  },
];

const demoUserIds = demoUsers.map(({ id }) => id);
const demoUserEmailById = new Map(
  demoUsers.map(({ id, email }) => [id, email]),
);

export type DemoSeedEnvironment = {
  nodeEnv?: string;
  appEnv?: string;
  environment?: string;
  vercelEnv?: string;
  render?: string;
  railwayEnvironment?: string;
  databaseUrl?: string;
};

function isLocalHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1"
  );
}

export function assertSafeDemoSeedEnvironment(env: DemoSeedEnvironment): void {
  const signals = [
    env.nodeEnv,
    env.appEnv,
    env.environment,
    env.vercelEnv,
    env.railwayEnvironment,
  ]
    .filter(Boolean)
    .map((value) => value!.trim().toLowerCase());
  if (
    signals.some((value) => /(^|[-_])prod(uction)?($|[-_])/.test(value)) ||
    env.render?.trim().toLowerCase() === "true"
  ) {
    throw new Error("Refusing to run Messenger demo fixtures in production.");
  }

  const nodeEnv = env.nodeEnv?.trim().toLowerCase();
  if (nodeEnv !== "development" && nodeEnv !== "test") {
    throw new Error(
      "Refusing to run: set NODE_ENV to development or test for Messenger demo fixtures.",
    );
  }

  if (!env.databaseUrl) {
    throw new Error("Refusing to run: DATABASE_URL is not configured.");
  }

  let database: URL;
  try {
    database = new URL(env.databaseUrl);
  } catch {
    throw new Error(
      "Refusing to run: DATABASE_URL is not a valid database URL.",
    );
  }
  if (database.protocol !== "mysql:" && database.protocol !== "mariadb:") {
    throw new Error(
      "Refusing to run: demo fixtures require a MySQL/MariaDB URL.",
    );
  }

  const databaseName = decodeURIComponent(database.pathname.replace(/^\//, ""));
  if (!databaseName) {
    throw new Error(
      "Refusing to run: DATABASE_URL does not identify a database.",
    );
  }
  if (/prod(uction)?/i.test(databaseName)) {
    throw new Error(
      "Refusing to run: DATABASE_URL identifies a production database.",
    );
  }

  const hostname = database.hostname.toLowerCase();
  if (/(?:^|[._-])prod(?:uction)?(?:[._-]|$)/.test(hostname)) {
    throw new Error("Refusing to run against a production database host.");
  }
  if (/(?:^|\.)(?:render\.com|onrender\.com|railway\.app)$/.test(hostname)) {
    throw new Error(
      "Refusing to run against a managed production database host.",
    );
  }
  const explicitDevEnvironment = [env.appEnv, env.environment].some((value) =>
    ["development", "dev", "test"].includes(value?.trim().toLowerCase() ?? ""),
  );
  const explicitlyNamedDevDatabase =
    /(?:^|[_-])(dev|development|test|qa|local)(?:$|[_-])/i.test(databaseName);
  if (
    !isLocalHost(hostname) &&
    !explicitDevEnvironment &&
    !explicitlyNamedDevDatabase
  ) {
    throw new Error(
      "Refusing to run against a remote database without an explicit DEV/TEST environment or database name.",
    );
  }
}

function makeLongHistory(): DemoMessage[] {
  return Array.from({ length: 120 }, (_, index) => {
    const turn = index % 4;
    if (turn === 0) {
      return {
        sender: "CUSTOMER" as const,
        text: `Mình cần thêm thông tin về bước ${Math.floor(index / 4) + 1} trong quá trình cài đặt source code.`,
      };
    }
    if (turn === 1) {
      return {
        sender: "AI" as const,
        text: "Mình đã ghi nhận câu hỏi. Bạn có thể kiểm tra hướng dẫn đi kèm trong thư mục docs.",
      };
    }
    if (turn === 2) {
      return {
        sender: "CUSTOMER" as const,
        text: "Mình đã thử theo hướng dẫn nhưng vẫn cần nhân viên kiểm tra giúp một bước.",
      };
    }
    return {
      sender: "ADMIN" as const,
      text: "Mình đã tiếp nhận và đang kiểm tra cấu hình cùng bạn.",
    };
  });
}

function messageStatus(sender: DemoSender): {
  direction: MessengerMessageDirection;
  role: MessengerMessageRole;
  senderType: MessengerMessageSenderType;
  deliveryStatus: MessengerMessageDeliveryStatus;
} {
  if (sender === "CUSTOMER") {
    return {
      direction: MessengerMessageDirection.INBOUND,
      role: MessengerMessageRole.USER,
      senderType: MessengerMessageSenderType.CUSTOMER,
      deliveryStatus: MessengerMessageDeliveryStatus.RECEIVED,
    };
  }
  return {
    direction: MessengerMessageDirection.OUTBOUND,
    role: MessengerMessageRole.ASSISTANT,
    senderType: MessengerMessageSenderType[sender],
    deliveryStatus: MessengerMessageDeliveryStatus.SENT,
  };
}

export function buildDemoFixtures(now: Date, adminId: string): DemoFixture[] {
  return demoConversationSpecs.map((spec, conversationIndex) => {
    const sequence = String(100001 + conversationIndex).padStart(6, "0");
    const conversationId = `${FIXTURE_PREFIX}conversation-${sequence}`;
    const templates = spec.longHistory
      ? makeLongHistory()
      : [...(spec.messages ?? [])];
    if (spec.longMessage && templates[0]) {
      templates[0] = { ...templates[0], text: longSupportMessage };
    }

    const lastMessageAt = new Date(
      now.getTime() - spec.lastMessageMinutesAgo * 60_000,
    );
    const messageStepMs = spec.longHistory ? 5 * 60_000 : 3 * 60_000;
    const messages = templates.map((template, index): DemoMessageRecord => {
      const createdAt = new Date(
        lastMessageAt.getTime() -
          (templates.length - index - 1) * messageStepMs,
      );
      const sender = messageStatus(template.sender);
      return {
        id: `${FIXTURE_PREFIX}message-${sequence}-${String(index + 1).padStart(3, "0")}`,
        conversationId,
        pageId: FIXTURE_PAGE_ID,
        ...sender,
        type: "TEXT",
        text: template.text,
        occurredAt: createdAt,
        clientMessageId: null,
        createdAt,
        updatedAt: createdAt,
      };
    });

    const handoffRequestedAt = spec.handoffReason
      ? (messages[0]?.createdAt ?? lastMessageAt)
      : null;
    const claimedAt =
      spec.status === MessengerConversationStatus.HUMAN_ACTIVE
        ? new Date((handoffRequestedAt ?? lastMessageAt).getTime() + 60_000)
        : null;
    const firstHumanMessage = messages.find(
      ({ senderType }) => senderType === MessengerMessageSenderType.ADMIN,
    );
    const linked = Boolean(spec.userId);
    const ended = spec.status === MessengerConversationStatus.CLOSED;

    const conversation: DemoConversationRecord = {
      id: conversationId,
      pageId: FIXTURE_PAGE_ID,
      psid: `${FIXTURE_PREFIX}psid-${sequence}`,
      userId: spec.userId ?? null,
      status: spec.status,
      linkStatus: linked
        ? MessengerLinkStatus.LINKED
        : MessengerLinkStatus.UNLINKED,
      summary: spec.summary,
      summaryUpdatedAt: now,
      summaryRevision: 1,
      summaryThroughMessageId: messages[messages.length - 1]?.id ?? null,
      lastIntent: null,
      lastMessageAt,
      linkedAt: linked ? (messages[0]?.createdAt ?? lastMessageAt) : null,
      revokedAt: null,
      assignedAdminId:
        spec.status === MessengerConversationStatus.HUMAN_ACTIVE
          ? adminId
          : null,
      handoffReason: spec.handoffReason ?? null,
      handoffSummary: spec.handoffReason ? spec.summary : null,
      handoffVersion: spec.handoffReason ? 1 : 0,
      handoffRequestedAt,
      claimedAt,
      firstHumanResponseAt: firstHumanMessage?.createdAt ?? null,
      humanEndedAt: ended ? lastMessageAt : null,
      adminLastReadAt: null,
      createdAt: messages[0]?.createdAt ?? lastMessageAt,
      updatedAt: now,
    };
    return { spec, conversation, messages };
  });
}

export function getFixtureConversationWhere(): Prisma.MessengerConversationWhereInput {
  return { id: { startsWith: FIXTURE_PREFIX }, pageId: FIXTURE_PAGE_ID };
}

export function getFixtureUserWhere(): Prisma.UserWhereInput {
  return {
    id: { in: demoUserIds },
    email: { endsWith: `@${FAKE_USER_DOMAIN}` },
    username: { startsWith: "messenger-demo-" },
  };
}

async function clearDemoFixtures(
  prisma: Prisma.TransactionClient | PrismaClient,
): Promise<{ conversations: number; messages: number; users: number }> {
  const existing = await prisma.messengerConversation.findMany({
    where: getFixtureConversationWhere(),
    select: { id: true },
  });
  const ids = existing.map(({ id }) => id);
  const deletedMessages = ids.length
    ? await prisma.messengerMessage.deleteMany({
        where: { conversationId: { in: ids } },
      })
    : { count: 0 };
  const deletedConversations = await prisma.messengerConversation.deleteMany({
    where: getFixtureConversationWhere(),
  });

  let deletedUsers = 0;
  for (const userId of demoUserIds) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        username: true,
        sellerProfile: { select: { id: true } },
        cart: { select: { id: true } },
        _count: {
          select: {
            orders: true,
            payments: true,
            reviews: true,
            downloads: true,
            productReports: true,
            resolvedReports: true,
            buyerDisputes: true,
            disputeComments: true,
            resolvedDisputes: true,
            processedPayouts: true,
            uploadedPayoutProofs: true,
            resolvedPayoutIssues: true,
            refreshTokens: true,
            passwordResetTokens: true,
            emailVerificationTokens: true,
            auditLogs: true,
            createdAnnouncements: true,
            buyerConversations: true,
            sentMessages: true,
            conversationReports: true,
            lockedConversations: true,
            couponRedemptions: true,
            couponUserUsages: true,
            requestedRefunds: true,
            processedRefunds: true,
            notifications: true,
            emailDeliveries: true,
            shopFollowEmailDigestItems: true,
            notificationPreferences: true,
            identities: true,
            followedShops: true,
            walletAdjustmentsPerformed: true,
            messengerConversations: true,
            assignedMessengerConversations: true,
            messengerPageSettingsUpdated: true,
          },
        },
      },
    });
    if (!user || user.email !== demoUserEmailById.get(userId)) continue;
    const hasExternalRelations =
      Boolean(user.sellerProfile || user.cart) ||
      Object.values(user._count).some((count) => count > 0);
    if (hasExternalRelations) continue;
    const result = await prisma.user.deleteMany({
      where: {
        id: user.id,
        email: user.email,
        username: user.username,
      },
    });
    deletedUsers += result.count;
  }

  return {
    conversations: deletedConversations.count,
    messages: deletedMessages.count,
    users: deletedUsers,
  };
}

async function seedDemoFixtures(prisma: PrismaClient): Promise<{
  fixtures: DemoFixture[];
  cleanup: { conversations: number; messages: number; users: number };
}> {
  const [userRole, admin] = await Promise.all([
    prisma.role.findUnique({
      where: { name: RoleName.user },
      select: { id: true },
    }),
    prisma.user.findFirst({
      where: {
        role: { is: { name: RoleName.admin } },
        status: "active",
        deletedAt: null,
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  if (!userRole) {
    throw new Error(
      "A user role must exist before Messenger demo fixtures can be seeded.",
    );
  }
  if (!admin) {
    throw new Error(
      "An active local admin is required to create actionable HUMAN_ACTIVE fixtures.",
    );
  }

  const now = new Date();
  const fixtures = buildDemoFixtures(now, admin.id);
  const cleanup = await prisma.$transaction(async (transaction) => {
    const removed = await clearDemoFixtures(transaction);
    for (const user of demoUsers) {
      await transaction.user.create({
        data: {
          id: user.id,
          email: user.email,
          username: user.username,
          fullName: user.fullName,
          passwordHash: null,
          roleId: userRole.id,
          emailVerified: true,
          emailVerifiedAt: now,
          status: "active",
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
    for (const fixture of fixtures) {
      await transaction.messengerConversation.create({
        data: fixture.conversation,
      });
      await transaction.messengerMessage.createMany({ data: fixture.messages });
    }
    return removed;
  });

  return { fixtures, cleanup };
}

function assertEnvironmentFromProcess(): void {
  assertSafeDemoSeedEnvironment({
    nodeEnv: process.env.NODE_ENV,
    appEnv: process.env.APP_ENV,
    environment: process.env.ENVIRONMENT,
    vercelEnv: process.env.VERCEL_ENV,
    render: process.env.RENDER,
    railwayEnvironment: process.env.RAILWAY_ENVIRONMENT_NAME,
    databaseUrl: process.env.DATABASE_URL,
  });
}

async function run(): Promise<void> {
  assertEnvironmentFromProcess();
  const args = process.argv.slice(2);
  const clearOnly = args.length === 1 && args[0] === "--clear";
  const reset =
    args.length === 0 || (args.length === 1 && args[0] === "--reset");
  if (!clearOnly && !reset) {
    throw new Error(
      "Supported usage: seed-messenger-demo.ts [--reset|--clear].",
    );
  }

  console.log("Messenger demo seed is DEV/TEST only.");
  const prisma = new PrismaClient();
  try {
    if (clearOnly) {
      const removed = await prisma.$transaction((transaction) =>
        clearDemoFixtures(transaction),
      );
      console.log(
        `Messenger demo fixtures cleared. Conversations: ${removed.conversations}; messages: ${removed.messages}; unused fake users: ${removed.users}.`,
      );
      return;
    }

    const { fixtures, cleanup } = await seedDemoFixtures(prisma);
    const counts = fixtures.reduce(
      (summary, fixture) => {
        summary[fixture.spec.status] += 1;
        summary.linked +=
          fixture.conversation.linkStatus === MessengerLinkStatus.LINKED
            ? 1
            : 0;
        summary.unlinked +=
          fixture.conversation.linkStatus === MessengerLinkStatus.UNLINKED
            ? 1
            : 0;
        summary.messages += fixture.messages.length;
        return summary;
      },
      {
        [MessengerConversationStatus.AI_ACTIVE]: 0,
        [MessengerConversationStatus.HUMAN_REQUIRED]: 0,
        [MessengerConversationStatus.HUMAN_ACTIVE]: 0,
        [MessengerConversationStatus.PAUSED]: 0,
        [MessengerConversationStatus.CLOSED]: 0,
        linked: 0,
        unlinked: 0,
        messages: 0,
      },
    );
    console.log("Messenger demo seed completed.");
    console.log(`Conversations: ${fixtures.length}`);
    console.log(`Messages: ${counts.messages}`);
    console.log(`AI active: ${counts[MessengerConversationStatus.AI_ACTIVE]}`);
    console.log(
      `Waiting human: ${counts[MessengerConversationStatus.HUMAN_REQUIRED]}`,
    );
    console.log(
      `Human active: ${counts[MessengerConversationStatus.HUMAN_ACTIVE]}`,
    );
    console.log(`Paused: ${counts[MessengerConversationStatus.PAUSED]}`);
    console.log(`Resolved: ${counts[MessengerConversationStatus.CLOSED]}`);
    console.log(
      `Unread conversations (derived): ${counts[MessengerConversationStatus.HUMAN_REQUIRED]}`,
    );
    console.log(`Linked: ${counts.linked}; unlinked: ${counts.unlinked}`);
    console.log(
      `Previous fixture rows replaced: ${cleanup.conversations} conversations, ${cleanup.messages} messages.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const detail =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : "Unknown error";
    console.error(`Messenger demo seed failed. ${detail}`);
    process.exitCode = 1;
  });
}

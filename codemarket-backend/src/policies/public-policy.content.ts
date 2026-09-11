import type { PublicPolicyDocument } from "./public-policy.types";

// Transitional backend source for public AI/API consumers. The matching public
// frontend pages must be migrated to consume this source to remove duplication.
export const PUBLIC_POLICIES: Record<
  PublicPolicyDocument["kind"],
  PublicPolicyDocument
> = {
  warranty: {
    kind: "warranty",
    version: "2026-08-23",
    title: "Chính sách hỗ trợ và bảo hành sản phẩm số",
    summary:
      "CodeMarket không áp dụng một thời hạn bảo hành cố định cho mọi sản phẩm số; phạm vi hỗ trợ phải phù hợp với mô tả công khai của từng sản phẩm.",
    publicPath: "/seller-policy#trach-nhiem-ho-tro",
    sections: [
      {
        id: "pham-vi-ho-tro",
        title: "Phạm vi hỗ trợ",
        content:
          "Người bán cần nêu rõ yêu cầu cài đặt, phiên bản, phần phụ thuộc, hướng dẫn sử dụng và giới hạn của sản phẩm trước khi khách thanh toán.",
        keywords: ["phạm vi", "cài đặt", "phiên bản", "hướng dẫn", "phụ thuộc"],
      },
      {
        id: "thoi-han",
        title: "Thời hạn hỗ trợ",
        content:
          "Nền tảng không công bố thời hạn hỗ trợ cố định cho mọi sản phẩm. Thời hạn và nội dung hỗ trợ cụ thể cần dựa trên mô tả công khai của sản phẩm.",
        keywords: ["thời hạn", "bao lâu", "bảo hành", "hỗ trợ"],
      },
      {
        id: "thong-tin-nhay-cam",
        title: "An toàn khi nhận hỗ trợ",
        content:
          "Không gửi mật khẩu, OTP, private key, access token, mã PIN hoặc mã bảo mật thẻ qua kênh hỗ trợ.",
        keywords: ["mật khẩu", "otp", "private key", "token", "bảo mật"],
      },
    ],
  },
  refund: {
    kind: "refund",
    version: "2026-08-23",
    title: "Chính sách hoàn tiền",
    summary:
      "Mỗi yêu cầu hoàn tiền cho sản phẩm số được xem xét riêng; việc gửi yêu cầu không đồng nghĩa yêu cầu được chấp thuận tự động.",
    publicPath: "/refund-policy",
    sections: [
      {
        id: "nguyen-tac",
        title: "Nguyên tắc xem xét",
        content:
          "Yêu cầu được xem xét dựa trên đơn hàng, kết quả thanh toán, nội dung sản phẩm, thông tin khách cung cấp và lịch sử xử lý.",
        keywords: ["nguyên tắc", "điều kiện", "xem xét", "được hoàn"],
      },
      {
        id: "truong-hop-xem-xet",
        title: "Trường hợp có thể được xem xét",
        content:
          "Có thể xem xét khi sản phẩm khác đáng kể so với mô tả, không thể tải hoặc sử dụng do lỗi xác minh được, thiếu phần quan trọng đã cam kết, hoặc giao dịch có vấn đề rõ ràng.",
        keywords: ["được hoàn", "lỗi", "không tải", "khác mô tả", "thiếu"],
      },
      {
        id: "truong-hop-tu-choi",
        title: "Trường hợp có thể bị từ chối",
        content:
          "Yêu cầu có thể bị từ chối khi khách đổi ý sau khi nhận hoặc dùng sản phẩm số, không đọc yêu cầu kỹ thuật, thiếu thông tin kiểm tra, cung cấp thông tin sai hoặc có dấu hiệu lạm dụng.",
        keywords: ["từ chối", "đổi ý", "lạm dụng", "không được hoàn"],
      },
      {
        id: "quy-trinh",
        title: "Quy trình xử lý",
        content:
          "Khách gửi yêu cầu cùng mã đơn hàng, lý do và thông tin liên quan. Quản trị viên xem xét và có thể chấp thuận, từ chối hoặc yêu cầu bổ sung thông tin.",
        keywords: ["quy trình", "gửi yêu cầu", "mã đơn", "bằng chứng"],
      },
      {
        id: "thoi-gian",
        title: "Thời gian xử lý",
        content:
          "Thời gian phụ thuộc độ đầy đủ của hồ sơ, quá trình xem xét và phương thức hoàn tiền; nền tảng không cam kết một thời hạn cố định cho mọi trường hợp.",
        keywords: ["thời gian", "bao lâu", "khi nào", "thời hạn"],
      },
      {
        id: "thong-tin-nhan-hoan",
        title: "Thông tin nhận hoàn tiền",
        content:
          "Hoàn tiền thủ công có thể cần tên người nhận, ngân hàng và số tài khoản. Không cung cấp mật khẩu, PIN, OTP hoặc mã bảo mật thẻ.",
        keywords: ["ngân hàng", "số tài khoản", "người nhận", "otp"],
      },
      {
        id: "quyen-tai-xuong",
        title: "Quyền tải sản phẩm sau hoàn tiền",
        content:
          "Khi hoàn tiền hoàn tất, quyền tải sản phẩm của đơn hàng đó có thể bị thu hồi.",
        keywords: ["tải", "download", "quyền truy cập", "sau hoàn tiền"],
      },
    ],
  },
};

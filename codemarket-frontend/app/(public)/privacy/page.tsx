import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy/policy-page";

export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư",
};

export default function PrivacyPage() {
  return (
    <PolicyPage
      title="Chính sách quyền riêng tư"
      updatedAt="31/05/2026"
      intro="Chính sách này mô tả ở mức tổng quan cách CodeMarket dự kiến thu thập và xử lý dữ liệu cần thiết để vận hành marketplace."
      sections={[
        {
          title: "Dữ liệu tài khoản",
          body: "CodeMarket có thể lưu email, tên hiển thị, vai trò tài khoản, trạng thái hồ sơ seller và lịch sử giao dịch để phục vụ đăng nhập, mua hàng, bán hàng và hỗ trợ người dùng.",
        },
        {
          title: "Dữ liệu giao dịch",
          body: "Thông tin đơn hàng, thanh toán giả lập hoặc thanh toán thật trong tương lai, lượt tải xuống và đánh giá sản phẩm có thể được lưu để kiểm tra quyền truy cập và xử lý tranh chấp.",
        },
        {
          title: "Bảo mật",
          body: "Hệ thống nên áp dụng xác thực, phân quyền, cookie bảo mật và kiểm tra quyền tải file. Người dùng vẫn cần chủ động bảo vệ thiết bị, email và mật khẩu cá nhân.",
        },
        {
          title: "Liên hệ",
          body: "Nếu cần yêu cầu kiểm tra, chỉnh sửa hoặc xóa dữ liệu, người dùng có thể liên hệ đội vận hành theo kênh hỗ trợ được công bố trên nền tảng.",
        },
      ]}
    />
  );
}

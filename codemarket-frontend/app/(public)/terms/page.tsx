import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy/policy-page";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng",
};

export default function TermsPage() {
  return (
    <PolicyPage
      title="Điều khoản sử dụng"
      updatedAt="31/05/2026"
      intro="Các điều khoản này mô tả cách người dùng có thể truy cập, mua bán và sử dụng sản phẩm số trên CodeMarket."
      sections={[
        {
          title: "Tài khoản",
          body: "Người dùng cần cung cấp thông tin chính xác khi đăng ký và tự chịu trách nhiệm bảo mật tài khoản của mình. CodeMarket có thể tạm khóa tài khoản nếu phát hiện hành vi gây rủi ro cho hệ thống hoặc người dùng khác.",
        },
        {
          title: "Sản phẩm số",
          body: "Sản phẩm trên marketplace có thể bao gồm source code, template, plugin, dashboard hoặc script. Người bán chịu trách nhiệm mô tả đúng nội dung, công nghệ, giới hạn sử dụng và file bàn giao.",
        },
        {
          title: "Giao dịch",
          body: "Sau khi thanh toán thành công, người mua có thể tải sản phẩm qua khu vực tài khoản. Việc chia sẻ lại file tải xuống cho bên thứ ba có thể bị giới hạn tùy theo điều kiện của từng sản phẩm.",
        },
        {
          title: "Thay đổi điều khoản",
          body: "CodeMarket có thể cập nhật nội dung điều khoản để phù hợp với tính năng mới hoặc yêu cầu vận hành. Các thay đổi quan trọng nên được thông báo rõ trên nền tảng.",
        },
      ]}
    />
  );
}

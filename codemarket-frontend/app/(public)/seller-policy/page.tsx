import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy/policy-page";

export const metadata: Metadata = {
  title: "Chính sách người bán",
};

export default function SellerPolicyPage() {
  return (
    <PolicyPage
      title="Chính sách người bán"
      updatedAt="31/05/2026"
      intro="Chính sách này nêu các nguyên tắc cơ bản dành cho seller khi đăng bán source code, template, plugin và sản phẩm số trên CodeMarket."
      sections={[
        {
          title: "Nội dung đăng bán",
          body: "Seller cần đăng sản phẩm đúng danh mục, mô tả rõ tính năng, công nghệ, hướng dẫn cài đặt, giới hạn sử dụng và các phụ thuộc cần thiết nếu có.",
        },
        {
          title: "Quyền sở hữu",
          body: "Seller chỉ nên đăng sản phẩm do mình sở hữu hoặc có quyền phân phối hợp lệ. Không nên đăng lại source code, asset hoặc plugin vi phạm quyền của bên thứ ba.",
        },
        {
          title: "Duyệt sản phẩm",
          body: "Sản phẩm có thể cần được duyệt trước khi hiển thị công khai. CodeMarket có thể từ chối hoặc ẩn sản phẩm nếu phát hiện mô tả sai, file rủi ro hoặc nội dung không phù hợp.",
        },
        {
          title: "Doanh thu và payout",
          body: "Thông tin doanh thu và payout trong bản MVP có thể là dữ liệu thống kê hoặc xử lý thủ công. Khi tích hợp thanh toán thật, tỷ lệ phí, lịch payout và điều kiện rút tiền cần được công bố riêng.",
        },
      ]}
    />
  );
}

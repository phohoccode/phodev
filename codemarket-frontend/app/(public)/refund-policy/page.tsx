import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Chính sách hoàn tiền",
  description:
    "Cách gửi và xử lý yêu cầu hoàn tiền đối với sản phẩm số tại PHODEV.STORE.",
  path: "/refund-policy",
});

const sections: PolicySection[] = [
  {
    id: "nguyen-tac",
    title: "Nguyên tắc xem xét",
    content: (
      <p>
        Vì sản phẩm trên PHODEV.STORE là sản phẩm số, mỗi yêu cầu hoàn tiền được
        xem xét dựa trên đơn hàng, kết quả thanh toán, nội dung sản phẩm, thông
        tin bạn cung cấp và lịch sử xử lý. Gửi yêu cầu không có nghĩa là yêu cầu
        sẽ được chấp thuận tự động.
      </p>
    ),
  },
  {
    id: "huy-don-va-hoan-tien",
    title: "Phân biệt hủy đơn và hoàn tiền",
    content: (
      <p>
        Hủy đơn áp dụng cho đơn chưa thanh toán theo luồng đơn hàng. Hoàn tiền
        áp dụng cho giao dịch đã thanh toán và cần được xem xét riêng. Hai quy
        trình này không phải là một.
      </p>
    ),
  },
  {
    id: "truong-hop-xem-xet",
    title: "Trường hợp có thể được xem xét",
    content: (
      <ul>
        <li>Sản phẩm khác đáng kể so với mô tả tại thời điểm mua.</li>
        <li>Không thể tải hoặc sử dụng sản phẩm do lỗi có thể xác minh.</li>
        <li>Sản phẩm thiếu phần quan trọng đã được cam kết trong mô tả.</li>
        <li>Giao dịch có vấn đề rõ ràng và có thông tin để kiểm tra.</li>
        <li>Trường hợp khác được quản trị viên đánh giá là có căn cứ phù hợp.</li>
      </ul>
    ),
  },
  {
    id: "truong-hop-tu-choi",
    title: "Trường hợp có thể bị từ chối",
    content: (
      <ul>
        <li>Đổi ý sau khi đã nhận hoặc sử dụng sản phẩm số.</li>
        <li>Không đọc mô tả, yêu cầu kỹ thuật hoặc giới hạn đã công bố.</li>
        <li>Không cung cấp được thông tin cần thiết để kiểm tra vấn đề.</li>
        <li>Cố ý dùng yêu cầu hoàn tiền để nhận sản phẩm mà không thanh toán.</li>
        <li>Gửi yêu cầu trùng lặp, thông tin sai lệch hoặc có dấu hiệu lạm dụng.</li>
      </ul>
    ),
  },
  {
    id: "quy-trinh",
    title: "Quy trình xử lý",
    content: (
      <ol>
        <li>Bạn gửi yêu cầu cùng mã đơn hàng, lý do và thông tin liên quan.</li>
        <li>PHODEV.STORE ghi nhận yêu cầu và kiểm tra điều kiện của giao dịch.</li>
        <li>Quản trị viên xem xét sản phẩm, thanh toán và bằng chứng bạn cung cấp.</li>
        <li>Yêu cầu có thể được chấp thuận, từ chối hoặc cần bổ sung thông tin.</li>
        <li>
          Nếu được chấp thuận, khoản tiền được xử lý thủ công và hoàn tất khi có
          thông tin xác nhận phù hợp.
        </li>
      </ol>
    ),
  },
  {
    id: "thong-tin-nhan-hoan",
    title: "Thông tin nhận hoàn tiền",
    content: (
      <p>
        Việc hoàn tiền thủ công có thể cần tên người nhận, ngân hàng và số tài
        khoản. Bạn chịu trách nhiệm kiểm tra thông tin trước khi gửi. Không cung
        cấp mật khẩu, mã PIN, mã xác nhận một lần hoặc mã bảo mật thẻ qua kênh
        hỗ trợ.
      </p>
    ),
  },
  {
    id: "khoa-thong-tin-va-doi-soat",
    title: "Thông tin nhận tiền và mã tham chiếu",
    content: (
      <p>
        Khi việc xử lý đã bắt đầu, thông tin nhận tiền có thể không còn được
        thay đổi để tránh sai lệch. Giao dịch đã hoàn tất có thể có mã tham
         chiếu để bạn kiểm tra; mã này chỉ xác nhận việc xử lý, không phải mã
        đăng nhập hay mã truy cập tài khoản.
      </p>
    ),
  },
  {
    id: "thoi-gian",
    title: "Thời gian xử lý",
    content: (
      <p>
        Thời gian xử lý phụ thuộc vào mức độ đầy đủ của hồ sơ, quá trình xem xét
        và phương thức hoàn tiền. PHODEV.STORE không cam kết một thời hạn cố
        định cho mọi trường hợp; trạng thái sẽ được cập nhật theo tiến trình
        thực tế.
      </p>
    ),
  },
  {
    id: "coupon-va-uu-dai",
    title: "Mã giảm giá và ưu đãi",
    content: (
      <p>
        Mã giảm giá chỉ áp dụng theo điều kiện của từng mã và từng đơn hàng.
        Việc hủy hoặc hoàn tiền có thể ảnh hưởng đến khả năng dùng lại ưu đãi,
        tùy trạng thái và lịch sử giao dịch. Ưu đãi không tạo thành cam kết hoàn
        tiền tự động.
      </p>
    ),
  },
  {
    id: "anh-huong-den-seller",
    title: "Ảnh hưởng đến giao dịch người bán",
    content: (
      <p>
        Khi hoàn tiền hoàn tất, khoản tiền liên quan trong giao dịch người bán
        có thể được điều chỉnh theo quy tắc vận hành. Người bán không nên coi
        khoản đang chờ hoặc đang bị giữ là doanh thu đã có thể rút.
      </p>
    ),
  },
  {
    id: "tranh-chap",
    title: "Tranh chấp và thông tin bổ sung",
    content: (
      <p>
        Khi có tranh chấp, các bên nên cung cấp mô tả trung thực, tệp hoặc ảnh
        liên quan và trao đổi trong kênh của nền tảng khi phù hợp. Quy định chung
        được nêu tại <Link href="/terms">Điều khoản sử dụng</Link>.
      </p>
    ),
  },
  {
    id: "quyen-tai-xuong",
    title: "Quyền tải sản phẩm sau hoàn tiền",
    content: (
      <p>
        Khi khoản hoàn tiền được hoàn tất, quyền tải xuống của đơn hàng đó có
        thể bị thu hồi theo cơ chế bảo vệ quyền truy cập của nền tảng. Bạn nên
        cân nhắc tác động này trước khi xác nhận yêu cầu hoàn tiền.
      </p>
    ),
  },
  {
    id: "ngan-ngua-lam-dung",
    title: "Ngăn ngừa lạm dụng",
    content: (
      <p>
        PHODEV.STORE có thể hạn chế hoặc từ chối các yêu cầu trùng lặp, thông tin
        sai lệch, bằng chứng bị làm giả hoặc hành vi nhằm chiếm dụng sản phẩm số.
        Điều này không thay thế các quyền và nghĩa vụ khác theo Điều khoản sử
        dụng.
      </p>
    ),
  },
];

export default function RefundPolicyPage() {
  return (
    <PolicyPage
      path="/refund-policy"
      title="Chính sách hoàn tiền"
      intro="Cách PHODEV.STORE tiếp nhận, xem xét và xử lý yêu cầu hủy đơn, hoàn tiền đối với sản phẩm số."
      sections={sections}
    />
  );
}

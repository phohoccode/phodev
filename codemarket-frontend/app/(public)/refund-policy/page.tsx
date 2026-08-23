import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Chính sách hoàn tiền",
  description:
    "Quy trình xem xét hoàn tiền, xử lý thủ công và quyền tải sản phẩm số tại PHODEV.STORE.",
  path: "/refund-policy",
});

const sections: PolicySection[] = [
  {
    id: "nguyen-tac",
    title: "Nguyên tắc xem xét",
    content: (
      <p>
        PHODEV.STORE cung cấp sản phẩm số nên mỗi yêu cầu hoàn tiền được xem xét
        theo đơn hàng, nội dung mô tả, tình trạng thanh toán, lịch sử tải xuống
        và thông tin liên quan. Việc gửi yêu cầu không đồng nghĩa yêu cầu đó
        được chấp thuận tự động.
      </p>
    ),
  },
  {
    id: "huy-don-va-hoan-tien",
    title: "Hủy đơn và hoàn tiền",
    content: (
      <p>
        Đơn chưa thanh toán có thể được hủy theo luồng đơn hàng hiện có. Với
        đơn đã thanh toán, việc hoàn tiền được xử lý riêng sau khi thông tin
        giao dịch và lý do yêu cầu được xem xét.
      </p>
    ),
  },
  {
    id: "truong-hop-xem-xet",
    title: "Trường hợp có thể được xem xét",
    content: (
      <ul>
        <li>Sản phẩm có khác biệt đáng kể so với mô tả tại thời điểm mua.</li>
        <li>Không thể tải hoặc sử dụng sản phẩm do lỗi có thể xác minh.</li>
        <li>Sản phẩm thiếu phần quan trọng đã cam kết trong mô tả.</li>
        <li>
          Trường hợp khác có căn cứ rõ ràng, được đánh giá cùng hồ sơ đơn hàng.
        </li>
      </ul>
    ),
  },
  {
    id: "truong-hop-tu-choi",
    title: "Trường hợp có thể bị từ chối",
    content: (
      <ul>
        <li>Thay đổi nhu cầu sau khi đã nhận và sử dụng sản phẩm số.</li>
        <li>Không đọc kỹ mô tả, yêu cầu kỹ thuật hoặc giới hạn đã công bố.</li>
        <li>Thông tin, chứng cứ không nhất quán hoặc có dấu hiệu lạm dụng.</li>
        <li>
          Yêu cầu phát sinh từ việc sử dụng, chỉnh sửa hoặc triển khai ngoài
          phạm vi mà sản phẩm mô tả.
        </li>
      </ul>
    ),
  },
  {
    id: "quy-trinh",
    title: "Quy trình xử lý",
    content: (
      <ol>
        <li>Người mua gửi yêu cầu kèm mã đơn hàng và mô tả vấn đề.</li>
        <li>Hệ thống ghi nhận lý do và thông tin nhận hoàn tiền cần thiết.</li>
        <li>Quản trị viên xem xét giao dịch, sản phẩm và thông tin liên quan.</li>
        <li>
          Yêu cầu có thể được chấp thuận, từ chối hoặc cần bổ sung thông tin.
        </li>
        <li>
          Nếu được chấp thuận, khoản hoàn được xử lý thủ công và hoàn tất khi
          có thông tin đối soát phù hợp.
        </li>
      </ol>
    ),
  },
  {
    id: "thong-tin-nhan-hoan",
    title: "Thông tin nhận hoàn tiền",
    content: (
      <p>
        Hoàn tiền thủ công dựa trên tên người nhận, ngân hàng và số tài khoản
        do người mua cung cấp. Người mua cần kiểm tra kỹ các thông tin này.
        Không cung cấp mật khẩu, mã OTP, mã PIN hoặc số bảo mật thẻ qua kênh hỗ
        trợ.
      </p>
    ),
  },
  {
    id: "khoa-thong-tin-va-doi-soat",
    title: "Khóa thông tin và đối soát",
    content: (
      <p>
        Khi xử lý hoàn tiền bắt đầu, thông tin nhận tiền có thể không còn được
        thay đổi để hạn chế sai lệch. Giao dịch hoàn tất có thể kèm mã tham
        chiếu để đối soát; mã này chỉ nhằm xác nhận việc xử lý, không phải mã
        truy cập tài khoản.
      </p>
    ),
  },
  {
    id: "thoi-gian",
    title: "Thời gian xử lý",
    content: (
      <p>
        Thời gian xử lý phụ thuộc vào tính đầy đủ của hồ sơ, quá trình xem xét
        và phương thức hoàn tiền. PHODEV.STORE không công bố cam kết thời gian
        cố định cho mọi trường hợp; trạng thái thực tế được cập nhật theo tiến
        trình xử lý đơn hàng.
      </p>
    ),
  },
  {
    id: "coupon-va-uu-dai",
    title: "Mã giảm giá và ưu đãi",
    content: (
      <p>
        Mã giảm giá chỉ áp dụng theo điều kiện của từng mã và từng đơn hàng.
        Việc hủy hoặc hoàn tiền có thể ảnh hưởng đến quyền dùng lại ưu đãi,
        tùy vào trạng thái và lịch sử giao dịch. Ưu đãi không tạo thành cam kết
        hoàn tiền tự động.
      </p>
    ),
  },
  {
    id: "anh-huong-den-seller",
    title: "Ảnh hưởng đến giao dịch người bán",
    content: (
      <p>
        Khi hoàn tiền được hoàn tất, số tiền liên quan có thể được điều chỉnh
        trong giao dịch người bán theo quy tắc vận hành của hệ thống. Người bán
        không nên coi khoản tiền đang chờ hoặc đang bị giữ là doanh thu đã có
        thể rút.
      </p>
    ),
  },
  {
    id: "tranh-chap",
    title: "Tranh chấp và thông tin bổ sung",
    content: (
      <p>
        Nếu có tranh chấp, các bên nên cung cấp mô tả trung thực, tệp hoặc ảnh
        liên quan và trao đổi trong các kênh của nền tảng khi phù hợp. Các quy
        tắc sử dụng chung được nêu tại{" "}
        <Link href="/terms">Điều khoản sử dụng</Link>.
      </p>
    ),
  },
  {
    id: "quyen-tai-xuong",
    title: "Quyền tải sản phẩm sau hoàn tiền",
    content: (
      <p>
        Khi một khoản hoàn tiền được đánh dấu hoàn tất, quyền tải xuống của đơn
        hàng đó có thể bị thu hồi. Người mua cần chủ động lưu ý tác động này
        trước khi xác nhận yêu cầu hoàn tiền.
      </p>
    ),
  },
  {
    id: "ngan-ngua-lam-dung",
    title: "Ngăn ngừa lạm dụng",
    content: (
      <p>
        PHODEV.STORE có thể hạn chế hoặc từ chối xử lý các yêu cầu trùng lặp,
        thông tin sai lệch, chứng cứ bị làm giả hoặc hành vi nhằm chiếm dụng
        sản phẩm số. Việc này không thay thế các quyền và nghĩa vụ khác theo
        Điều khoản sử dụng.
      </p>
    ),
  },
];

export default function RefundPolicyPage() {
  return (
    <PolicyPage
      path="/refund-policy"
      title="Chính sách hoàn tiền"
      intro="Chính sách này giải thích cách PHODEV.STORE tiếp nhận, xem xét và xử lý các yêu cầu hủy đơn, hoàn tiền đối với sản phẩm số."
      sections={sections}
    />
  );
}

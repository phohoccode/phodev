import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Điều khoản sử dụng",
  description:
    "Điều khoản truy cập, mua bán và sử dụng sản phẩm số trên PHODEV.STORE.",
  path: "/terms",
});

const sections: PolicySection[] = [
  {
    id: "pham-vi-ap-dung",
    title: "Phạm vi áp dụng",
    content: (
      <>
        <p>
          Điều khoản này điều chỉnh việc truy cập và sử dụng PHODEV.STORE. Khi
          tiếp tục sử dụng nền tảng, bạn đồng ý tuân thủ các điều khoản đang áp
          dụng.
        </p>
        <p>
          PHODEV.STORE là marketplace cho sản phẩm số dành cho developer, bao
          gồm source code, template, UI kit, plugin, script và các tài nguyên
          số khác được nền tảng cho phép.
        </p>
      </>
    ),
  },
  {
    id: "tai-khoan",
    title: "Tài khoản người dùng",
    content: (
      <>
        <p>
          Bạn chịu trách nhiệm bảo vệ thông tin đăng nhập, không chia sẻ quyền
          truy cập trái phép và cần cung cấp thông tin hợp lệ khi sử dụng dịch
          vụ. Nền tảng hỗ trợ các phương thức xác thực hiện được công bố tại
          thời điểm đăng nhập.
        </p>
        <p>
          PHODEV.STORE có thể hạn chế hoặc tạm ngưng quyền truy cập khi phát
          hiện hành vi bất thường, rủi ro bảo mật hoặc vi phạm điều khoản.
        </p>
      </>
    ),
  },
  {
    id: "buyer-va-seller",
    title: "Vai trò người mua và người bán",
    content: (
      <>
        <p>
          Người mua có thể khám phá sản phẩm, thanh toán, tải sản phẩm đủ điều
          kiện, đánh giá và gửi yêu cầu hỗ trợ, tranh chấp hoặc hoàn tiền khi
          phù hợp.
        </p>
        <p>
          Người bán cần tạo hồ sơ gian hàng, được chấp thuận theo quy trình của
          nền tảng trước khi dùng đầy đủ các chức năng kinh doanh. Việc chấp
          thuận hồ sơ người bán là một bước riêng với việc duyệt từng sản phẩm.
        </p>
      </>
    ),
  },
  {
    id: "quy-dinh-san-pham",
    title: "Quy định sản phẩm",
    content: (
      <>
        <p>Người bán chịu trách nhiệm về tính chính xác, an toàn và quyền phân phối của sản phẩm đăng bán.</p>
        <ul>
          <li>Không đăng mã độc, backdoor, credential bị đánh cắp hoặc tệp có mục đích gây hại.</li>
          <li>Không phân phối nội dung vi phạm pháp luật, quyền sở hữu trí tuệ hoặc dữ liệu cá nhân trái phép.</li>
          <li>Không mô tả sai, che giấu giới hạn quan trọng hoặc cố tình đánh lừa người mua.</li>
          <li>Không đính kèm secret, private key, API key thật hoặc database dump có dữ liệu thật.</li>
        </ul>
      </>
    ),
  },
  {
    id: "kiem-duyet",
    title: "Kiểm duyệt và xử lý report",
    content: (
      <>
        <p>
          PHODEV.STORE có thể yêu cầu chỉnh sửa, từ chối, ẩn hoặc khôi phục sản
          phẩm khi xét duyệt hoặc xử lý report. Sản phẩm bị Admin ẩn không được
          tự đưa trở lại công khai cho đến khi nền tảng cho phép.
        </p>
        <p>
          Việc kiểm duyệt không thay thế trách nhiệm của người bán đối với sản
          phẩm, mô tả, quyền sở hữu và hỗ trợ đã công bố.
        </p>
      </>
    ),
  },
  {
    id: "gia-va-thanh-toan",
    title: "Giá và thanh toán",
    content: (
      <>
        <p>
          Giá hiển thị tại checkout được hệ thống xác minh lại. Coupon, giảm
          giá và tổng tiền cuối cùng do backend tính toán; người dùng không thể
          tự quyết định giá trị giảm.
        </p>
        <p>
          Các phương thức thanh toán được hỗ trợ được hiển thị trực tiếp tại
          checkout. Với payment link hiện có, giao dịch được xử lý qua PayOS và
          chỉ được ghi nhận sau khi nền tảng nhận được trạng thái thanh toán hợp
          lệ từ quy trình thanh toán.
        </p>
      </>
    ),
  },
  {
    id: "san-pham-so-va-download",
    title: "Sản phẩm số và quyền tải",
    content: (
      <>
        <p>
          Sản phẩm được cung cấp ở dạng số. Chỉ người mua có đơn hàng đã thanh
          toán và đủ điều kiện mới có quyền truy cập tệp tải xuống; hệ thống kiểm
          tra quyền sở hữu trước khi cấp tệp.
        </p>
        <p>
          Việc mua sản phẩm không mặc nhiên chuyển giao quyền sở hữu trí tuệ.
          Bạn không được chia sẻ link tải hoặc phân phối lại tệp trái với quyền
          sử dụng mà người bán hoặc nền tảng cho phép.
        </p>
      </>
    ),
  },
  {
    id: "coupon",
    title: "Coupon và ưu đãi",
    content: (
      <>
        <p>
          Coupon có thể kèm điều kiện về sản phẩm, thời gian hiệu lực, số lần sử
          dụng, giới hạn theo người dùng, giá trị đơn hàng tối thiểu hoặc mức
          giảm tối đa.
        </p>
        <p>
          Coupon được kiểm tra lại khi checkout. Nền tảng có thể từ chối coupon
          không còn hợp lệ, đã hết lượt, hết thời gian giữ chỗ hoặc không còn
          phù hợp với đơn hàng hiện tại.
        </p>
      </>
    ),
  },
  {
    id: "danh-gia",
    title: "Đánh giá",
    content: (
      <>
        <p>
          Chỉ người mua đủ điều kiện theo lịch sử giao dịch mới có thể đánh giá
          sản phẩm. Đánh giá phải liên quan đến trải nghiệm thực tế với sản
          phẩm.
        </p>
        <p>Không sử dụng đánh giá để spam, xúc phạm, thao túng uy tín hoặc đăng nội dung không liên quan. Nội dung bị report có thể được xử lý bởi Admin.</p>
      </>
    ),
  },
  {
    id: "chat",
    title: "Chat",
    content: (
      <>
        <p>
          Chat phục vụ trao đổi liên quan đến sản phẩm và giao dịch. Không sử
          dụng chat để spam, lừa đảo hoặc né tránh quy trình thanh toán của nền
          tảng. Người dùng có thể report hội thoại khi cần.
        </p>
        <p>
          Việc thu hồi tin nhắn làm nội dung không còn hiển thị như trước trong
          hội thoại, nhưng không đồng nghĩa dữ liệu liên quan đã bị xóa khỏi mọi
          bản ghi cần thiết cho bảo mật, report hoặc tranh chấp.
        </p>
      </>
    ),
  },
  {
    id: "tranh-chap-va-hoan-tien",
    title: "Tranh chấp và hoàn tiền",
    content: (
      <>
        <p>
          Người mua có thể sử dụng quy trình tranh chấp hoặc hoàn tiền cho giao
          dịch đủ điều kiện. Việc gửi yêu cầu không đồng nghĩa yêu cầu đó tự
          động được chấp thuận.
        </p>
        <p>
          Xem chi tiết tại <Link href="/refund-policy">Chính sách hoàn tiền</Link>.
        </p>
      </>
    ),
  },
  {
    id: "hanh-vi-bi-cam",
    title: "Hành vi bị cấm",
    content: (
      <ul>
        <li>Gian lận, tạo giao dịch giả, lạm dụng coupon hoặc thao túng review.</li>
        <li>Bot abuse, khai thác lỗi, reverse engineering nhằm tấn công nền tảng.</li>
        <li>Chia sẻ tài khoản, né thanh toán hoặc phân phối trái phép source code.</li>
        <li>Đăng malware, backdoor, nội dung đánh cắp hoặc bằng chứng giả.</li>
      </ul>
    ),
  },
  {
    id: "tam-ngung",
    title: "Tạm ngưng hoặc chấm dứt quyền truy cập",
    content: (
      <p>
        PHODEV.STORE có thể hạn chế quyền sử dụng của người dùng hoặc người bán
        khi có vi phạm, rủi ro an toàn hoặc yêu cầu bảo vệ cộng đồng. Việc này
        không tự động quyết định mọi quyền lợi tài chính; các giao dịch liên
        quan vẫn được xem xét theo trạng thái và quy trình phù hợp.
      </p>
    ),
  },
  {
    id: "bao-tri",
    title: "Bảo trì và tính sẵn sàng",
    content: (
      <p>
        Nền tảng có thể thực hiện bảo trì toàn hệ thống, chuyển sang chế độ giới
        hạn thao tác hoặc tạm ngưng một số chức năng. Trong thời gian đó, một số
        thao tác có thể chưa khả dụng dù dữ liệu giao dịch vẫn được bảo toàn và
        các quy trình hệ thống cần thiết vẫn tiếp tục được xử lý.
      </p>
    ),
  },
  {
    id: "thay-doi-dieu-khoan",
    title: "Thay đổi điều khoản",
    content: (
      <p>
        Điều khoản có thể được cập nhật khi tính năng, yêu cầu vận hành, bảo mật
        hoặc nghĩa vụ liên quan thay đổi. Phiên bản mới sẽ được công bố tại trang
        này cùng ngày cập nhật gần nhất.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <PolicyPage
      path="/terms"
      title="Điều khoản sử dụng"
      intro="Các điều khoản điều chỉnh việc truy cập, mua bán và sử dụng sản phẩm số trên PHODEV.STORE."
      sections={sections}
    />
  );
}

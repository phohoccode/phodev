import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Điều khoản sử dụng",
  description:
    "Các quy định dễ hiểu về việc truy cập, mua bán và sử dụng sản phẩm số trên PHODEV.STORE.",
  path: "/terms",
});

const sections: PolicySection[] = [
  {
    id: "pham-vi-ap-dung",
    title: "Phạm vi áp dụng",
    content: (
      <>
        <p>
          Điều khoản này áp dụng khi bạn truy cập và sử dụng PHODEV.STORE. Khi
          tiếp tục sử dụng nền tảng, bạn xác nhận đã đọc và đồng ý với các quy
          định đang được công bố.
        </p>
        <p>
          PHODEV.STORE là chợ trực tuyến dành cho sản phẩm số của nhà phát
          triển, chẳng hạn như mã nguồn, giao diện, bộ thành phần, tiện ích và
          các tài nguyên số khác được phép đăng bán. Nền tảng không phải là chợ
          hàng hóa vật lý.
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
          Bạn cần cung cấp thông tin đúng sự thật và tự bảo vệ thông tin đăng
          nhập của mình. Không chia sẻ tài khoản hoặc cho người khác sử dụng
          tài khoản theo cách có thể gây rủi ro cho bạn hay nền tảng.
        </p>
        <p>
          PHODEV.STORE có thể hạn chế hoặc tạm ngưng tài khoản khi phát hiện
          hành vi bất thường, nguy cơ mất an toàn hoặc vi phạm điều khoản.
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
          Người mua có thể xem sản phẩm, thanh toán, tải sản phẩm đủ điều kiện,
          đánh giá và gửi yêu cầu hỗ trợ, tranh chấp hoặc hoàn tiền khi phù hợp.
        </p>
        <p>
          Người bán cần tạo hồ sơ gian hàng và được chấp thuận trước khi dùng
          đầy đủ các chức năng kinh doanh. Việc chấp thuận người bán là một bước
          riêng với việc xét duyệt từng sản phẩm.
        </p>
      </>
    ),
  },
  {
    id: "quy-dinh-san-pham",
    title: "Quy định đối với sản phẩm",
    content: (
      <>
        <p>
          Người bán chịu trách nhiệm về nội dung, độ an toàn và quyền phân phối
          của sản phẩm mình đăng.
        </p>
        <ul>
          <li>
            Không đăng phần mềm độc hại, mã cho phép truy cập trái phép hoặc
            thông tin đăng nhập bị đánh cắp.
          </li>
          <li>
            Không đăng nội dung vi phạm pháp luật, quyền sở hữu trí tuệ hoặc
            quyền riêng tư của người khác.
          </li>
          <li>
            Không mô tả sai, che giấu giới hạn quan trọng hoặc cố ý làm người
            mua hiểu sai về sản phẩm.
          </li>
          <li>
            Không đưa khóa bí mật, khóa truy cập, mật khẩu dịch vụ hoặc bản sao
            dữ liệu thật của người dùng vào gói sản phẩm.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "kiem-duyet",
    title: "Xét duyệt và xử lý báo cáo",
    content: (
      <>
        <p>
          PHODEV.STORE có thể yêu cầu chỉnh sửa, từ chối hoặc ẩn sản phẩm khi
          xét duyệt hay khi tiếp nhận báo cáo. Sản phẩm đã bị quản trị viên ẩn
          không được tự đưa trở lại công khai nếu chưa được cho phép.
        </p>
        <p>
          Việc xét duyệt của nền tảng không thay thế trách nhiệm của người bán
          đối với nội dung, mô tả, quyền sở hữu và hỗ trợ đã cam kết.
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
          Giá cuối cùng được hệ thống kiểm tra lại trên trang thanh toán. Mã
          giảm giá và tổng tiền phải trả được tính theo điều kiện của đơn hàng;
          người dùng không thể tự thay đổi các giá trị này.
        </p>
        <p>
          Các phương thức thanh toán đang hỗ trợ được hiển thị trên trang thanh
          toán. Với liên kết thanh toán PayOS, đơn hàng chỉ được ghi nhận sau
          khi nền tảng nhận được thông báo hợp lệ về kết quả thanh toán.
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
          Sản phẩm được cung cấp dưới dạng tệp số. Chỉ người mua có đơn hàng đã
          thanh toán và còn đủ điều kiện mới được tải tệp; nền tảng sẽ kiểm tra
          quyền truy cập trước khi cho tải.
        </p>
        <p>
          Việc mua không mặc nhiên chuyển quyền sở hữu trí tuệ. Bạn không được
          chia sẻ liên kết tải hoặc phân phối lại tệp trái với quyền sử dụng mà
          người bán và nền tảng cho phép.
        </p>
      </>
    ),
  },
  {
    id: "coupon",
    title: "Mã giảm giá và ưu đãi",
    content: (
      <>
        <p>
          Mã giảm giá có thể có điều kiện về sản phẩm, thời gian áp dụng, số
          lượt dùng, số lượt dùng của mỗi người, giá trị đơn hàng tối thiểu hoặc
          mức giảm tối đa.
        </p>
        <p>
          Hệ thống sẽ kiểm tra lại mã giảm giá khi bạn tiến hành thanh toán. Mã
          đã hết hạn, hết lượt hoặc không còn phù hợp với đơn hàng có thể không
          được chấp nhận.
        </p>
      </>
    ),
  },
  {
    id: "danh-gia",
    title: "Đánh giá sản phẩm",
    content: (
      <>
        <p>
          Chỉ người mua đáp ứng điều kiện theo lịch sử giao dịch mới có thể
          đánh giá sản phẩm. Đánh giá cần phản ánh trải nghiệm thực tế và có
          liên quan đến sản phẩm.
        </p>
        <p>
          Không dùng đánh giá để spam, xúc phạm, thao túng uy tín hoặc đăng nội
          dung không liên quan. Nền tảng có thể xem xét nội dung bị người dùng
          báo cáo.
        </p>
      </>
    ),
  },
  {
    id: "chat",
    title: "Trao đổi qua tin nhắn",
    content: (
      <>
        <p>
          Tin nhắn phục vụ trao đổi về sản phẩm và giao dịch. Không dùng tin
          nhắn để spam, lừa đảo hoặc né tránh quy trình thanh toán của nền tảng.
          Bạn có thể báo cáo cuộc trò chuyện khi cần.
        </p>
        <p>
          Thu hồi tin nhắn chỉ làm tin nhắn không còn hiển thị như trước trong
          cuộc trò chuyện. Điều đó không có nghĩa mọi bản ghi liên quan đã bị
          xóa nếu chúng cần cho việc bảo vệ người dùng, xử lý báo cáo hoặc tranh
          chấp.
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
          dịch đủ điều kiện. Việc gửi yêu cầu không đồng nghĩa yêu cầu đó được
          chấp thuận tự động.
        </p>
        <p>
          Xem chi tiết tại <Link href="/refund-policy">Chính sách hoàn tiền</Link>.
        </p>
      </>
    ),
  },
  {
    id: "hanh-vi-bi-cam",
    title: "Hành vi không được phép",
    content: (
      <ul>
        <li>Gian lận, tạo giao dịch giả, lạm dụng mã giảm giá hoặc làm giả đánh giá.</li>
        <li>
          Dùng công cụ tự động quá mức, lợi dụng lỗi hoặc tìm cách can thiệp vào
          hệ thống để gây ảnh hưởng đến hoạt động của nền tảng.
        </li>
        <li>Chia sẻ tài khoản, né thanh toán hoặc phân phối trái phép sản phẩm của người khác.</li>
        <li>Đăng phần mềm độc hại, mã truy cập trái phép, nội dung đánh cắp hoặc bằng chứng giả.</li>
      </ul>
    ),
  },
  {
    id: "tam-ngung",
    title: "Tạm ngưng hoặc chấm dứt quyền truy cập",
    content: (
      <p>
        PHODEV.STORE có thể hạn chế quyền sử dụng của người dùng hoặc người bán
        khi có vi phạm, nguy cơ mất an toàn hoặc cần bảo vệ cộng đồng. Việc này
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
        Nền tảng có thể bảo trì toàn hệ thống, giới hạn một số thao tác hoặc tạm
        ngưng một số chức năng. Trong thời gian đó, một số thao tác có thể chưa
        dùng được dù dữ liệu giao dịch và các quy trình cần thiết vẫn được xử lý.
      </p>
    ),
  },
  {
    id: "thay-doi-dieu-khoan",
    title: "Thay đổi điều khoản",
    content: (
      <p>
        Điều khoản có thể được cập nhật khi tính năng, yêu cầu vận hành hoặc
        biện pháp bảo mật thay đổi. Phiên bản mới sẽ được công bố tại trang này
        cùng ngày cập nhật gần nhất.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <PolicyPage
      path="/terms"
      title="Điều khoản sử dụng"
      intro="Các quy định về việc truy cập, mua bán và sử dụng sản phẩm số trên PHODEV.STORE."
      sections={sections}
    />
  );
}

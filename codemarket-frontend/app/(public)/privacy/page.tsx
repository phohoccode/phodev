import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Chính sách quyền riêng tư",
  description:
    "Cách PHODEV.STORE xử lý dữ liệu cần thiết để vận hành marketplace sản phẩm số.",
  path: "/privacy",
});

const sections: PolicySection[] = [
  {
    id: "pham-vi",
    title: "Phạm vi",
    content: (
      <p>
        Chính sách này mô tả cách PHODEV.STORE xử lý dữ liệu khi bạn tạo tài
        khoản, sử dụng marketplace, mua sản phẩm, vận hành gian hàng hoặc liên
        hệ qua các tính năng có trên nền tảng.
      </p>
    ),
  },
  {
    id: "du-lieu-tai-khoan",
    title: "Dữ liệu tài khoản",
    content: (
      <>
        <p>Dữ liệu tài khoản có thể bao gồm tên hiển thị, email, ảnh đại diện, thông tin xác thực liên kết, vai trò, trạng thái tài khoản và các mốc thời gian liên quan.</p>
        <p>Dữ liệu này được dùng để xác thực, phân quyền, vận hành tài khoản và bảo vệ nền tảng. PHODEV.STORE không yêu cầu bạn cung cấp CCCD, số thẻ, CVV hoặc OTP trong các luồng thông thường của hệ thống.</p>
      </>
    ),
  },
  {
    id: "du-lieu-seller",
    title: "Dữ liệu người bán",
    content: (
      <p>
        Với người bán, nền tảng có thể xử lý thông tin gian hàng, trạng thái xét
        duyệt, hồ sơ, sản phẩm, doanh thu, giao dịch ví, yêu cầu payout và thông
        tin nhận payout do người bán cung cấp để vận hành hoạt động bán hàng.
      </p>
    ),
  },
  {
    id: "thong-tin-nhan-hoan-tien",
    title: "Thông tin nhận hoàn tiền",
    content: (
      <p>
        Khi gửi yêu cầu hoàn tiền thủ công, người mua có thể cung cấp ngân hàng,
        số tài khoản và tên chủ tài khoản. Thông tin này chỉ được sử dụng để xem
        xét và xử lý yêu cầu hoàn tiền; không dùng để yêu cầu mật khẩu, PIN, OTP
        hay CVV.
      </p>
    ),
  },
  {
    id: "du-lieu-thanh-toan",
    title: "Dữ liệu thanh toán",
    content: (
      <p>
        Thanh toán được xử lý qua phương thức thanh toán được hỗ trợ trên nền
        tảng. PHODEV.STORE có thể lưu mã thanh toán, mã tham chiếu của provider,
        số tiền, trạng thái và mốc thời gian cần thiết để xử lý đơn hàng, đối
        soát và hỗ trợ. Chính sách này không tuyên bố PHODEV.STORE lưu thông tin
        thẻ thanh toán.
      </p>
    ),
  },
  {
    id: "du-lieu-giao-dich",
    title: "Đơn hàng và giao dịch",
    content: (
      <p>
        Dữ liệu vận hành có thể gồm đơn hàng, sản phẩm trong đơn, trạng thái
        thanh toán, lịch sử tải xuống, giao dịch ví, payout, hoàn tiền, tranh
        chấp và việc sử dụng coupon. Các bản ghi này hỗ trợ xác minh quyền truy
        cập, xử lý giao dịch, ngăn ngừa gian lận và kiểm tra khi có sự cố.
      </p>
    ),
  },
  {
    id: "chat",
    title: "Tin nhắn và report",
    content: (
      <p>
        Nền tảng có thể lưu nội dung tin nhắn, hình ảnh gửi trong chat, trạng
        thái ghim hoặc thu hồi, report và thời gian liên quan. Dữ liệu liên quan
        đến report hoặc tranh chấp có thể cần được duy trì để đảm bảo tính toàn
        vẹn của quá trình xử lý.
      </p>
    ),
  },
  {
    id: "tep-tai-len",
    title: "Tệp được tải lên",
    content: (
      <p>
        PHODEV.STORE xử lý ảnh đại diện người bán, ảnh minh họa sản phẩm, tệp
        nguồn sản phẩm và hình ảnh chat khi người dùng sử dụng các tính năng đó.
        Tệp nguồn sản phẩm được phục vụ theo quyền tải phù hợp; ảnh công khai có
        thể được dùng để hiển thị nội dung marketplace.
      </p>
    ),
  },
  {
    id: "muc-dich-su-dung",
    title: "Mục đích sử dụng",
    content: (
      <ul>
        <li>Vận hành tài khoản, gian hàng, đơn hàng và quyền tải sản phẩm.</li>
        <li>Xử lý thanh toán, hoàn tiền, payout, tranh chấp và hỗ trợ.</li>
        <li>Kiểm duyệt nội dung, xử lý report, ngăn ngừa fraud và bảo vệ hệ thống.</li>
        <li>Gửi thông báo vận hành cần thiết và lưu audit khi phù hợp.</li>
      </ul>
    ),
  },
  {
    id: "cookie",
    title: "Cookie và phiên đăng nhập",
    content: (
      <p>
        Hệ thống sử dụng cookie cho phiên đăng nhập, xác thực và các biện pháp
        bảo mật liên quan. Cookie giúp duy trì phiên hợp lệ và kiểm tra quyền
        truy cập; bạn có thể quản lý cookie bằng cài đặt trình duyệt, tuy nhiên
        một số chức năng đăng nhập có thể không hoạt động nếu cookie bị chặn.
      </p>
    ),
  },
  {
    id: "dich-vu-ben-thu-ba",
    title: "Dịch vụ bên thứ ba",
    content: (
      <p>
        Tùy tính năng được sử dụng, dữ liệu cần thiết có thể được xử lý cùng
        payment provider, dịch vụ email, dịch vụ object storage hoặc OAuth
        provider được nền tảng cấu hình. Việc chia sẻ chỉ nhằm thực hiện chức
        năng tương ứng, không phải để bán dữ liệu cá nhân.
      </p>
    ),
  },
  {
    id: "bao-mat",
    title: "Bảo mật",
    content: (
      <p>
        PHODEV.STORE áp dụng các biện pháp kỹ thuật và tổ chức phù hợp với phạm
        vi vận hành để bảo vệ dữ liệu. Không có hệ thống nào bảo đảm an toàn tuyệt
        đối; bạn cũng cần bảo vệ email, thiết bị và thông tin đăng nhập của mình.
      </p>
    ),
  },
  {
    id: "quyen-cua-ban",
    title: "Quyền của người dùng",
    content: (
      <p>
        Bạn có thể xem hoặc cập nhật thông tin trong các khu vực tài khoản được
        hỗ trợ, đồng thời có thể hỏi về dữ liệu của mình qua kênh hỗ trợ được
        công bố trên nền tảng. Yêu cầu xóa hoặc điều chỉnh dữ liệu được xem xét
        cùng nghĩa vụ lưu trữ giao dịch, bảo mật, tranh chấp và audit liên quan.
      </p>
    ),
  },
  {
    id: "luu-tru",
    title: "Thời gian lưu trữ",
    content: (
      <p>
        Dữ liệu được lưu trong thời gian cần thiết cho vận hành, bảo mật, xử lý
        giao dịch, tranh chấp và các nghĩa vụ liên quan. Việc đóng hoặc ngừng sử
        dụng tài khoản không đồng nghĩa mọi bản ghi giao dịch phải được xóa ngay
        lập tức.
      </p>
    ),
  },
  {
    id: "thay-doi-chinh-sach",
    title: "Thay đổi chính sách",
    content: (
      <p>
        Chính sách quyền riêng tư có thể được cập nhật khi tính năng hoặc yêu
        cầu bảo mật thay đổi. Bạn nên kiểm tra trang này định kỳ và có thể xem
        thêm <Link href="/terms">Điều khoản sử dụng</Link> để hiểu phạm vi dùng
        dịch vụ.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <PolicyPage
      path="/privacy"
      title="Chính sách quyền riêng tư"
      intro="Cách PHODEV.STORE xử lý dữ liệu cần thiết để vận hành marketplace sản phẩm số một cách có trách nhiệm."
      sections={sections}
    />
  );
}

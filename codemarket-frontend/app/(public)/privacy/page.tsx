import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Chính sách quyền riêng tư",
  description:
    "Cách PHODEV.STORE sử dụng và bảo vệ những dữ liệu cần thiết để vận hành chợ sản phẩm số.",
  path: "/privacy",
});

const sections: PolicySection[] = [
  {
    id: "pham-vi",
    title: "Phạm vi",
    content: (
      <p>
        Chính sách này giải thích cách PHODEV.STORE xử lý dữ liệu khi bạn tạo
        tài khoản, mua sản phẩm, vận hành gian hàng hoặc sử dụng các tính năng
        trên nền tảng.
      </p>
    ),
  },
  {
    id: "du-lieu-tai-khoan",
    title: "Dữ liệu tài khoản",
    content: (
      <>
        <p>
          Dữ liệu tài khoản có thể gồm tên hiển thị, email, ảnh đại diện, thông
          tin liên kết để đăng nhập, quyền tài khoản, trạng thái tài khoản và
          các mốc thời gian liên quan.
        </p>
        <p>
          Những dữ liệu này giúp nền tảng xác minh bạn, cấp đúng quyền và bảo vệ
          tài khoản. Các luồng thông thường không yêu cầu bạn cung cấp số căn
          cước, số thẻ, mã bảo mật thẻ hoặc mã xác nhận một lần.
        </p>
      </>
    ),
  },
  {
    id: "du-lieu-seller",
    title: "Dữ liệu người bán",
    content: (
      <p>
        Với người bán, nền tảng có thể xử lý thông tin gian hàng, hồ sơ xét
        duyệt, sản phẩm, doanh thu, giao dịch và thông tin nhận tiền do người
        bán cung cấp để vận hành việc bán hàng.
      </p>
    ),
  },
  {
    id: "thong-tin-nhan-hoan-tien",
    title: "Thông tin nhận hoàn tiền",
    content: (
      <p>
        Khi gửi yêu cầu hoàn tiền thủ công, người mua có thể cung cấp ngân hàng,
        số tài khoản và tên chủ tài khoản. Dữ liệu này chỉ dùng để xem xét và
        xử lý yêu cầu hoàn tiền. Nền tảng không yêu cầu mật khẩu, mã PIN, mã
        xác nhận một lần hoặc mã bảo mật thẻ cho mục đích này.
      </p>
    ),
  },
  {
    id: "du-lieu-thanh-toan",
    title: "Dữ liệu thanh toán",
    content: (
      <p>
        Nền tảng có thể lưu mã giao dịch, mã tham chiếu do đơn vị thanh toán
        cung cấp, số tiền, trạng thái và thời điểm thanh toán để xử lý đơn hàng,
        kiểm tra và hỗ trợ. Chính sách này không khẳng định PHODEV.STORE lưu
        thông tin thẻ thanh toán của bạn.
      </p>
    ),
  },
  {
    id: "du-lieu-giao-dich",
    title: "Đơn hàng và giao dịch",
    content: (
      <p>
        Dữ liệu vận hành có thể gồm đơn hàng, sản phẩm đã mua, trạng thái thanh
        toán, lịch sử tải xuống, giao dịch ví, yêu cầu rút tiền, hoàn tiền, tranh
        chấp và việc sử dụng mã giảm giá. Các bản ghi này giúp xác minh quyền
        truy cập, xử lý giao dịch, ngăn ngừa gian lận và giải quyết sự cố.
      </p>
    ),
  },
  {
    id: "chat",
    title: "Tin nhắn và báo cáo",
    content: (
      <p>
        Nền tảng có thể lưu tin nhắn, hình ảnh trong cuộc trò chuyện, trạng thái
        ghim hoặc thu hồi, báo cáo và thời gian liên quan. Nội dung gắn với báo
        cáo hoặc tranh chấp có thể cần được giữ lại để quá trình xử lý được đầy
        đủ và chính xác.
      </p>
    ),
  },
  {
    id: "tep-tai-len",
    title: "Tệp được tải lên",
    content: (
      <p>
        Tùy tính năng bạn sử dụng, nền tảng có thể xử lý ảnh đại diện, ảnh sản
        phẩm, tệp sản phẩm và hình ảnh trong cuộc trò chuyện. Tệp sản phẩm chỉ
        được cung cấp cho người có quyền tải; ảnh công khai có thể được dùng để
        hiển thị sản phẩm trên marketplace.
      </p>
    ),
  },
  {
    id: "muc-dich-su-dung",
    title: "Mục đích sử dụng dữ liệu",
    content: (
      <ul>
        <li>Vận hành tài khoản, gian hàng, đơn hàng và quyền tải sản phẩm.</li>
        <li>Xử lý thanh toán, hoàn tiền, rút tiền, tranh chấp và hỗ trợ.</li>
        <li>Xét duyệt sản phẩm, xử lý báo cáo, ngăn ngừa gian lận và bảo vệ hệ thống.</li>
        <li>Gửi thông báo cần thiết cho hoạt động của tài khoản và giao dịch.</li>
      </ul>
    ),
  },
  {
    id: "cookie",
    title: "Cookie và phiên đăng nhập",
    content: (
      <p>
        Hệ thống dùng cookie để duy trì phiên đăng nhập, xác minh danh tính và
        hỗ trợ các biện pháp bảo mật. Bạn có thể quản lý cookie trong trình
        duyệt, nhưng một số chức năng đăng nhập có thể không hoạt động nếu
        cookie bị chặn.
      </p>
    ),
  },
  {
    id: "dich-vu-ben-thu-ba",
    title: "Dịch vụ bên thứ ba",
    content: (
      <p>
        Tùy tính năng, dữ liệu cần thiết có thể được xử lý cùng đơn vị thanh
        toán, gửi email, lưu trữ tệp hoặc đăng nhập liên kết mà nền tảng đang
        cấu hình. Việc chia sẻ chỉ nhằm thực hiện chức năng tương ứng, không
        nhằm bán dữ liệu cá nhân.
      </p>
    ),
  },
  {
    id: "bao-mat",
    title: "Bảo mật dữ liệu",
    content: (
      <p>
        PHODEV.STORE áp dụng các biện pháp kỹ thuật và tổ chức phù hợp với hoạt
        động của nền tảng để bảo vệ dữ liệu. Không có hệ thống nào an toàn tuyệt
        đối; bạn cũng cần bảo vệ email, thiết bị và thông tin đăng nhập của mình.
      </p>
    ),
  },
  {
    id: "quyen-cua-ban",
    title: "Quyền của bạn",
    content: (
      <p>
        Bạn có thể xem hoặc cập nhật thông tin trong các khu vực tài khoản được
        hỗ trợ và hỏi về dữ liệu của mình qua kênh hỗ trợ được công bố trên nền
        tảng. Yêu cầu xóa hoặc điều chỉnh được xem xét cùng nghĩa vụ lưu trữ
        giao dịch, bảo mật, tranh chấp và kiểm tra liên quan.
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
        dụng tài khoản không có nghĩa mọi bản ghi giao dịch phải bị xóa ngay.
      </p>
    ),
  },
  {
    id: "thay-doi-chinh-sach",
    title: "Thay đổi chính sách",
    content: (
      <p>
        Chính sách quyền riêng tư có thể được cập nhật khi tính năng hoặc yêu
        cầu bảo mật thay đổi. Bạn nên xem lại trang này định kỳ và có thể đọc
        thêm <Link href="/terms">Điều khoản sử dụng</Link> để hiểu quy định
        chung của nền tảng.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <PolicyPage
      path="/privacy"
      title="Chính sách quyền riêng tư"
      intro="Cách PHODEV.STORE sử dụng và bảo vệ những dữ liệu cần thiết để vận hành chợ sản phẩm số."
      sections={sections}
    />
  );
}

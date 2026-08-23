import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, type PolicySection } from "@/components/policy/policy-page";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Chính sách người bán",
  description:
    "Quy định về phê duyệt người bán, kiểm duyệt sản phẩm, doanh thu và rút tiền tại PHODEV.STORE.",
  path: "/seller-policy",
});

const sections: PolicySection[] = [
  {
    id: "dang-ky-va-phe-duyet",
    title: "Đăng ký và phê duyệt người bán",
    content: (
      <p>
        Người dùng cần hoàn thiện hồ sơ người bán và chờ phê duyệt trước khi sử
        dụng các chức năng kinh doanh như đăng sản phẩm, quản lý đơn hàng hoặc
        yêu cầu rút tiền. Việc đăng ký không đồng nghĩa tài khoản được phê
        duyệt ngay.
      </p>
    ),
  },
  {
    id: "trang-thai-ho-so",
    title: "Trạng thái hồ sơ người bán",
    content: (
      <ul>
        <li>
          <strong>Chờ duyệt:</strong> hồ sơ đang được xem xét và chưa dùng được
          các tính năng kinh doanh.
        </li>
        <li>
          <strong>Đã phê duyệt:</strong> người bán có thể sử dụng Seller Center
          theo quyền hiện có.
        </li>
        <li>
          <strong>Bị từ chối:</strong> hồ sơ chưa đáp ứng yêu cầu; người bán có
          thể cập nhật thông tin khi hệ thống cho phép.
        </li>
        <li>
          <strong>Bị tạm ngưng:</strong> quyền kinh doanh bị hạn chế trong thời
          gian xử lý vấn đề liên quan.
        </li>
      </ul>
    ),
  },
  {
    id: "trach-nhiem-noi-dung",
    title: "Trách nhiệm đối với nội dung",
    content: (
      <p>
        Người bán chịu trách nhiệm về tính chính xác của tên, mô tả, danh mục,
        công nghệ sử dụng, hướng dẫn cài đặt, điều kiện tương thích, tệp đính
        kèm và mọi cam kết đưa ra cho người mua.
      </p>
    ),
  },
  {
    id: "so-huu-tri-tue",
    title: "Quyền sở hữu và quyền phân phối",
    content: (
      <p>
        Chỉ đăng bán sản phẩm do mình sở hữu hoặc có quyền phân phối hợp lệ.
        Không đăng lại mã nguồn, giao diện, tài nguyên, khóa truy cập hoặc nội
        dung của bên thứ ba khi chưa có quyền. Người bán chịu trách nhiệm với
        khiếu nại phát sinh từ nội dung mình đăng.
      </p>
    ),
  },
  {
    id: "kiem-duyet-san-pham",
    title: "Kiểm duyệt sản phẩm",
    content: (
      <p>
        Sản phẩm có thể được lưu nháp, gửi duyệt, được chấp thuận, bị từ chối
        hoặc bị ẩn theo kết quả kiểm tra. Chỉ sản phẩm được chấp thuận mới nên
        được hiển thị công khai. Người bán cần cập nhật lại thông tin hoặc tệp
        khi nhận được yêu cầu phù hợp.
      </p>
    ),
  },
  {
    id: "san-pham-bi-an",
    title: "Sản phẩm bị quản trị viên ẩn",
    content: (
      <p>
        Quản trị viên có thể ẩn sản phẩm nếu phát hiện rủi ro, mô tả sai, vi
        phạm chính sách hoặc cần điều tra. Người bán không thể tự khôi phục một
        sản phẩm đã bị quản trị viên ẩn; cần làm việc qua kênh hỗ trợ được công
        bố nếu cần làm rõ.
      </p>
    ),
  },
  {
    id: "gia-va-uu-dai",
    title: "Giá bán và mã giảm giá",
    content: (
      <p>
        Người bán có trách nhiệm đặt giá và cấu hình ưu đãi rõ ràng. Mã giảm giá
        có thể có điều kiện về thời gian, số lượt dùng, số lượt dùng mỗi người,
        giá trị đơn hàng tối thiểu hoặc mức giảm tối đa. Người bán cần kiểm tra
        kỹ điều kiện trước khi công bố mã.
      </p>
    ),
  },
  {
    id: "doanh-thu",
    title: "Doanh thu và trạng thái giao dịch",
    content: (
      <p>
        Sau thanh toán thành công, giao dịch người bán có thể ở trạng thái đang
        chờ trước khi trở thành số dư khả dụng. Giao dịch cũng có thể bị giữ khi
        có hoàn tiền, tranh chấp hoặc kiểm tra cần thiết. Số dư khả dụng hiển
        thị trong Seller Center là cơ sở để người bán theo dõi quyền rút tiền.
      </p>
    ),
  },
  {
    id: "giai-phong-tu-dong",
    title: "Giải phóng doanh thu",
    content: (
      <p>
        Hệ thống có thể tự động giải phóng giao dịch đủ điều kiện sau thời gian
        chờ vận hành, miễn là không có lý do cần giữ lại. Đây không phải cam kết
        về một mốc thời gian cố định và có thể bị ảnh hưởng bởi hoàn tiền, tranh
        chấp hoặc yêu cầu kiểm tra.
      </p>
    ),
  },
  {
    id: "hoan-tien-va-tranh-chap",
    title: "Hoàn tiền và tranh chấp",
    content: (
      <p>
        Hoàn tiền đã hoàn tất có thể làm điều chỉnh giao dịch người bán. Khi có
        tranh chấp, người bán nên cung cấp thông tin chính xác và bằng chứng
        liên quan. Xem thêm{" "}
        <Link href="/refund-policy">Chính sách hoàn tiền</Link> để hiểu cách yêu
        cầu hoàn tiền được xử lý.
      </p>
    ),
  },
  {
    id: "yeu-cau-rut-tien",
    title: "Yêu cầu rút tiền",
    content: (
      <p>
        Chỉ số dư khả dụng mới có thể được dùng để yêu cầu rút tiền theo luồng
        trong Seller Center. Người bán có trách nhiệm cung cấp đúng tên người
        nhận, ngân hàng và số tài khoản; không chia sẻ mật khẩu, mã OTP hoặc
        thông tin bảo mật qua bất kỳ kênh hỗ trợ nào.
      </p>
    ),
  },
  {
    id: "chat-va-ho-tro",
    title: "Trao đổi với người mua",
    content: (
      <p>
        Người bán cần trao đổi lịch sự, đúng trọng tâm và không dùng chat để
        thu thập dữ liệu nhạy cảm. Tin nhắn có thể được thu hồi theo chức năng
        của hệ thống, nhưng điều đó không bảo đảm bản sao đã được người nhận
        lưu trước đó cũng bị xóa.
      </p>
    ),
  },
  {
    id: "bao-mat-goi-san-pham",
    title: "Bảo mật gói sản phẩm",
    content: (
      <p>
        Người bán không được đưa vào gói sản phẩm credential thật, khóa riêng,
        khóa API, mã truy cập còn hiệu lực, cơ sở dữ liệu chứa dữ liệu thật,
        mã độc hoặc backdoor. Trước khi gửi duyệt, người bán cần tự kiểm tra tệp
        nguồn và tài nguyên đi kèm để tránh làm lộ dữ liệu của mình hoặc của bên
        thứ ba.
      </p>
    ),
  },
  {
    id: "trach-nhiem-ho-tro",
    title: "Trách nhiệm hỗ trợ",
    content: (
      <p>
        Người bán nên mô tả rõ yêu cầu cài đặt, phiên bản, phụ thuộc, hướng dẫn
        sử dụng và giới hạn của sản phẩm để người mua có đủ thông tin trước khi
        thanh toán. Nền tảng không công bố cam kết thời hạn hỗ trợ cố định cho
        mọi sản phẩm; phạm vi hỗ trợ cần nhất quán với mô tả người bán đã đăng.
      </p>
    ),
  },
  {
    id: "hanh-vi-khong-duoc-phep",
    title: "Hành vi không được phép",
    content: (
      <ul>
        <li>
          Bán nội dung vi phạm quyền sở hữu, pháp luật hoặc chính sách nền tảng.
        </li>
        <li>Đưa mô tả sai lệch, dùng đánh giá giả hoặc thao túng giao dịch.</li>
        <li>
          Yêu cầu thanh toán, trao đổi khóa truy cập hoặc hỗ trợ ngoài luồng một
          cách không an toàn.
        </li>
        <li>Lạm dụng hoàn tiền, tranh chấp, mã giảm giá hoặc tính năng rút tiền.</li>
      </ul>
    ),
  },
  {
    id: "tam-ngung-va-xu-ly",
    title: "Tạm ngưng và xử lý vi phạm",
    content: (
      <p>
        Tùy mức độ, PHODEV.STORE có thể từ chối hồ sơ, tạm ngưng quyền người
        bán, ẩn sản phẩm hoặc thực hiện biện pháp phù hợp khác. Các biện pháp
        này nhằm bảo vệ người mua, người bán và hoạt động an toàn của nền tảng.
      </p>
    ),
  },
  {
    id: "bao-tri",
    title: "Bảo trì hệ thống",
    content: (
      <p>
        Trong thời gian bảo trì, một phần hoặc toàn bộ chức năng có thể tạm thời
        không truy cập được. Điều này không làm thay đổi quyền phê duyệt người
        bán hoặc quy trình xử lý các giao dịch đang được hệ thống thực hiện.
      </p>
    ),
  },
  {
    id: "cap-nhat",
    title: "Cập nhật chính sách",
    content: (
      <p>
        Chính sách có thể được cập nhật để phù hợp với tính năng và hoạt động
        vận hành. Người bán nên xem lại trang này định kỳ và tiếp tục sử dụng
        Seller Center sau khi thay đổi có hiệu lực đồng nghĩa với việc tuân thủ
        phiên bản hiện hành trong phạm vi pháp luật cho phép.
      </p>
    ),
  },
];

export default function SellerPolicyPage() {
  return (
    <PolicyPage
      path="/seller-policy"
      title="Chính sách người bán"
      intro="Chính sách này quy định các nguyên tắc dành cho người bán khi đăng và phân phối sản phẩm số trên PHODEV.STORE."
      sections={sections}
    />
  );
}

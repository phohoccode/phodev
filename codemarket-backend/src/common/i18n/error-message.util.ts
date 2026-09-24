import { HttpStatus } from "@nestjs/common";

const exactMessages: Record<string, string> = {
  Unauthorized: "Bạn cần đăng nhập để tiếp tục.",
  Forbidden: "Bạn không có quyền thực hiện thao tác này.",
  "Bad Request": "Dữ liệu gửi lên chưa hợp lệ.",
  "Internal server error": "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.",
  "Invalid credentials": "Email hoặc mật khẩu không đúng.",
  "Invalid refresh token":
    "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  "User not found": "Không tìm thấy người dùng.",
  "Role not found": "Không tìm thấy vai trò.",
  "Email or username already exists":
    "Email hoặc tên người dùng đã được sử dụng.",
  "Username already exists": "Tên người dùng đã được sử dụng.",
  "Current password is incorrect": "Mật khẩu hiện tại không đúng.",
  "Product not found": "Không tìm thấy sản phẩm.",
  "Product not found or not available":
    "Sản phẩm không tồn tại hoặc hiện không khả dụng.",
  "Cart item not found": "Không tìm thấy sản phẩm trong giỏ hàng.",
  "Cart is empty": "Giỏ hàng đang trống.",
  "Cart contains unavailable product":
    "Giỏ hàng có sản phẩm không còn khả dụng.",
  "Order not found": "Không tìm thấy đơn hàng.",
  "Order item not found": "Không tìm thấy sản phẩm trong đơn hàng.",
  "Order is already paid": "Đơn hàng này đã được thanh toán.",
  "Order cannot be paid": "Đơn hàng này chưa thể thanh toán.",
  "Payment not found": "Không tìm thấy giao dịch thanh toán.",
  "Payment amount does not match":
    "Số tiền thanh toán không khớp với đơn hàng.",
  "Invalid order amount": "Số tiền đơn hàng không hợp lệ.",
  "You cannot pay this order": "Bạn không có quyền thanh toán đơn hàng này.",
  "You cannot access this payment":
    "Bạn không có quyền xem giao dịch thanh toán này.",
  "You cannot access these payments":
    "Bạn không có quyền xem các giao dịch thanh toán này.",
  "You cannot access this order": "Bạn không có quyền xem đơn hàng này.",
  "Seller profile not found": "Không tìm thấy hồ sơ người bán.",
  "Seller role not found": "Không tìm thấy vai trò người bán.",
  "Category not found": "Không tìm thấy danh mục.",
  "Shop name already exists": "Tên shop đã được sử dụng.",
  "Product deleted": "Đã xóa sản phẩm.",
  "Category deleted": "Đã xóa danh mục.",
  "Review deleted": "Đã xóa đánh giá.",
  "Image not found": "Không tìm thấy ảnh.",
  "Source file is required": "Vui lòng chọn tệp nguồn.",
  "Image is required": "Vui lòng chọn ảnh.",
  "Avatar is required": "Vui lòng chọn ảnh đại diện.",
  "Source file is missing on server":
    "Tệp nguồn hiện không khả dụng. Vui lòng liên hệ hỗ trợ.",
  "Product file not found": "Không tìm thấy tệp tải xuống.",
  "You must buy this product before download":
    "Bạn cần mua sản phẩm trước khi tải xuống.",
  "Only paid orders can be disputed":
    "Chỉ đơn hàng đã thanh toán mới có thể tạo tranh chấp.",
  "Dispute already exists for this item": "Sản phẩm này đã có tranh chấp.",
  "Dispute not found": "Không tìm thấy tranh chấp.",
  "Admin only": "Chỉ quản trị viên mới có quyền thực hiện thao tác này.",
  "You cannot access this dispute": "Bạn không có quyền xem tranh chấp này.",
  "You already reported this product recently":
    "Bạn đã báo cáo sản phẩm này gần đây. Vui lòng chờ xử lý.",
  "Report not found": "Không tìm thấy báo cáo.",
  "Seller not found": "Không tìm thấy người bán.",
  "You already reviewed this product": "Bạn đã đánh giá sản phẩm này.",
  "Only buyers can review this product":
    "Chỉ người mua sản phẩm mới có thể đánh giá.",
  "Product not found or not owned by seller":
    "Không tìm thấy sản phẩm hoặc sản phẩm không thuộc quyền quản lý của bạn.",
  "Admin needs a seller profile for seller scoped APIs":
    "Tài khoản quản trị cần có hồ sơ người bán để dùng chức năng này.",
  "Unsupported bank": "Ngân hàng đã chọn chưa được hỗ trợ.",
  "Insufficient available balance": "Số dư khả dụng không đủ.",
  "Insufficient pending balance": "Số dư đang chờ không đủ.",
  "Insufficient held balance": "Số dư bị giữ không đủ.",
  "Payout method is required": "Vui lòng cấu hình thông tin nhận tiền trước.",
  "Thông tin ngân hàng chưa hợp lệ. Vui lòng kiểm tra lại.":
    "Thông tin ngân hàng chưa hợp lệ. Vui lòng kiểm tra lại.",
  "Số tài khoản chỉ được chứa chữ số.": "Số tài khoản chỉ được chứa chữ số.",
  "Lưu thông tin ngân hàng thành công.": "Lưu thông tin ngân hàng thành công.",
  "Bạn cần cập nhật thông tin ngân hàng trước khi rút tiền.":
    "Bạn cần cập nhật thông tin ngân hàng trước khi rút tiền.",
  "Số dư khả dụng tối thiểu để rút tiền là 50.000đ.":
    "Số dư khả dụng tối thiểu để rút tiền là 50.000đ.",
  "Số dư khả dụng không đủ để tạo yêu cầu rút tiền.":
    "Số dư khả dụng không đủ để tạo yêu cầu rút tiền.",
  "Vui lòng chọn một mức rút tiền hợp lệ.":
    "Vui lòng chọn một mức rút tiền hợp lệ.",
  "Payout request not found": "Không tìm thấy yêu cầu rút tiền.",
  "Only approved payouts can be marked paid":
    "Chỉ yêu cầu đã duyệt mới có thể đánh dấu đã thanh toán.",
  "Transaction not found": "Không tìm thấy giao dịch.",
  "Transaction cannot be released": "Giao dịch này không thể duyệt.",
  "Transaction has an open dispute": "Giao dịch đang có tranh chấp mở.",
  "Only pending sale transactions can be held":
    "Chỉ giao dịch bán hàng đang chờ mới có thể bị giữ.",
  "Unsupported upload driver": "Cấu hình tải tệp lên chưa được hỗ trợ.",
  "File MIME type is not allowed": "Định dạng tệp không hợp lệ.",
  "Cannot read source file from storage":
    "Không thể đọc tệp nguồn. Vui lòng thử lại sau.",
  "R2_PUBLIC_IMAGES_URL is required for public images":
    "Chưa cấu hình đường dẫn ảnh công khai.",
  "payOS chưa được cấu hình": "Cổng thanh toán chưa được cấu hình.",
  "Messenger account linking is disabled":
    "Tính năng liên kết tài khoản Messenger hiện chưa khả dụng.",
  "Messenger account linking is not configured":
    "Tính năng liên kết tài khoản Messenger chưa được thiết lập.",
  "Conversation not found": "Không tìm thấy cuộc trò chuyện.",
  "Messenger account is already linked":
    "Tài khoản Messenger này đã được liên kết.",
  "Please wait before requesting another link":
    "Vui lòng chờ một chút trước khi yêu cầu liên kết lại.",
  "Human handoff is disabled":
    "Tính năng chuyển cho nhân viên hỗ trợ hiện chưa khả dụng.",
  "Conversation is not AI-active":
    "Cuộc trò chuyện này hiện không ở chế độ hỗ trợ tự động.",
  "Conversation has already been claimed":
    "Cuộc trò chuyện đã có nhân viên tiếp nhận.",
  "Conversation is assigned to another admin":
    "Cuộc trò chuyện đang do nhân viên khác phụ trách.",
  "Conversation cannot be taken over":
    "Không thể tiếp nhận cuộc trò chuyện này lúc này.",
  "Admin Messenger reply is disabled":
    "Tính năng trả lời qua Messenger hiện chưa khả dụng.",
  "Message text is required": "Vui lòng nhập nội dung tin nhắn.",
  "clientMessageId was already used":
    "Tin nhắn này đã được gửi trước đó.",
  "Invalid message cursor":
    "Không thể tải tiếp tin nhắn. Vui lòng làm mới và thử lại.",
  "Invalid conversation transition":
    "Không thể đổi trạng thái cuộc trò chuyện lúc này.",
  "Conversation is not under human control":
    "Hãy tiếp nhận cuộc trò chuyện trước khi trả lời.",
  "Only the assigned admin can reply":
    "Chỉ nhân viên đang phụ trách mới có thể trả lời.",
  "Zalo authentication service unavailable":
    "Không thể đăng nhập bằng Zalo lúc này. Vui lòng thử lại sau.",
};

const patterns: Array<[RegExp, string]> = [
  [
    /^(?:.+\.)?property .+ should not exist$/i,
    "Dữ liệu gửi lên có trường không được hỗ trợ. Vui lòng kiểm tra lại form.",
  ],
  [
    /^nested property initialCoupon must be either object or array$/i,
    "Dữ liệu mã giảm giá phải là JSON hợp lệ.",
  ],
  [/^.+ must be an email$/i, "Email không đúng định dạng."],
  [/^.+ must be a string$/i, "Dữ liệu nhập vào chưa đúng định dạng."],
  [/^.+ must be a number/i, "Vui lòng nhập số hợp lệ."],
  [/^.+ must be longer than or equal to/i, "Thông tin nhập vào quá ngắn."],
  [/^.+ must be shorter than or equal to/i, "Thông tin nhập vào quá dài."],
  [/^.+ should not be empty$/i, "Vui lòng điền đầy đủ thông tin bắt buộc."],
  [/^.+ must be one of the following values/i, "Giá trị đã chọn không hợp lệ."],
  [
    /^Only .+ files are allowed$/i,
    "Định dạng tệp không hợp lệ. Vui lòng chọn tệp được hỗ trợ.",
  ],
  [/^Unsupported upload driver/i, "Cấu hình tải tệp lên chưa được hỗ trợ."],
  [
    /^.+ is not configured$/i,
    "Hệ thống chưa được cấu hình đầy đủ. Vui lòng liên hệ quản trị viên.",
  ],
  [/^File too large/i, "Tệp tải lên quá lớn. Vui lòng chọn tệp nhỏ hơn."],
  [/too large/i, "Tệp tải lên quá lớn. Vui lòng chọn tệp nhỏ hơn."],
  [/mimetype|mime type/i, "Định dạng tệp không hợp lệ."],
  [/not found/i, "Không tìm thấy dữ liệu yêu cầu."],
  [
    /forbidden|permission|access/i,
    "Bạn không có quyền thực hiện thao tác này.",
  ],
  [
    /unauthorized|jwt|token/i,
    "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
  ],
  [
    /prisma|database|foreign key|unique constraint|duplicate/i,
    "Dữ liệu không hợp lệ hoặc đã tồn tại. Vui lòng kiểm tra lại.",
  ],
  [
    /r2|s3|storage|object/i,
    "Không thể xử lý tệp lưu trữ. Vui lòng thử lại sau.",
  ],
];

export function translateErrorMessage(
  input: unknown,
  status: number,
): string | string[] {
  if (Array.isArray(input)) {
    const translated = input.map((item) =>
      translateSingleMessage(String(item), status),
    );
    return Array.from(new Set(translated));
  }

  return translateSingleMessage(
    typeof input === "string" ? input : undefined,
    status,
  );
}

function translateSingleMessage(message: string | undefined, status: number) {
  const value = message?.trim();
  if (value && exactMessages[value]) return exactMessages[value];
  if (
    value &&
    status >= HttpStatus.INTERNAL_SERVER_ERROR &&
    looksTechnical(value)
  ) {
    return "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.";
  }

  if (value) {
    const matched = patterns.find(([pattern]) => pattern.test(value));
    if (matched) return matched[1];
    if (hasVietnamese(value) && !looksTechnical(value)) return value;
  }

  if (status === HttpStatus.UNAUTHORIZED)
    return "Bạn cần đăng nhập để tiếp tục.";
  if (status === HttpStatus.FORBIDDEN)
    return "Bạn không có quyền thực hiện thao tác này.";
  if (status === HttpStatus.NOT_FOUND) return "Không tìm thấy dữ liệu yêu cầu.";
  if (status === HttpStatus.BAD_REQUEST) return "Dữ liệu gửi lên chưa hợp lệ.";
  if (status === HttpStatus.CONFLICT)
    return "Dữ liệu đã tồn tại hoặc bị trùng.";
  if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
    return "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.";
  }
  return "Có lỗi xảy ra. Vui lòng thử lại.";
}

function hasVietnamese(value: string) {
  return /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(
    value,
  );
}

function looksTechnical(value: string) {
  return /p2028|p2024|prisma|database|sql|transaction|reconciliation|finalization|payment intent|payload|endpoint|worker|queue|connection pool|provider|webhook|callback|signature|r2|s3|jwt|token|stack|exception|constraint|undefined|null|object|buffer|mimetype|property .+ should not exist/i.test(
    value,
  );
}

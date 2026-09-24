import {
  Banknote,
  Bell,
  Boxes,
  Compass,
  CreditCard,
  Download,
  Flag,
  FolderTree,
  Home,
  LayoutDashboard,
  MessageCircle,
  ReceiptText,
  RotateCcw,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  UserRound,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import type { User } from "@/types/user";

export type QuickSearchAudience = "public" | "authenticated" | "seller" | "admin";

export interface QuickSearchRoute {
  id: string;
  label: string;
  description: string;
  href: string;
  keywords: string[];
  icon: LucideIcon;
  audience: QuickSearchAudience;
  priority: number;
}

export const quickSearchRoutes: readonly QuickSearchRoute[] = [
  {
    id: "home",
    label: "Trang chủ",
    description: "Về trang chính của CodeMarket",
    href: "/",
    keywords: ["home", "trang chính", "trang chủ"],
    icon: Home,
    audience: "public",
    priority: 100,
  },
  {
    id: "products",
    label: "Sản phẩm",
    description: "Mã nguồn, template và plugin",
    href: "/products",
    keywords: ["product", "products", "sản phẩm", "mã nguồn", "template", "plugin"],
    icon: Boxes,
    audience: "public",
    priority: 95,
  },
  {
    id: "top-sellers",
    label: "Bảng xếp hạng người bán",
    description: "Khám phá những người bán nổi bật",
    href: "/top-sellers",
    keywords: ["top seller", "seller ranking", "xếp hạng", "người bán nổi bật"],
    icon: Compass,
    audience: "public",
    priority: 75,
  },
  {
    id: "nextjs-category",
    label: "Danh mục Next.js",
    description: "Sản phẩm công nghệ Next.js",
    href: "/categories/nextjs",
    keywords: ["next", "nextjs", "next.js", "category", "danh mục"],
    icon: FolderTree,
    audience: "public",
    priority: 70,
  },
  {
    id: "ui-kits-category",
    label: "Danh mục UI Kits",
    description: "Bộ giao diện và UI kit",
    href: "/categories/ui-templates",
    keywords: ["ui", "ui kit", "ui kits", "giao diện", "template"],
    icon: FolderTree,
    audience: "public",
    priority: 68,
  },
  {
    id: "become-seller",
    label: "Trở thành người bán",
    description: "Mở gian hàng và bán sản phẩm số",
    href: "/become-seller",
    keywords: ["seller", "người bán", "gian hàng", "đăng ký bán hàng"],
    icon: Store,
    audience: "public",
    priority: 60,
  },
  {
    id: "login",
    label: "Đăng nhập",
    description: "Đăng nhập vào tài khoản của bạn",
    href: "/login",
    keywords: ["login", "đăng nhập", "tài khoản"],
    icon: UserRound,
    audience: "public",
    priority: 45,
  },
  {
    id: "register",
    label: "Đăng ký",
    description: "Tạo tài khoản CodeMarket",
    href: "/register",
    keywords: ["register", "đăng ký", "tạo tài khoản"],
    icon: UserRound,
    audience: "public",
    priority: 40,
  },
  {
    id: "account",
    label: "Tài khoản của tôi",
    description: "Hồ sơ và cài đặt tài khoản",
    href: "/dashboard",
    keywords: ["account", "profile", "hồ sơ", "tài khoản"],
    icon: UserRound,
    audience: "authenticated",
    priority: 88,
  },
  {
    id: "cart",
    label: "Giỏ hàng",
    description: "Xem các sản phẩm đang chọn",
    href: "/cart",
    keywords: ["cart", "giỏ hàng", "mua hàng"],
    icon: ShoppingCart,
    audience: "authenticated",
    priority: 90,
  },
  {
    id: "purchases",
    label: "Đơn mua",
    description: "Theo dõi các đơn hàng đã mua",
    href: "/dashboard/purchases",
    keywords: ["purchase", "purchases", "đơn mua", "đơn hàng của tôi"],
    icon: ReceiptText,
    audience: "authenticated",
    priority: 86,
  },
  {
    id: "downloads",
    label: "Tệp đã mua",
    description: "Tải xuống sản phẩm đã mua",
    href: "/dashboard/downloads",
    keywords: ["download", "downloads", "tải xuống", "tệp đã mua"],
    icon: Download,
    audience: "authenticated",
    priority: 80,
  },
  {
    id: "messages",
    label: "Tin nhắn",
    description: "Mở hộp thư trao đổi",
    href: "/messages",
    keywords: ["message", "messages", "tin nhắn", "chat"],
    icon: MessageCircle,
    audience: "authenticated",
    priority: 78,
  },
  {
    id: "notifications",
    label: "Thông báo",
    description: "Xem thông báo tài khoản",
    href: "/notifications",
    keywords: ["notification", "thông báo"],
    icon: Bell,
    audience: "authenticated",
    priority: 72,
  },
  {
    id: "seller-center",
    label: "Trung tâm người bán",
    description: "Quản lý gian hàng của bạn",
    href: "/seller",
    keywords: ["seller", "seller center", "người bán", "trung tâm người bán"],
    icon: Store,
    audience: "seller",
    priority: 94,
  },
  {
    id: "seller-products",
    label: "Sản phẩm của tôi",
    description: "Quản lý sản phẩm trong gian hàng",
    href: "/seller/products",
    keywords: ["seller products", "sản phẩm của tôi", "quản lý sản phẩm"],
    icon: Boxes,
    audience: "seller",
    priority: 84,
  },
  {
    id: "seller-orders",
    label: "Đơn hàng người bán",
    description: "Theo dõi đơn hàng của gian hàng",
    href: "/seller/orders",
    keywords: ["seller orders", "đơn hàng", "đơn bán"],
    icon: ReceiptText,
    audience: "seller",
    priority: 82,
  },
  {
    id: "seller-finance",
    label: "Tài chính người bán",
    description: "Xem ví và lịch sử giao dịch",
    href: "/seller/wallet",
    keywords: ["seller finance", "ví", "giao dịch", "tài chính"],
    icon: WalletCards,
    audience: "seller",
    priority: 76,
  },
  {
    id: "seller-payouts",
    label: "Rút tiền",
    description: "Theo dõi các yêu cầu rút tiền",
    href: "/seller/payouts",
    keywords: ["payout", "withdraw", "rút", "rút tiền"],
    icon: Banknote,
    audience: "seller",
    priority: 74,
  },
  {
    id: "seller-disputes",
    label: "Tranh chấp người bán",
    description: "Xử lý các tranh chấp của gian hàng",
    href: "/seller/disputes",
    keywords: ["seller dispute", "tranh chấp", "khiếu nại"],
    icon: Flag,
    audience: "seller",
    priority: 64,
  },
  {
    id: "admin-dashboard",
    label: "Quản trị",
    description: "Bảng điều khiển quản trị",
    href: "/admin",
    keywords: ["admin", "quản trị", "dashboard"],
    icon: Shield,
    audience: "admin",
    priority: 96,
  },
  {
    id: "admin-products",
    label: "Quản lý sản phẩm",
    description: "Kiểm duyệt và quản lý sản phẩm",
    href: "/admin/products",
    keywords: ["admin products", "quản lý sản phẩm", "kiểm duyệt sản phẩm"],
    icon: Boxes,
    audience: "admin",
    priority: 83,
  },
  {
    id: "admin-orders",
    label: "Quản lý đơn hàng",
    description: "Xem toàn bộ đơn hàng",
    href: "/admin/orders",
    keywords: ["admin orders", "đơn hàng quản trị"],
    icon: ReceiptText,
    audience: "admin",
    priority: 74,
  },
  {
    id: "admin-payouts",
    label: "Quản lý rút tiền",
    description: "Xử lý yêu cầu rút tiền của người bán",
    href: "/admin/payouts",
    keywords: ["admin payout", "rút tiền quản trị", "payout"],
    icon: CreditCard,
    audience: "admin",
    priority: 78,
  },
  {
    id: "admin-users",
    label: "Quản lý người dùng",
    description: "Quản lý tài khoản người dùng",
    href: "/admin/users",
    keywords: ["admin users", "người dùng", "tài khoản người dùng"],
    icon: Users,
    audience: "admin",
    priority: 68,
  },
  {
    id: "admin-settings",
    label: "Cài đặt hệ thống",
    description: "Cấu hình và vận hành hệ thống",
    href: "/admin/system",
    keywords: ["admin settings", "settings", "cài đặt", "hệ thống"],
    icon: Settings,
    audience: "admin",
    priority: 62,
  },
  {
    id: "admin-refunds",
    label: "Hoàn tiền",
    description: "Xử lý yêu cầu hoàn tiền",
    href: "/admin/refunds",
    keywords: ["refund", "refunds", "hoàn tiền"],
    icon: RotateCcw,
    audience: "admin",
    priority: 60,
  },
  {
    id: "admin-sellers",
    label: "Quản lý người bán",
    description: "Kiểm duyệt và hỗ trợ người bán",
    href: "/admin/sellers",
    keywords: ["admin sellers", "người bán", "seller management"],
    icon: Store,
    audience: "admin",
    priority: 66,
  },
  {
    id: "admin-categories",
    label: "Danh mục sản phẩm",
    description: "Quản lý danh mục sản phẩm",
    href: "/admin/categories",
    keywords: ["admin categories", "danh mục", "category"],
    icon: FolderTree,
    audience: "admin",
    priority: 55,
  },
  {
    id: "admin-reports",
    label: "Báo cáo sản phẩm",
    description: "Xem báo cáo và kiểm duyệt nội dung",
    href: "/admin/reports",
    keywords: ["admin reports", "báo cáo", "report"],
    icon: Flag,
    audience: "admin",
    priority: 58,
  },
  {
    id: "admin-audit-logs",
    label: "Nhật ký hệ thống",
    description: "Theo dõi hoạt động quản trị",
    href: "/admin/audit-logs",
    keywords: ["audit", "audit logs", "nhật ký", "lịch sử"],
    icon: LayoutDashboard,
    audience: "admin",
    priority: 50,
  },
];

export function normalizeSearchText(value: string) {
  return value
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s/.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanSearchQuery(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function isQuickSearchRouteVisible(
  route: QuickSearchRoute,
  user: User | null,
  authLoading: boolean,
) {
  if (route.id === "login" || route.id === "register") {
    return !authLoading && !user;
  }
  if (route.audience === "public") return true;
  if (authLoading || !user) return false;
  if (route.audience === "authenticated") return true;
  if (route.audience === "seller") {
    return Boolean(user.hasSellerProfile || user.role.name === "seller");
  }
  return user.role.name === "admin";
}

export function getQuickSearchRouteScore(route: QuickSearchRoute, query: string) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return route.priority;

  const label = normalizeSearchText(route.label);
  const keywords = route.keywords.map(normalizeSearchText);
  if (label === normalizedQuery) return 10000 + route.priority;
  if (label.startsWith(normalizedQuery)) return 8000 + route.priority;
  if (keywords.some((keyword) => keyword.startsWith(normalizedQuery))) {
    return 6000 + route.priority;
  }
  if (label.includes(normalizedQuery)) return 4000 + route.priority;
  if (keywords.some((keyword) => keyword.includes(normalizedQuery))) {
    return 2000 + route.priority;
  }
  return 0;
}

export function matchQuickSearchRoutes(
  routes: readonly QuickSearchRoute[],
  query: string,
  limit = 8,
) {
  const normalizedQuery = normalizeSearchText(query);
  return routes
    .map((route) => ({ route, score: getQuickSearchRouteScore(route, normalizedQuery) }))
    .filter(({ score }) => !normalizedQuery || score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map(({ route }) => route);
}

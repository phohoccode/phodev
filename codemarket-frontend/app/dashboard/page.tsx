import Link from "next/link";
import {
  Download,
  Flag,
  MessageCirclePlus,
  MessageSquareIcon,
  MessageSquareWarning,
  ReceiptText,
  ShoppingCart,
  Store,
} from "lucide-react";
import { VI } from "@/lib/i18n/vi";

const cards = [
  {
    href: "/dashboard/purchases",
    label: VI.DASHBOARD.PURCHASES,
    text: VI.DASHBOARD.PURCHASES_DESC,
    icon: ReceiptText,
    tone: "bg-acid",
  },
  {
    href: "/dashboard/downloads",
    label: VI.DASHBOARD.DOWNLOADS,
    text: VI.DASHBOARD.DOWNLOADS_DESC,
    icon: Download,
    tone: "bg-paper",
  },
  {
    href: "/cart",
    label: VI.CART.CART,
    text: VI.DASHBOARD.CART_DESC,
    icon: ShoppingCart,
    tone: "bg-paper",
  },
  {
    href: "/dashboard/reports",
    label: "Báo cáo của tôi",
    text: "Theo dõi các báo cáo sản phẩm bạn đã gửi.",
    icon: Flag,
    tone: "bg-paper",
  },
  {
    href: "/dashboard/disputes",
    label: "Tranh chấp của tôi",
    text: "Theo dõi và phản hồi tranh chấp mua hàng của bạn.",
    icon: MessageSquareWarning,
    tone: "bg-paper",
  },
  {
    href: "/become-seller",
    label: VI.SELLER.BECOME_SELLER,
    text: VI.DASHBOARD.BECOME_SELLER_DESC,
    icon: Store,
    tone: "bg-paper",
  },
  {
    href: "/dashboard/settings/messenger",
    label: "Kết nối Messenger",
    text: "Kết nối tài khoản của bạn với Messenger để nhận thông báo và hỗ trợ.",
    icon: MessageCirclePlus,
    tone: "bg-paper",
  },
];

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.NAV.DASHBOARD}
        </p>
        <h1 className="mt-2 neo-page-title">{VI.DASHBOARD.MY_ACCOUNT}</h1>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="neo-card-hover bg-white p-5"
            >
              <span
                className={`grid h-12 w-12 place-items-center border-2 border-black shadow-brutal-sm ${card.tone}`}
              >
                <Icon className="h-5 w-5 text-black" />
              </span>
              <h2 className="mt-4 neo-card-title">{card.label}</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-muted">
                {card.text}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

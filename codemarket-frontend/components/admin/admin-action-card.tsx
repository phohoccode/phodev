import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";

type AdminActionCardProps = {
  href: string;
  label: string;
  count: number;
  description: string;
  detail?: string;
  tone?: "yellow" | "blue" | "pink" | "green";
  icon: LucideIcon;
};

const tones = {
  yellow: "bg-acid",
  blue: "bg-paper",
  pink: "bg-punch",
  green: "bg-grass",
};

export function AdminActionCard({
  href,
  label,
  count,
  description,
  detail,
  tone = "yellow",
  icon: Icon,
}: AdminActionCardProps) {
  return (
    <Link
      href={href}
      className="group flex min-h-56 flex-col border-2 border-black bg-white p-5 shadow-brutal transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg focus:outline-none focus:ring-4 focus:ring-acid"
      aria-label={`${label}: ${count} việc cần xử lý`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-black uppercase text-black">{label}</p>
        <span
          className={`grid h-10 w-10 shrink-0 place-items-center border-2 border-black ${tones[tone]} shadow-brutal-sm`}
        >
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-4 text-4xl font-black tabular-nums text-black">
        {count}
      </p>
      <p className="mt-2 text-sm font-bold text-muted">{description}</p>
      {detail ? (
        <p className="mt-1 text-xs font-black uppercase text-black">{detail}</p>
      ) : null}
      <span className="mt-auto flex items-center gap-2 pt-5 text-xs font-black uppercase text-black underline decoration-2 underline-offset-4">
        Xem danh sách
        <ArrowRight
          aria-hidden="true"
          className="h-4 w-4 transition group-hover:translate-x-1"
        />
      </span>
    </Link>
  );
}

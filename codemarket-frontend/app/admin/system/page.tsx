import type { ReactNode } from "react";
import Link from "next/link";
import { FileArchive, HardDrive, Settings } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { AdminPageHeader } from "@/components/admin/admin-page-header";

export default function AdminSystemPage() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Hệ thống"
        description="Quản lý các chức năng vận hành và cấu hình hệ thống."
        actions={
          <span className="grid h-14 w-14 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <Settings aria-hidden="true" className="h-6 w-6" />
          </span>
        }
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <OperationCard
          eyebrow="Vận hành hệ thống"
          title="Chế độ bảo trì"
          description="Quản lý trạng thái, phạm vi ảnh hưởng và thời gian bảo trì của hệ thống."
          href="/admin/system/maintenance"
          icon={<Settings aria-hidden="true" className="h-5 w-5" />}
          label="Mở cấu hình"
        />
        <OperationCard
          eyebrow="Vận hành lưu trữ"
          title="Dọn dẹp Cloudflare R2"
          description="Theo dõi retry queue, lỗi terminal và đưa tác vụ FAILED vào hàng đợi lại an toàn."
          href="/admin/system/r2-cleanup"
          icon={<HardDrive aria-hidden="true" className="h-5 w-5" />}
          label="Mở vận hành R2"
        />
        <OperationCard
          eyebrow="Kiểm tra tệp sản phẩm"
          title="Quản lý tệp"
          description="Tìm kiếm source theo sản phẩm, người bán và phiên bản từ business inventory trong cơ sở dữ liệu."
          href="/admin/system/files"
          icon={<FileArchive aria-hidden="true" className="h-5 w-5" />}
          label="Mở quản lý tệp"
        />
      </section>
    </div>
  );
}

function OperationCard({
  eyebrow,
  title,
  description,
  href,
  icon,
  label,
}: {
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  icon: ReactNode;
  label: string;
}) {
  return (
    <section className="neo-card flex flex-col gap-4 bg-white p-5">
      <div className="min-w-0">
        <p className="text-xs font-black uppercase text-muted">{eyebrow}</p>
        <h2 className="mt-1 text-xl font-black uppercase text-black">
          {title}
        </h2>
        <p className="mt-2 text-sm font-semibold leading-6 text-muted">
          {description}
        </p>
      </div>
      <Link href={href} className={buttonClassName("yellow", "self-start")}>
        {icon}
        {label}
      </Link>
    </section>
  );
}

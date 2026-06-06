import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type PolicySection = {
  title: string;
  body: string;
};

type PolicyPageProps = {
  title: string;
  updatedAt: string;
  intro: string;
  sections: PolicySection[];
};

export function PolicyPage({ title, updatedAt, intro, sections }: PolicyPageProps) {
  return (
    <main className="mx-auto max-w-4xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <Link
        href="/"
        className="inline-flex items-center gap-2 font-black uppercase underline decoration-4 underline-offset-4"
      >
        <ArrowLeft className="h-4 w-4" />
        Về trang chủ
      </Link>

      <section className="neo-panel mt-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-muted">
          Cập nhật: {updatedAt}
        </p>
        <h1 className="mt-2 break-words neo-section-title lg:text-4xl">
          {title}
        </h1>
        <p className="mt-4 break-words text-sm font-semibold leading-7 text-muted sm:text-base">
          {intro}
        </p>
        <p className="mt-4 border-2 border-black bg-acid p-3 text-sm font-black text-black shadow-brutal-sm">
          Nội dung dưới đây là bản mẫu tham khảo cho sản phẩm MVP, không phải tư vấn pháp lý.
        </p>
      </section>

      <div className="mt-6 grid gap-4">
        {sections.map((section) => (
          <article key={section.title} className="neo-card bg-white p-5">
            <h2 className="break-words text-lg font-black uppercase text-black sm:text-xl">
              {section.title}
            </h2>
            <p className="mt-3 break-words text-sm font-semibold leading-7 text-muted">
              {section.body}
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}

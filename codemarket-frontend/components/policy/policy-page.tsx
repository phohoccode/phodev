import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, List } from "lucide-react";
import { POLICY_LAST_UPDATED, POLICY_LINKS } from "@/lib/policy";

export type PolicySection = {
  id: string;
  title: string;
  content: ReactNode;
};

type PolicyPageProps = {
  path: string;
  title: string;
  intro: string;
  sections: PolicySection[];
};

export function PolicyPage({ path, title, intro, sections }: PolicyPageProps) {
  const relatedPolicies = POLICY_LINKS.filter((policy) => policy.href !== path);

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <Link
        href="/"
        className="inline-flex items-center gap-2 font-black uppercase underline decoration-4 underline-offset-4"
      >
        <ArrowLeft className="h-4 w-4" />
        Về trang chủ
      </Link>

      <header className="neo-panel mt-6 bg-paper p-5 sm:p-7">
        <p className="text-sm font-black uppercase text-muted">
          Cập nhật lần cuối: {POLICY_LAST_UPDATED}
        </p>
        <h1 className="mt-2 break-words neo-section-title lg:text-4xl">
          {title}
        </h1>
        <p className="mt-4 break-words text-sm font-semibold leading-7 text-muted sm:text-base">
          {intro}
        </p>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav
            aria-label={`Mục lục ${title}`}
            className="neo-card bg-white p-4 shadow-brutal-sm"
          >
            <div className="flex items-center gap-2 border-b-2 border-black pb-3">
              <List aria-hidden="true" className="h-4 w-4" />
              <h2 className="font-black uppercase text-black">Nội dung</h2>
            </div>
            <ol className="mt-3 grid gap-2 text-sm font-bold text-muted">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="block rounded-sm px-1 py-1 hover:bg-acid hover:text-black focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
                  >
                    {index + 1}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <article className="neo-card bg-white p-5 sm:p-7">
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-heading`}
              className={
                index === 0
                  ? "scroll-mt-24"
                  : "scroll-mt-24 border-t-2 border-black/15 pt-7"
              }
            >
              <h2
                id={`${section.id}-heading`}
                className="break-words text-xl font-black uppercase text-black sm:text-2xl"
              >
                {index + 1}. {section.title}
              </h2>
              <div className="mt-4 space-y-4 break-words text-sm font-semibold leading-7 text-muted sm:text-base sm:leading-8 [&_a]:font-black [&_a]:text-black [&_a]:underline [&_a]:decoration-2 [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:space-y-2">
                {section.content}
              </div>
            </section>
          ))}

          <section className="mt-8 border-t-2 border-black pt-6" aria-labelledby="policy-links-heading">
            <h2 id="policy-links-heading" className="text-lg font-black uppercase text-black">
              Xem thêm
            </h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {relatedPolicies.map((policy) => (
                <li key={policy.href}>
                  <Link
                    href={policy.href}
                    className="inline-flex font-black text-black underline decoration-4 underline-offset-4"
                  >
                    {policy.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </div>
    </main>
  );
}

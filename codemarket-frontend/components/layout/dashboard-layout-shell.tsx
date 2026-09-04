"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Menu, X, type LucideIcon } from "lucide-react";

export interface DashboardNavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  badgeLabel?: string;
}

export interface DashboardNavigationGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: DashboardNavigationItem[];
  badge?: string;
  badgeLabel?: string;
}

export interface DashboardNavigationAction {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}

export type DashboardNavigationEntry =
  | DashboardNavigationItem
  | DashboardNavigationGroup
  | DashboardNavigationAction;

interface DashboardLayoutShellProps {
  children: ReactNode;
  drawerId: string;
  triggerLabel: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  navigationLabel: string;
  openMenuLabel: string;
  closeMenuLabel: string;
  navItems: DashboardNavigationEntry[];
  highlightActiveRoute?: boolean;
}

function focusableElements(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => !element.hasAttribute("disabled"));
}

function isActiveRoute(pathname: string, href: string, rootHref: string) {
  return (
    pathname === href ||
    (href !== rootHref && pathname.startsWith(`${href}/`))
  );
}

function isNavigationGroup(
  entry: DashboardNavigationEntry,
): entry is DashboardNavigationGroup {
  return "items" in entry;
}

function isNavigationAction(
  entry: DashboardNavigationEntry,
): entry is DashboardNavigationAction {
  return "onClick" in entry;
}

export function DashboardLayoutShell({
  children,
  drawerId,
  triggerLabel,
  title,
  subtitle,
  icon: HeaderIcon,
  navigationLabel,
  openMenuLabel,
  closeMenuLabel,
  navItems,
  highlightActiveRoute = false,
}: DashboardLayoutShellProps) {
  const pathname = usePathname();
  const firstEntry = navItems[0];
  const rootHref =
    firstEntry && "href" in firstEntry ? firstEntry.href : "";
  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    return new Set(
      navItems
        .filter(isNavigationGroup)
        .filter((group) =>
          group.items.some((item) =>
            isActiveRoute(pathname, item.href, rootHref),
          ),
        )
        .map((group) => group.id),
    );
  });
  const drawerRef = useRef<HTMLElement | null>(null);
  const openButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerInteractive = open || isDesktop;

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const syncDesktopState = () => {
      setIsDesktop(media.matches);
      if (media.matches) setOpen(false);
    };

    syncDesktopState();
    media.addEventListener("change", syncDesktopState);

    return () => {
      media.removeEventListener("change", syncDesktopState);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
    const activeGroupIds = navItems
      .filter(isNavigationGroup)
      .filter((group) =>
        group.items.some((item) =>
          isActiveRoute(pathname, item.href, rootHref),
        ),
      )
      .map((group) => group.id);

    if (activeGroupIds.length > 0) {
      setOpenGroups((current) => {
        const next = new Set(current);
        activeGroupIds.forEach((id) => next.add(id));
        return next;
      });
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const drawer = drawerRef.current;
    const firstFocusable = drawer ? focusableElements(drawer)[0] : null;
    firstFocusable?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        openButtonRef.current?.focus();
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) return;

      const items = focusableElements(drawerRef.current);
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="mx-auto grid max-w-[90rem] gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[320px_1fr] lg:px-8 lg:py-8">
      <div className="lg:hidden">
        <button
          ref={openButtonRef}
          type="button"
          aria-controls={drawerId}
          aria-expanded={open}
          aria-label={openMenuLabel}
          onClick={() => setOpen(true)}
          className="inline-flex h-11 items-center justify-center gap-2 border-2 border-black bg-acid px-4 text-sm font-black uppercase shadow-[3px_3px_0_#000] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-white focus:outline-none focus:ring-4 focus:ring-acid"
        >
          <Menu aria-hidden="true" className="h-5 w-5" />
          {triggerLabel}
        </button>
      </div>

      {open ? (
        <button
          type="button"
          aria-label={closeMenuLabel}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        id={drawerId}
        ref={drawerRef}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={navigationLabel}
        aria-hidden={!drawerInteractive}
        className={`neo-card fixed left-3 top-3 z-50 max-h-[calc(100dvh-1.5rem)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto bg-white p-4 transition-transform duration-200 ease-out lg:sticky lg:top-24 lg:z-auto lg:h-fit lg:max-h-[calc(100vh-7rem)] lg:w-auto lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-[calc(100%+1.5rem)]"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-black pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
              <HeaderIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-black uppercase text-black">
                {title}
              </p>
              <p className="text-xs font-bold uppercase text-muted">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={closeMenuLabel}
            className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-white shadow-brutal-sm transition hover:bg-acid focus:outline-none focus:ring-4 focus:ring-acid lg:hidden"
            onClick={() => setOpen(false)}
            tabIndex={drawerInteractive ? undefined : -1}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <nav className="mt-4 grid gap-2" aria-label={navigationLabel}>
          {navItems.map((entry) => {
            if (isNavigationGroup(entry)) {
              const GroupIcon = entry.icon;
              const expanded = openGroups.has(entry.id);
              const active = entry.items.some((item) =>
                isActiveRoute(pathname, item.href, rootHref),
              );
              const groupItemsId = `${drawerId}-${entry.id}`;

              return (
                <div key={entry.id} className="grid gap-2">
                  <button
                    type="button"
                    aria-controls={groupItemsId}
                    aria-expanded={expanded}
                    onClick={() =>
                      setOpenGroups((current) => {
                        const next = new Set(current);
                        if (next.has(entry.id)) next.delete(entry.id);
                        else next.add(entry.id);
                        return next;
                      })
                    }
                    tabIndex={drawerInteractive ? undefined : -1}
                    className={`flex w-full items-center gap-2 border-2 border-black px-3 py-2 text-left text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid ${
                      highlightActiveRoute && active ? "bg-acid" : "bg-paper"
                    }`}
                  >
                    <GroupIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 truncate">{entry.label}</span>
                    {entry.badge ? (
                      <span
                        className="ml-auto inline-flex min-w-7 shrink-0 items-center justify-center border-2 border-black bg-punch px-1.5 py-0.5 text-[11px] font-black leading-none tabular-nums shadow-[2px_2px_0_#000]"
                        aria-label={entry.badgeLabel}
                      >
                        {entry.badge}
                      </span>
                    ) : null}
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {expanded ? (
                    <div
                      id={groupItemsId}
                      className="ml-2 grid gap-2 border-l-4 border-black pl-3"
                    >
                      {entry.items.map((item) => {
                        const ItemIcon = item.icon;
                        const itemActive = isActiveRoute(
                          pathname,
                          item.href,
                          rootHref,
                        );

                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            aria-current={itemActive ? "page" : undefined}
                            onClick={() => setOpen(false)}
                            tabIndex={drawerInteractive ? undefined : -1}
                            className={`flex items-center gap-2 border-2 border-black px-3 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid ${
                              highlightActiveRoute && itemActive
                                ? "bg-acid"
                                : "bg-paper"
                            }`}
                          >
                            <ItemIcon
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0"
                            />
                            <span className="min-w-0 truncate">
                              {item.label}
                            </span>
                            {item.badge ? (
                              <span
                                className="ml-auto inline-flex min-w-7 shrink-0 items-center justify-center border-2 border-black bg-punch px-1.5 py-0.5 text-[11px] font-black leading-none tabular-nums shadow-[2px_2px_0_#000]"
                                aria-label={item.badgeLabel}
                              >
                                {item.badge}
                              </span>
                            ) : null}
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            }

            if (isNavigationAction(entry)) {
              const ActionIcon = entry.icon;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    entry.onClick();
                  }}
                  tabIndex={drawerInteractive ? undefined : -1}
                  className="flex w-full items-center gap-2 border-2 border-black bg-paper px-3 py-2 text-left text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid"
                >
                  <ActionIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 truncate">{entry.label}</span>
                </button>
              );
            }

            const ItemIcon = entry.icon;
            const active = isActiveRoute(pathname, entry.href, rootHref);
            return (
              <Link
                key={entry.href}
                href={entry.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                tabIndex={drawerInteractive ? undefined : -1}
                className={`flex items-center gap-2 border-2 border-black px-3 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid ${
                  highlightActiveRoute && active ? "bg-acid" : "bg-paper"
                }`}
              >
                <ItemIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="min-w-0 truncate">{entry.label}</span>
                {entry.badge ? (
                  <span
                    className="ml-auto inline-flex min-w-7 shrink-0 items-center justify-center border-2 border-black bg-punch px-1.5 py-0.5 text-[11px] font-black leading-none tabular-nums shadow-[2px_2px_0_#000]"
                    aria-label={entry.badgeLabel}
                  >
                    {entry.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </aside>

      <section className="min-w-0 lg:col-start-2">{children}</section>
    </div>
  );
}

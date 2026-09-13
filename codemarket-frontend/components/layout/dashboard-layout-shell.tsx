"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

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

const collapsedControlSizeClass = "h-12 w-12 shrink-0";
const collapsedNavItemClass = `${collapsedControlSizeClass} mx-auto flex items-center justify-center gap-0 p-0`;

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
  collapsible?: boolean;
  collapsePreferenceKey?: string;
  wideContent?: boolean;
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
  collapsible = false,
  collapsePreferenceKey,
  wideContent = false,
}: DashboardLayoutShellProps) {
  const pathname = usePathname();
  const firstEntry = navItems[0];
  const rootHref =
    firstEntry && "href" in firstEntry ? firstEntry.href : "";
  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [collapsePreferenceReady, setCollapsePreferenceReady] = useState(
    !collapsible || !collapsePreferenceKey,
  );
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
  const desktopCollapsed = collapsible && isDesktop && collapsed;

  useEffect(() => {
    if (!collapsible || !collapsePreferenceKey) {
      setCollapsePreferenceReady(true);
      return;
    }

    try {
      setCollapsed(
        window.localStorage.getItem(collapsePreferenceKey) === "true",
      );
    } catch {
      // Keep the expanded default when browser storage is unavailable.
    } finally {
      setCollapsePreferenceReady(true);
    }
  }, [collapsible, collapsePreferenceKey]);

  useEffect(() => {
    if (!collapsible || !collapsePreferenceKey || !collapsePreferenceReady) {
      return;
    }

    try {
      window.localStorage.setItem(collapsePreferenceKey, String(collapsed));
    } catch {
      // The sidebar still works for this session when browser storage is unavailable.
    }
  }, [collapsible, collapsePreferenceKey, collapsePreferenceReady, collapsed]);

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
    <div
      className={cn(
        "mx-auto grid gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:px-8 lg:py-8",
        wideContent ? "w-full max-w-none" : "max-w-[90rem]",
        collapsible &&
          "lg:transition-[grid-template-columns] lg:duration-200 motion-reduce:transition-none",
        collapsible
          ? desktopCollapsed
            ? "lg:grid-cols-[84px_minmax(0,1fr)]"
            : "lg:grid-cols-[320px_minmax(0,1fr)]"
          : "lg:grid-cols-[320px_1fr]",
      )}
    >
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
        className={cn(
          "neo-card fixed left-3 top-3 z-50 max-h-[calc(100dvh-1.5rem)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto bg-white p-4 transition-transform duration-200 ease-out lg:sticky lg:top-24 lg:z-auto lg:h-fit lg:max-h-[calc(100vh-7rem)] lg:w-auto lg:translate-x-0",
          collapsible && "overflow-x-hidden",
          collapsible &&
            "lg:transition-[transform,padding] lg:duration-200 motion-reduce:transition-none",
          open ? "translate-x-0" : "-translate-x-[calc(100%+1.5rem)]",
        )}
      >
        <div
          className={cn(
            "flex items-center justify-between gap-3 border-b-2 border-black pb-4",
            desktopCollapsed &&
              "min-w-12 flex-col-reverse justify-end gap-2",
            collapsible && "lg:sticky lg:top-0 lg:z-10 lg:bg-white",
          )}
        >
          <div
            className={cn(
              "flex min-w-0 items-center gap-3",
              desktopCollapsed && "justify-center",
            )}
          >
            <span
              title={desktopCollapsed ? title : undefined}
              className={cn(
                "grid shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm",
                desktopCollapsed
                  ? collapsedControlSizeClass
                  : "h-11 w-11",
              )}
            >
              <HeaderIcon aria-hidden="true" className="h-5 w-5" />
            </span>
            {!desktopCollapsed ? (
              <div className="min-w-0">
                <p
                  className={cn(
                    "truncate font-black uppercase text-black",
                    collapsible
                      ? "text-sm leading-tight"
                      : "text-base",
                  )}
                >
                  {title}
                </p>
                <p className="text-xs font-bold uppercase text-muted">
                  {subtitle}
                </p>
              </div>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {collapsible ? (
              <button
                type="button"
                aria-controls={drawerId}
                aria-expanded={!desktopCollapsed}
                aria-label={
                  desktopCollapsed
                    ? "Mở rộng thanh điều hướng"
                    : "Thu gọn thanh điều hướng"
                }
                title={
                  desktopCollapsed
                    ? "Mở rộng thanh điều hướng"
                    : "Thu gọn thanh điều hướng"
                }
                className={cn(
                  "hidden shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm transition hover:bg-white focus:outline-none focus:ring-4 focus:ring-acid lg:grid",
                  desktopCollapsed
                    ? collapsedControlSizeClass
                    : "h-11 w-11",
                )}
                onClick={() => setCollapsed((current) => !current)}
              >
                {desktopCollapsed ? (
                  <ChevronRight aria-hidden="true" className="h-5 w-5" />
                ) : (
                  <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                )}
              </button>
            ) : null}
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
        </div>
        <nav
          className={cn(
            "mt-4 grid gap-2",
            desktopCollapsed && "min-w-12",
          )}
          aria-label={navigationLabel}
        >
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
                    aria-controls={
                      desktopCollapsed ? undefined : groupItemsId
                    }
                    aria-expanded={desktopCollapsed ? false : expanded}
                    aria-label={
                      desktopCollapsed
                        ? `${entry.label}; mở rộng thanh điều hướng và hiển thị mục con`
                        : undefined
                    }
                    title={desktopCollapsed ? entry.label : undefined}
                    onClick={() => {
                      if (desktopCollapsed) {
                        setCollapsed(false);
                        setOpenGroups((current) =>
                          new Set(current).add(entry.id),
                        );
                        return;
                      }

                      setOpenGroups((current) => {
                        const next = new Set(current);
                        if (next.has(entry.id)) next.delete(entry.id);
                        else next.add(entry.id);
                        return next;
                      });
                    }}
                    tabIndex={drawerInteractive ? undefined : -1}
                    className={cn(
                      "border-2 border-black text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid",
                      desktopCollapsed
                        ? collapsedNavItemClass
                        : "flex w-full items-center gap-2 px-3 py-2 text-left",
                      highlightActiveRoute && active ? "bg-acid" : "bg-paper",
                    )}
                  >
                    <GroupIcon
                      aria-hidden="true"
                      className={cn(
                        "shrink-0",
                        desktopCollapsed ? "h-5 w-5" : "h-4 w-4",
                      )}
                    />
                    {!desktopCollapsed ? (
                      <span className="min-w-0 truncate">{entry.label}</span>
                    ) : null}
                    {!desktopCollapsed && entry.badge ? (
                      <span
                        className="ml-auto inline-flex min-w-7 shrink-0 items-center justify-center border-2 border-black bg-punch px-1.5 py-0.5 text-[11px] font-black leading-none tabular-nums shadow-[2px_2px_0_#000]"
                        aria-label={entry.badgeLabel}
                      >
                        {entry.badge}
                      </span>
                    ) : null}
                    {!desktopCollapsed ? (
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          expanded ? "rotate-180" : ""
                        }`}
                      />
                    ) : null}
                  </button>

                  {expanded && !desktopCollapsed ? (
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
                  aria-label={desktopCollapsed ? entry.label : undefined}
                  title={desktopCollapsed ? entry.label : undefined}
                  onClick={() => {
                    setOpen(false);
                    entry.onClick();
                  }}
                  tabIndex={drawerInteractive ? undefined : -1}
                  className={cn(
                    "border-2 border-black bg-paper text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid",
                    desktopCollapsed
                      ? collapsedNavItemClass
                      : "flex w-full items-center gap-2 px-3 py-2 text-left",
                  )}
                >
                  <ActionIcon
                    aria-hidden="true"
                    className={cn(
                      "shrink-0",
                      desktopCollapsed ? "h-5 w-5" : "h-4 w-4",
                    )}
                  />
                  {!desktopCollapsed ? (
                    <span className="min-w-0 truncate">{entry.label}</span>
                  ) : null}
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
                aria-label={desktopCollapsed ? entry.label : undefined}
                title={desktopCollapsed ? entry.label : undefined}
                onClick={() => setOpen(false)}
                tabIndex={drawerInteractive ? undefined : -1}
                className={cn(
                  "border-2 border-black text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface focus:outline-none focus:ring-4 focus:ring-acid",
                  desktopCollapsed
                    ? collapsedNavItemClass
                    : "flex items-center gap-2 px-3 py-2",
                  highlightActiveRoute && active ? "bg-acid" : "bg-paper",
                )}
              >
                <ItemIcon
                  aria-hidden="true"
                  className={cn(
                    "shrink-0",
                    desktopCollapsed ? "h-5 w-5" : "h-4 w-4",
                  )}
                />
                {!desktopCollapsed ? (
                  <span className="min-w-0 truncate">{entry.label}</span>
                ) : null}
                {!desktopCollapsed && entry.badge ? (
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

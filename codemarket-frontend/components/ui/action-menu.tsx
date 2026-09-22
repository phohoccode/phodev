"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn, neo } from "@/lib/utils";

export type ActionMenuItem = {
  key: string;
  label: string;
  icon?: ReactNode;
  href?: string;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
};

type ActionMenuProps = {
  label: string;
  items: ActionMenuItem[];
  disabled?: boolean;
  className?: string;
  size?: "default" | "compact";
  onOpenChange?: (open: boolean) => void;
};

type MenuPosition = { top: number; left: number };

export function ActionMenu({
  label,
  items,
  disabled = false,
  className,
  size = "default",
  onOpenChange,
}: ActionMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const enabledItems = items.filter((item) => !item.disabled);

  const setMenuOpen = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange],
  );

  const close = useCallback((restoreFocus = true) => {
    setMenuOpen(false);
    setPosition(null);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, [setMenuOpen]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 224;
    const menuHeight = Math.min(320, Math.max(48, items.length * 44 + 16));
    const gap = 8;
    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
    );
    const below = rect.bottom + gap;
    const top =
      below + menuHeight <= window.innerHeight - 8
        ? below
        : Math.max(8, rect.top - menuHeight - gap);
    setPosition({ top, left });
  }, [items.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (items.length === 0 && open) close(false);
  }, [close, items.length, open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        close(false);
      }
    };
    const handleWindowChange = () => updatePosition();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!enabledItems.length) return;
        setActiveIndex((current) => {
          const next = event.key === "ArrowDown" ? current + 1 : current - 1;
          return (next + enabledItems.length) % enabledItems.length;
        });
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleWindowChange);
    window.addEventListener("scroll", handleWindowChange, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleWindowChange);
      window.removeEventListener("scroll", handleWindowChange, true);
    };
  }, [close, enabledItems.length, open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const item = menuRef.current?.querySelector<HTMLElement>(
      `[data-action-index="${activeIndex}"]`,
    );
    item?.focus();
  }, [activeIndex, open, position]);

  if (!items.length) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          size === "compact"
            ? "grid h-9 w-9 shrink-0 place-items-center border-2 border-black bg-white text-black shadow-brutal-sm transition hover:bg-acid disabled:cursor-not-allowed disabled:opacity-60"
            : "grid h-12 w-12 shrink-0 place-items-center border-2 border-black bg-paper text-black shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid disabled:cursor-not-allowed disabled:opacity-60",
          neo.focus,
          className,
        )}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setActiveIndex(0);
            setMenuOpen(true);
          }
        }}
        onClick={() => {
          setActiveIndex(0);
          setMenuOpen(!open);
        }}
      >
        <MoreHorizontal
          aria-hidden="true"
          className={size === "compact" ? "h-4 w-4" : "h-5 w-5"}
        />
      </button>

      {open && position
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              className="fixed z-[99999] max-h-[min(20rem,calc(100dvh-1rem))] min-w-56 max-w-[calc(100vw-1rem)] overflow-y-auto border-2 border-black bg-white p-2"
              style={{ top: position.top, left: position.left }}
            >
              {items.map((item) => {
                const itemIndex = enabledItems.indexOf(item);
                const commonClass = cn(
                  "flex min-h-10 w-full items-center gap-2 px-3 py-2 text-left text-xs font-black uppercase leading-tight transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid",
                  item.destructive
                    ? "text-punch hover:text-white hover:bg-punch"
                    : "text-black hover:bg-acid",
                  item.disabled && "cursor-not-allowed opacity-50",
                );
                const activate = () => {
                  if (item.disabled) return;
                  close();
                  item.onSelect?.();
                };
                return (
                  <div key={item.key}>
                    {item.separatorBefore ? (
                      <div
                        className="my-2 border-t-2 border-black"
                        role="separator"
                      />
                    ) : null}
                    {item.href && !item.disabled ? (
                      <Link
                        href={item.href}
                        role="menuitem"
                        tabIndex={itemIndex === activeIndex ? 0 : -1}
                        data-action-index={itemIndex}
                        className={commonClass}
                        onClick={() => {
                          close();
                          item.onSelect?.();
                        }}
                      >
                        {item.icon}
                        <span className="min-w-0 break-words">
                          {item.label}
                        </span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={itemIndex === activeIndex ? 0 : -1}
                        data-action-index={itemIndex}
                        className={commonClass}
                        disabled={item.disabled}
                        onClick={activate}
                      >
                        {item.icon}
                        <span className="min-w-0 break-words">
                          {item.label}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

import { useLayoutEffect, type RefObject } from "react";

function isScrollableY(element: HTMLElement): boolean {
  const style = globalThis.getComputedStyle(element);
  return (
    element.scrollHeight > element.clientHeight &&
    ["auto", "overlay", "scroll"].includes(style.overflowY)
  );
}

function findScrollOwner(anchor: HTMLElement): HTMLElement | null {
  let current: HTMLElement | null = anchor;
  while (current) {
    if (isScrollableY(current)) return current;
    current = current.parentElement;
  }

  const scrollingElement = document.scrollingElement;
  return scrollingElement instanceof HTMLElement ? scrollingElement : null;
}

export function useOverlayScrollLock(
  locked: boolean,
  anchorRef: RefObject<HTMLElement>,
): void {
  useLayoutEffect(() => {
    if (!locked || typeof document === "undefined") return;

    const anchor = anchorRef.current;
    const scrollOwner = anchor ? findScrollOwner(anchor) : null;

    const body = document.body;
    const previousBodyOverflow = body.style.overflow;
    const previousBodyOverflowX = body.style.overflowX;
    const previousBodyOverflowY = body.style.overflowY;
    const previousBodyOverscrollBehaviorY = body.style.overscrollBehaviorY;
    const bodyScrollTop = body.scrollTop;
    const documentScrollTop = document.documentElement.scrollTop;
    const windowScrollY = globalThis.scrollY;

    body.style.overflow = "hidden";
    body.style.overflowY = "hidden";
    body.style.overscrollBehaviorY = "none";

    if (!scrollOwner) {
      return () => {
        body.style.overflow = previousBodyOverflow;
        body.style.overflowX = previousBodyOverflowX;
        body.style.overflowY = previousBodyOverflowY;
        body.style.overscrollBehaviorY = previousBodyOverscrollBehaviorY;
        body.scrollTop = bodyScrollTop;
        document.documentElement.scrollTop = documentScrollTop;
        globalThis.scrollTo(0, windowScrollY);
      };
    }

    const previousOverflow = scrollOwner.style.overflow;
    const previousOverflowX = scrollOwner.style.overflowX;
    const previousOverflowY = scrollOwner.style.overflowY;
    const previousOverscrollBehaviorY = scrollOwner.style.overscrollBehaviorY;
    const scrollTop = scrollOwner.scrollTop;

    scrollOwner.style.overflowY = "hidden";
    scrollOwner.style.overscrollBehaviorY = "none";

    return () => {
      scrollOwner.style.overflow = previousOverflow;
      scrollOwner.style.overflowX = previousOverflowX;
      scrollOwner.style.overflowY = previousOverflowY;
      scrollOwner.style.overscrollBehaviorY = previousOverscrollBehaviorY;
      scrollOwner.scrollTop = scrollTop;
      body.style.overflow = previousBodyOverflow;
      body.style.overflowX = previousBodyOverflowX;
      body.style.overflowY = previousBodyOverflowY;
      body.style.overscrollBehaviorY = previousBodyOverscrollBehaviorY;
      body.scrollTop = bodyScrollTop;
      document.documentElement.scrollTop = documentScrollTop;
      globalThis.scrollTo(0, windowScrollY);
    };
  }, [anchorRef, locked]);
}

"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export function useFullscreenWorkspace<T extends HTMLElement>(
  scrollRef: RefObject<T | null>,
  options: { disableEscape?: boolean } = {},
) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const disableEscapeRef = useRef(Boolean(options.disableEscape));

  useEffect(() => {
    disableEscapeRef.current = Boolean(options.disableEscape);
  }, [options.disableEscape]);

  const changeFullscreen = useCallback(
    (nextFullscreen: boolean) => {
      const scrollContainer = scrollRef.current;
      const previousScrollTop = scrollContainer?.scrollTop;
      setIsFullscreen(nextFullscreen);

      if (scrollContainer && previousScrollTop !== undefined) {
        window.requestAnimationFrame(() => {
          scrollContainer.scrollTop = previousScrollTop;
        });
      }
    },
    [scrollRef],
  );

  useEffect(() => {
    if (!isFullscreen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !disableEscapeRef.current) {
        changeFullscreen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [changeFullscreen, isFullscreen]);

  return { isFullscreen, changeFullscreen };
}

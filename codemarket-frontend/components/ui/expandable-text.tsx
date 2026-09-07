"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronUp } from "lucide-react";

type ExpandableTextProps = {
  text: string;
  maxLines?: number;
  className?: string;
  buttonPosition?: "left" | "right" | "center";
};

const buttonPositionClasses = {
  left: "justify-start",
  right: "justify-end",
  center: "justify-center",
};

export function ExpandableText({
  text,
  maxLines = 5,
  className,
  buttonPosition = "right",
}: ExpandableTextProps) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [canToggle, setCanToggle] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [text, maxLines]);

  useEffect(() => {
    const element = textRef.current;
    if (!element) return;

    function measure() {
      if (!element || expanded) return;
      setCanToggle(element.scrollHeight > element.clientHeight + 1);
    }

    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [expanded, maxLines, text]);

  if (!text.trim()) return null;

  return (
    <div className="min-w-0">
      <p
        ref={textRef}
        className={cn("whitespace-pre-wrap break-words", className)}
        style={
          expanded
            ? undefined
            : {
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: maxLines,
                overflow: "hidden",
              }
        }
      >
        {text}
      </p>

      {canToggle ? (
        <div className={cn("flex", buttonPositionClasses[buttonPosition])}>
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            className="mt-3 inline-flex border-2 border-black bg-acid px-2 py-1.5 items-center text-xs font-black uppercase text-black shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:text-sm"
          >
            {expanded ? "Thu gọn" : "Xem thêm"}
            {expanded ? (
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
      ) : null}
    </div>
  );
}

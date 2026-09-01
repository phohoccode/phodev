type ClipboardPolicy = {
  allowsFeature?: (feature: string) => boolean;
};

function getClipboardPolicy(): ClipboardPolicy | undefined {
  const documentWithPolicy = document as Document & {
    permissionsPolicy?: ClipboardPolicy;
    featurePolicy?: ClipboardPolicy;
  };
  return documentWithPolicy.permissionsPolicy ?? documentWithPolicy.featurePolicy;
}

function isEmbeddedDocument(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

function canUseClipboardApi(): boolean {
  if (
    typeof navigator === "undefined" ||
    typeof document === "undefined" ||
    typeof window === "undefined" ||
    typeof navigator.clipboard?.writeText !== "function"
  ) {
    return false;
  }

  const policy = getClipboardPolicy();
  if (policy?.allowsFeature) {
    try {
      // Avoid a known Permissions Policy violation in embedded runtimes.
      return policy.allowsFeature("clipboard-write");
    } catch {
      // Fall through to the runtime attempt when policy inspection is unavailable.
    }
  }

  // Avoid a known policy violation in embedded simulators without policy introspection.
  return !isEmbeddedDocument();
}

function restoreFocusAndSelection(
  activeElement: Element | null,
  ranges: Range[],
): void {
  try {
    const selection = document.getSelection();
    if (selection) {
      selection.removeAllRanges();
      ranges.forEach((range) => selection.addRange(range));
    }
  } catch {
    // The original selection can become invalid while the temporary element exists.
  }
  try {
    if (activeElement instanceof HTMLElement) {
      activeElement.focus({ preventScroll: true });
    }
  } catch {
    // Restoring focus is best effort and must not change the copy result.
  }
}

function copyWithDomFallback(value: string): boolean {
  if (
    typeof document === "undefined" ||
    !document.body ||
    typeof document.execCommand !== "function"
  ) {
    return false;
  }

  const activeElement = document.activeElement;
  const selection = document.getSelection();
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) =>
        selection.getRangeAt(index).cloneRange(),
      )
    : [];
  const textarea = document.createElement("textarea");

  textarea.value = value;
  textarea.setAttribute("readonly", "true");
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.width = "1px";
  textarea.style.height = "1px";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";

  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, value.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.parentNode?.removeChild(textarea);
    restoreFocusAndSelection(activeElement, ranges);
  }
}

/** Copy user-visible text without exposing runtime-specific clipboard details to features. */
export async function copyText(value: string): Promise<boolean> {
  if (typeof value !== "string" || value.length === 0) return false;

  try {
    if (canUseClipboardApi()) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch {
        // A denied Clipboard API attempt falls back to the compatibility path.
      }
    }

    return copyWithDomFallback(value);
  } catch {
    return false;
  }
}

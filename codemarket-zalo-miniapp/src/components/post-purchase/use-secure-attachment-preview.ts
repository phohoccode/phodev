import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/services/api/errors";
import { disputesApi, type DisputeAttachment } from "@/services/post-purchase";
import {
  type AttachmentPreviewStatus,
  isPreviewableImage,
  normalizedMimeType,
  type ViewerImage,
} from "./attachment-preview";

type ImageDimensions = {
  naturalWidth: number;
  naturalHeight: number;
};

function debugAttachmentImage(
  stage: string,
  details: Record<string, unknown>,
  error = false,
): void {
  if (
    !import.meta.env.DEV ||
    import.meta.env.VITE_DEBUG_ATTACHMENT_IMAGE !== "true"
  ) {
    return;
  }
  const payload = { stage, ...details };
  if (error) console.error("[attachment-image]", payload);
  else console.debug("[attachment-image]", payload);
}

function objectUrlOrigin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "invalid-url";
  }
}

function normalizeImageBlob(
  blob: unknown,
  attachment: DisputeAttachment,
): Blob {
  const expectedMimeType = normalizedMimeType(attachment.mimeType);
  const isBlob = blob instanceof Blob;
  const responseMimeType = isBlob ? normalizedMimeType(blob.type) : "";
  debugAttachmentImage("blob-validation", {
    attachmentId: attachment.id,
    attachmentMimeType: expectedMimeType,
    responseConstructor: blob?.constructor?.name,
    isBlob,
    blobSize: isBlob ? blob.size : undefined,
    blobType: responseMimeType,
  });

  if (!isBlob || blob.size <= 0) {
    throw new Error("The attachment response is not a non-empty Blob.");
  }
  if (!isPreviewableImage(attachment)) {
    throw new Error("The attachment metadata is not a supported image.");
  }

  // Some WebView Blob implementations omit or generalize the response MIME;
  // native image decoding remains the final byte-level validation.
  if (
    responseMimeType &&
    responseMimeType !== "application/octet-stream" &&
    responseMimeType !== expectedMimeType
  ) {
    throw new Error("The attachment response MIME does not match its metadata.");
  }
  if (responseMimeType === expectedMimeType) return blob;
  return new Blob([blob], { type: expectedMimeType });
}

function preloadImage(
  url: string,
  signal: AbortSignal,
): Promise<ImageDimensions> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const abortError = () =>
      new DOMException("The image request was aborted.", "AbortError");
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      image.src = "";
      cleanup();
      reject(abortError());
    };

    image.onload = () => {
      cleanup();
      if (signal.aborted) {
        reject(abortError());
      } else if (image.naturalWidth > 0 && image.naturalHeight > 0) {
        resolve({
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
        });
      } else {
        reject(new Error("The image resource has no decodable dimensions."));
      }
    };
    image.onerror = () => {
      cleanup();
      reject(
        signal.aborted
          ? abortError()
          : new Error("The image resource could not be decoded."),
      );
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
    image.src = url;
  });
}

function previewErrorMessage(error: unknown): string {
  if (error instanceof ApiError && [403, 404].includes(error.status ?? 0)) {
    return "Bạn không có quyền truy cập tệp này hoặc tệp không còn tồn tại.";
  }
  if (error instanceof ApiError && error.status === 401) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  }
  return "Không thể hiển thị ảnh. Vui lòng thử lại.";
}

export function useSecureAttachmentPreview(
  disputeId: string | undefined,
  attachments: DisputeAttachment[],
) {
  const [attachmentStates, setAttachmentStates] = useState<
    Record<string, AttachmentPreviewStatus>
  >({});
  const [attachmentErrors, setAttachmentErrors] = useState<
    Record<string, string>
  >({});
  const [viewerImages, setViewerImages] = useState<ViewerImage[]>([]);
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string>();
  const [viewerOpen, setViewerOpen] = useState(false);
  const objectUrlsRef = useRef(new Map<string, string>());
  const imageRequestsRef = useRef(new Map<string, Promise<string>>());
  const imageControllersRef = useRef(new Map<string, AbortController>());
  const openRequestRef = useRef(0);

  const imageAttachments = useMemo(
    () => attachments.filter(isPreviewableImage),
    [attachments],
  );

  useEffect(() => {
    openRequestRef.current += 1;
    setViewerOpen(false);
    setSelectedAttachmentId(undefined);
    setViewerImages([]);
    setAttachmentStates({});
    setAttachmentErrors({});

    return () => {
      openRequestRef.current += 1;
      imageControllersRef.current.forEach((controller) => controller.abort());
      imageControllersRef.current.clear();
      imageRequestsRef.current.clear();
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current.clear();
    };
  }, [disputeId]);

  const loadImage = useCallback(
    (attachment: DisputeAttachment): Promise<string> => {
      const cachedUrl = objectUrlsRef.current.get(attachment.id);
      if (cachedUrl) return Promise.resolve(cachedUrl);

      const pendingRequest = imageRequestsRef.current.get(attachment.id);
      if (pendingRequest) return pendingRequest;
      if (!disputeId) return Promise.reject(new Error("Missing dispute id."));

      const controller = new AbortController();
      imageControllersRef.current.set(attachment.id, controller);
      const cleanupRequest = () => {
        if (imageControllersRef.current.get(attachment.id) === controller) {
          imageRequestsRef.current.delete(attachment.id);
          imageControllersRef.current.delete(attachment.id);
        }
      };
      const request = disputesApi
        .attachment(disputeId, attachment.id, { signal: controller.signal })
        .then(
          (blob) => {
            if (controller.signal.aborted) {
              throw new DOMException(
                "The image request was aborted.",
                "AbortError",
              );
            }
            const imageBlob = normalizeImageBlob(blob, attachment);
            const objectUrl = URL.createObjectURL(imageBlob);
            debugAttachmentImage("object-url", {
              attachmentId: attachment.id,
              documentOrigin: window.location.origin,
              objectUrlOrigin: objectUrlOrigin(objectUrl),
              sameOrigin: objectUrlOrigin(objectUrl) === window.location.origin,
            });
            return preloadImage(objectUrl, controller.signal).then(
              (dimensions) => {
                if (controller.signal.aborted) {
                  URL.revokeObjectURL(objectUrl);
                  throw new DOMException(
                    "The image request was aborted.",
                    "AbortError",
                  );
                }
                debugAttachmentImage("preload", {
                  attachmentId: attachment.id,
                  load: "success",
                  ...dimensions,
                });
                objectUrlsRef.current.set(attachment.id, objectUrl);
                return objectUrl;
              },
              (error: unknown) => {
                URL.revokeObjectURL(objectUrl);
                debugAttachmentImage(
                  "preload",
                  {
                    attachmentId: attachment.id,
                    load: "error",
                    error: error instanceof Error ? error.message : String(error),
                  },
                  true,
                );
                throw error;
              },
            );
          },
          (requestError: unknown) => {
            debugAttachmentImage(
              "request",
              {
                attachmentId: attachment.id,
                error:
                  requestError instanceof Error
                    ? requestError.message
                    : String(requestError),
                status:
                  requestError instanceof ApiError
                    ? requestError.status
                    : undefined,
              },
              true,
            );
            throw requestError;
          },
        )
        .then(
          (objectUrl) => {
            cleanupRequest();
            return objectUrl;
          },
          (error: unknown) => {
            cleanupRequest();
            throw error;
          },
        );
      imageRequestsRef.current.set(attachment.id, request);
      return request;
    },
    [disputeId],
  );

  const openImage = useCallback(
    async (selectedAttachment: DisputeAttachment) => {
      if (!isPreviewableImage(selectedAttachment)) return;
      const requestId = openRequestRef.current + 1;
      openRequestRef.current = requestId;
      setAttachmentStates((current) => {
        const next = { ...current };
        Object.keys(next).forEach((attachmentId) => {
          if (next[attachmentId] === "loading") next[attachmentId] = "idle";
        });
        next[selectedAttachment.id] = "loading";
        return next;
      });
      setAttachmentErrors((current) => {
        const next = { ...current };
        delete next[selectedAttachment.id];
        return next;
      });

      try {
        const results = await Promise.all(
          imageAttachments.map(async (attachment) => {
            try {
              return { attachment, url: await loadImage(attachment) };
            } catch (error: unknown) {
              return { attachment, error };
            }
          }),
        );
        if (requestId !== openRequestRef.current) return;

        const selectedResult = results.find(
          (result) => result.attachment.id === selectedAttachment.id,
        );
        setAttachmentStates((current) => {
          const next = { ...current };
          results.forEach((result) => {
            if (result.url) next[result.attachment.id] = "ready";
            else if (
              result.error &&
              result.attachment.id === selectedAttachment.id
            ) {
              next[result.attachment.id] = "error";
            }
          });
          if (selectedResult?.error) {
            debugAttachmentImage(
              "image-load",
              {
                attachmentId: selectedAttachment.id,
                error:
                  selectedResult.error instanceof Error
                    ? selectedResult.error.message
                    : String(selectedResult.error),
              },
              true,
            );
          }
          return next;
        });
        if (selectedResult?.error) {
          setAttachmentErrors((current) => ({
            ...current,
            [selectedAttachment.id]: previewErrorMessage(selectedResult.error),
          }));
        }
        if (!selectedResult?.url) return;

        const loadedImages = results.reduce<ViewerImage[]>(
          (images, { attachment, url }) => {
            if (url) {
              images.push({
                id: attachment.id,
                src: url,
                alt: attachment.originalName,
              });
            }
            return images;
          },
          [],
        );
        debugAttachmentImage("viewer-open", {
          clickedAttachmentId: selectedAttachment.id,
          viewerImageCount: loadedImages.length,
          viewerIndex: loadedImages.findIndex(
            (image) => image.id === selectedAttachment.id,
          ),
          sourceExists: loadedImages.some(
            (image) => image.id === selectedAttachment.id && image.src.length > 0,
          ),
        });
        setViewerImages(loadedImages);
        setSelectedAttachmentId(selectedAttachment.id);
        setViewerOpen(true);
      } finally {
        if (requestId === openRequestRef.current) {
          setAttachmentStates((current) =>
            current[selectedAttachment.id] === "loading"
              ? { ...current, [selectedAttachment.id]: "idle" }
              : current,
          );
        }
      }
    },
    [imageAttachments, loadImage],
  );

  const closeViewer = useCallback(() => {
    openRequestRef.current += 1;
    setViewerOpen(false);
    setSelectedAttachmentId(undefined);
    setAttachmentStates((current) => {
      const next = { ...current };
      Object.keys(next).forEach((attachmentId) => {
        if (next[attachmentId] === "loading") next[attachmentId] = "idle";
      });
      return next;
    });
  }, []);

  const selectedIndex = Math.max(
    0,
    viewerImages.findIndex((image) => image.id === selectedAttachmentId),
  );

  return {
    attachmentStates,
    attachmentErrors,
    closeViewer,
    openImage,
    selectedIndex,
    viewerImages,
    viewerOpen,
  };
}

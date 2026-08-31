import { createPortal } from "react-dom";
import { ImageViewer } from "zmp-ui";
import type { ViewerImage } from "./attachment-preview";

interface SecureImageViewerProps {
  images: ViewerImage[];
  activeIndex: number;
  visible: boolean;
  onClose: () => void;
}

export function SecureImageViewer({
  images,
  activeIndex,
  visible,
  onClose,
}: SecureImageViewerProps) {
  if (!images.length || typeof document === "undefined") return null;

  // ZaUI keeps its image container absolute and does not portal it; mounting at
  // body level avoids route-grid and scroll-container containing blocks.
  return createPortal(
    <ImageViewer
      images={images}
      activeIndex={activeIndex}
      visible={visible}
      onClose={onClose}
    />,
    document.body,
  );
}

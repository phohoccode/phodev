import { Modal, Text } from "zmp-ui";
import type { ModalProps } from "zmp-ui/modal";

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  description: string;
  confirmText: string;
  cancelText: string;
  tone?: "danger" | "primary";
  loading?: boolean;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  visible,
  title,
  description,
  confirmText,
  cancelText,
  tone = "primary",
  loading = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const handleClose = () => {
    if (!loading) onCancel();
  };
  // zmp-ui runtime forwards loading to Button, but 1.11.14 typings omit it.
  const actions = [
    {
      text: cancelText,
      close: true,
      disabled: loading,
      key: "cancel",
    },
    {
      text: confirmText,
      highLight: tone === "primary",
      danger: tone === "danger",
      loading,
      disabled: loading,
      onClick: onConfirm,
      key: "confirm",
    },
  ] as Array<NonNullable<ModalProps["actions"]>[number] & { loading?: boolean }>;

  return (
    <Modal
      visible={visible}
      title={title}
      description={description}
      maskClosable={!loading}
      verticalActions
      unmountOnClose
      onClose={handleClose}
      actions={actions}
    >
      {error ? (
        <Text className="mt-3 block break-words text-sm leading-normal text-danger">
          {error}
        </Text>
      ) : null}
    </Modal>
  );
}

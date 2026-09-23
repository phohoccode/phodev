"use client";

import { useEffect, useRef, useState } from "react";
import { Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Toast } from "@/components/ui/toast";
import { getUserFacingErrorMessage } from "@/lib/api";
import {
  listMessengerConnections,
  type MessengerConnection,
  unlinkMessengerConnection,
} from "@/lib/messenger-account-link";

export function MessengerConnections() {
  const [items, setItems] = useState<MessengerConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingUnlink, setPendingUnlink] =
    useState<MessengerConnection | null>(null);
  const [unlinking, setUnlinking] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const unlinkInFlightRef = useRef(false);

  useEffect(() => {
    void listMessengerConnections()
      .then(setItems)
      .catch((reason) =>
        setError(getUserFacingErrorMessage(reason, "Không thể tải liên kết.")),
      )
      .finally(() => setLoading(false));
  }, []);

  function requestUnlink(connection: MessengerConnection) {
    setMessage("");
    setPendingUnlink(connection);
  }

  function closeUnlinkDialog() {
    if (unlinkInFlightRef.current) return;
    setPendingUnlink(null);
    setMessage("");
  }

  function showToast(text: string, type: "success" | "error") {
    setToastType(type);
    setMessage(text);
    window.setTimeout(() => setMessage(""), 2600);
  }

  async function confirmUnlink() {
    const connection = pendingUnlink;
    if (!connection || unlinkInFlightRef.current) return;

    unlinkInFlightRef.current = true;
    setUnlinking(true);
    setMessage("");
    try {
      await unlinkMessengerConnection(connection.id);
      setItems((current) =>
        current.filter((item) => item.id !== connection.id),
      );
      setPendingUnlink(null);
      showToast("Đã ngắt liên kết Messenger.", "success");
    } catch (reason) {
      showToast(
        getUserFacingErrorMessage(reason, "Không thể ngắt liên kết."),
        "error",
      );
    } finally {
      unlinkInFlightRef.current = false;
      setUnlinking(false);
    }
  }

  if (loading) return <p className="mt-5 font-bold">Đang tải…</p>;
  return (
    <section className="neo-card mt-6 bg-white p-5 sm:p-6">
      <h2 className="text-xl font-black uppercase">Kết nối hiện tại</h2>
      {error ? (
        <p className="mt-4 border-2 border-black bg-punch p-3 font-bold">
          {error}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="mt-4 font-semibold text-muted">
          Chưa có tài khoản Messenger nào được liên kết.
        </p>
      ) : (
        <div className="mt-4 grid gap-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 border-2 border-black p-4"
            >
              <div>
                <p className="font-black">{item.label}</p>
                <p className="text-sm font-semibold text-muted">
                  Liên kết:{" "}
                  {item.linkedAt
                    ? new Date(item.linkedAt).toLocaleString("vi-VN")
                    : "Không rõ"}
                </p>
              </div>
              <Button variant="pink" onClick={() => requestUnlink(item)}>
                <Unlink aria-hidden="true" className="h-4 w-4" />
                Ngắt liên kết
              </Button>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingUnlink !== null}
        title="Ngắt liên kết Messenger?"
        description="Trợ lý Messenger sẽ không còn quyền truy cập dữ liệu từ tài khoản CodeMarket đã liên kết. Bạn có thể liên kết lại sau nếu cần."
        cancelText="Giữ liên kết"
        confirmText="Ngắt liên kết"
        loadingText="Đang ngắt liên kết..."
        variant="danger"
        loading={unlinking}
        onClose={closeUnlinkDialog}
        onConfirm={confirmUnlink}
      />
      <Toast message={message} type={toastType} />
    </section>
  );
}

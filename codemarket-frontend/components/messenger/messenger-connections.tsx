"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  listMessengerConnections,
  type MessengerConnection,
  unlinkMessengerConnection,
} from "@/lib/messenger-account-link";

export function MessengerConnections() {
  const [items, setItems] = useState<MessengerConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void listMessengerConnections()
      .then(setItems)
      .catch((reason) =>
        setError(
          reason instanceof Error ? reason.message : "Không thể tải liên kết.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  async function unlink(id: string) {
    if (
      !window.confirm(
        "Ngắt liên kết Messenger này? Bot sẽ mất quyền đọc dữ liệu riêng tư ngay lập tức.",
      )
    )
      return;
    setError("");
    try {
      await unlinkMessengerConnection(id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không thể ngắt liên kết.",
      );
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
              <Button variant="pink" onClick={() => void unlink(item.id)}>
                Ngắt liên kết
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

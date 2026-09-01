import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { purchasesApi, type OrderSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";

export function useOrderDetail(id: string | undefined) {
  const requestVersionRef = useRef(0);
  const [order, setOrder] = useState<OrderSummary>();
  const [loading, setLoading] = useState(true);
  const [resumingPayment, setResumingPayment] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    if (!id) {
      setOrder(undefined);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(undefined);
    purchasesApi.get(id).then(
      (value) => {
        if (requestVersion !== requestVersionRef.current) return;
        setOrder(value);
        setLoading(false);
      },
      (reason: unknown) => {
        if (requestVersion !== requestVersionRef.current) return;
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải đơn hàng. Vui lòng thử lại.",
          ),
        );
        setLoading(false);
      },
    );
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const payment = useMemo(() => {
    if (!order) return undefined;
    const activePayosPayment = order.payments.find(
      (item) =>
        item.method === "payos" &&
        item.status === "pending" &&
        item.checkoutUrl &&
        !item.isExpired &&
        !["CANCELLED", "EXPIRED", "FAILED"].includes(
          item.providerStatus?.toUpperCase() ?? "",
        ),
    );
    const latestPayosPayment =
      activePayosPayment ??
      order.payments.find((item) => item.method === "payos");
    const expired = Boolean(
      latestPayosPayment?.isExpired ||
        latestPayosPayment?.providerStatus === "EXPIRED",
    );
    return {
      expired,
      expiry:
        order.paymentAction === "RESUME"
          ? order.paymentExpiresAt
          : expired
            ? latestPayosPayment?.expiredAt
            : undefined,
      latest: latestPayosPayment,
      resumable: order.status === "pending" && order.paymentAction !== "NONE",
    };
  }, [order]);

  const beginResumePayment = useCallback(() => {
    setResumingPayment(true);
  }, []);

  return {
    beginResumePayment,
    error,
    load,
    loading,
    order,
    payment,
    resumingPayment,
  };
}

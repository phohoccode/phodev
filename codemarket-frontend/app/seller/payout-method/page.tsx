"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { BANKS } from "@/lib/banks";
import { sellerApi } from "@/lib/seller";

export default function SellerPayoutMethodPage() {
  const [form, setForm] = useState({
    bankName: "",
    bankAccountNumber: "",
    bankAccountName: "",
  });
  const [bankSearch, setBankSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const filteredBanks = useMemo(() => {
    const keyword = bankSearch.trim().toLowerCase();
    const banks = keyword
      ? BANKS.filter((bank) => bank.name.toLowerCase().includes(keyword))
      : BANKS;
    if (!form.bankName || banks.some((bank) => bank.name === form.bankName))
      return banks;
    const selectedBank = BANKS.find((bank) => bank.name === form.bankName);
    return selectedBank ? [selectedBank, ...banks] : banks;
  }, [bankSearch, form.bankName]);

  useEffect(() => {
    async function load() {
      try {
        const data = await sellerApi.getPayoutMethod();
        const method = data.payoutMethod;
        if (method) {
          const bank =
            BANKS.find((item) => item.bin === method.bankBin) ??
            BANKS.find((item) => item.name === method.bankName);
          setForm({
            bankName: bank?.name ?? method.bankName,
            bankAccountNumber: method.bankAccountNumber,
            bankAccountName: method.bankAccountName,
          });
        }
      } catch (error) {
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải thông tin ngân hàng.",
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setSaving(true);
      await sellerApi.updatePayoutMethod(form);
      setToastType("success");
      setMessage("Đã lưu thông tin ngân hàng.");
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể lưu thông tin ngân hàng.",
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Rút tiền</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          Thông tin ngân hàng
        </h1>
      </div>

      {loading ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải...
        </div>
      ) : null}

      <form onSubmit={submit} className="neo-card grid gap-4 bg-white p-5">
        <div className="grid gap-2">
          <label
            className="text-sm font-black uppercase text-black"
            htmlFor="bank-search"
          >
            Ngân hàng
          </label>
          <select
            value={form.bankName}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                bankName: event.target.value,
              }))
            }
            required
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            aria-label="Chọn ngân hàng"
          >
            <option value="">Chọn ngân hàng</option>
            {filteredBanks.map((bank) => (
              <option key={bank.bin} value={bank.name}>
                {bank.name}
              </option>
            ))}
          </select>
        </div>

        <Input
          value={form.bankAccountNumber}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              bankAccountNumber: event.target.value,
            }))
          }
          placeholder="Số tài khoản"
          required
        />
        <Input
          value={form.bankAccountName}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              bankAccountName: event.target.value,
            }))
          }
          placeholder="Tên chủ tài khoản"
          required
        />
        <Button type="submit" disabled={saving || !form.bankName}>
          {saving ? "Đang lưu..." : "Lưu thông tin"}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </div>
  );
}

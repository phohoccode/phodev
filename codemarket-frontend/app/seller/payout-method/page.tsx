"use client";

import { AlertTriangle } from "lucide-react";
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
    if (!form.bankName || banks.some((bank) => bank.name === form.bankName)) {
      return banks;
    }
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

  function validate() {
    if (!form.bankName) return "Vui lòng chọn ngân hàng.";
    if (!form.bankAccountNumber.trim()) return "Vui lòng nhập số tài khoản.";
    if (!/^\d+$/.test(form.bankAccountNumber.trim())) {
      return "Số tài khoản chỉ được chứa chữ số.";
    }
    if (!form.bankAccountName.trim()) return "Vui lòng nhập tên chủ tài khoản.";
    return "";
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setToastType("error");
      setMessage(validationError);
      return;
    }

    try {
      setSaving(true);
      await sellerApi.updatePayoutMethod({
        bankName: form.bankName,
        bankAccountNumber: form.bankAccountNumber.trim(),
        bankAccountName: form.bankAccountName.trim().toUpperCase(),
      });
      setForm((current) => ({
        ...current,
        bankAccountNumber: current.bankAccountNumber.trim(),
        bankAccountName: current.bankAccountName.trim().toUpperCase(),
      }));
      setToastType("success");
      setMessage("Lưu thông tin ngân hàng thành công.");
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

  const validationError = validate();

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Rút tiền</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          Thông tin ngân hàng
        </h1>
      </div>

      <section className="neo-card mb-6 bg-acid p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-white shadow-brutal-sm">
            <AlertTriangle className="h-5 w-5 text-black" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-black uppercase text-black">
              Lưu ý quan trọng
            </h2>
            <p className="mt-2 font-semibold leading-6 text-black">
              Vui lòng nhập chính xác thông tin ngân hàng của bạn. Thông tin này
              sẽ được dùng để xử lý yêu cầu rút tiền.
            </p>
            <p className="mt-2 font-semibold leading-6 text-black">
              Nếu số tài khoản hoặc tên chủ tài khoản không chính xác, yêu cầu
              rút tiền có thể bị từ chối hoặc chậm xử lý.
            </p>
            <div className="mt-4 border-2 border-black bg-white p-3 shadow-brutal-sm">
              <p className="font-black uppercase text-black">
                Trước khi lưu, hãy kiểm tra:
              </p>
              <ul className="mt-2 grid gap-1 text-sm font-bold text-black">
                <li>- Đúng ngân hàng.</li>
                <li>- Đúng số tài khoản.</li>
                <li>- Tên chủ tài khoản trùng với thông tin ngân hàng.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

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
          <Input
            id="bank-search"
            value={bankSearch}
            onChange={(event) => setBankSearch(event.target.value)}
            placeholder="Tìm ngân hàng"
          />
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
              bankAccountNumber: event.target.value.replace(/\D/g, ""),
            }))
          }
          inputMode="numeric"
          pattern="[0-9]*"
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
          onBlur={() =>
            setForm((current) => ({
              ...current,
              bankAccountName: current.bankAccountName.trim().toUpperCase(),
            }))
          }
          placeholder="Tên chủ tài khoản"
          required
        />
        {validationError ? (
          <p className="text-sm font-black text-punch">{validationError}</p>
        ) : null}
        <Button type="submit" disabled={saving || Boolean(validationError)}>
          {saving ? "Đang lưu..." : "Lưu thông tin"}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
    </div>
  );
}

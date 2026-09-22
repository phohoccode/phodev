"use client";

import { AlertTriangle, Building2, Check, Loader2, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import {
  type BankOption,
  fallbackBanks,
  fetchVietQrBanks,
  findBankBySavedValue,
} from "@/lib/banks";
import { sellerApi } from "@/lib/seller";

type PayoutMethodForm = {
  bankName: string;
  bankBin: string;
  bankAccountNumber: string;
  bankAccountName: string;
};

function bankLabel(bank: BankOption) {
  return `${bank.shortName || bank.name} - ${bank.name} - ${bank.bin}`;
}

function legacyBankOption(
  bankName: string,
  bankBin?: string | null,
): BankOption | null {
  if (!bankName.trim()) return null;
  return {
    id: -1,
    name: bankName.trim(),
    code: "",
    bin: bankBin?.trim() || "N/A",
    shortName: bankName.trim(),
  };
}

export default function SellerPayoutMethodPage() {
  const [form, setForm] = useState<PayoutMethodForm>({
    bankName: "",
    bankBin: "",
    bankAccountNumber: "",
    bankAccountName: "",
  });
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankSearch, setBankSearch] = useState("");
  const [bankListOpen, setBankListOpen] = useState(false);
  const [bankLoading, setBankLoading] = useState(true);
  const [bankLoadError, setBankLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasExistingMethod, setHasExistingMethod] = useState(false);
  const [confirmChange, setConfirmChange] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const selectedBank = useMemo(
    () =>
      findBankBySavedValue(banks, {
        bankName: form.bankName,
        bankBin: form.bankBin,
      }),
    [banks, form.bankBin, form.bankName],
  );

  const filteredBanks = useMemo(() => {
    const keyword = bankSearch.trim().toLowerCase();
    const source = keyword
      ? banks.filter((bank) =>
          [bank.shortName, bank.name, bank.code, bank.bin].some((value) =>
            value.toLowerCase().includes(keyword),
          ),
        )
      : banks;

    if (!selectedBank || source.some((bank) => bank.bin === selectedBank.bin)) {
      return source;
    }

    return [selectedBank, ...source];
  }, [bankSearch, banks, selectedBank]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [banksResult, methodResult] = await Promise.allSettled([
          fetchVietQrBanks(),
          sellerApi.getPayoutMethod(),
        ]);

        if (!active) return;

        let bankOptions = fallbackBanks;
        if (
          banksResult.status === "fulfilled" &&
          banksResult.value.length > 0
        ) {
          bankOptions = banksResult.value;
          setBankLoadError("");
        } else {
          setBankLoadError(
            "Không thể tải danh sách ngân hàng. Đang dùng danh sách dự phòng.",
          );
        }

        if (
          methodResult.status === "fulfilled" &&
          methodResult.value.payoutMethod
        ) {
          setHasExistingMethod(true);
          const method = methodResult.value.payoutMethod;
          const matchedBank = findBankBySavedValue(bankOptions, {
            bankName: method.bankName,
            bankBin: method.bankBin,
          });
          const legacyBank = matchedBank
            ? null
            : legacyBankOption(method.bankName, method.bankBin);

          if (legacyBank) {
            bankOptions = [legacyBank, ...bankOptions];
          }

          setForm({
            bankName: (matchedBank ?? legacyBank)?.shortName ?? method.bankName,
            bankBin: (matchedBank ?? legacyBank)?.bin ?? method.bankBin ?? "",
            bankAccountNumber: method.bankAccountNumber,
            bankAccountName: method.bankAccountName,
          });
        } else if (methodResult.status === "rejected") {
          setToastType("error");
          setMessage(
            methodResult.reason instanceof Error
              ? methodResult.reason.message
              : "Không thể tải thông tin ngân hàng.",
          );
        }

        setBanks(bankOptions);
      } catch (error) {
        if (!active) return;
        setBanks(fallbackBanks);
        setBankLoadError(
          "Không thể tải danh sách ngân hàng. Đang dùng danh sách dự phòng.",
        );
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải thông tin ngân hàng.",
        );
      } finally {
        if (active) {
          setBankLoading(false);
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  function selectBank(bank: BankOption) {
    setForm((current) => ({
      ...current,
      bankName: bank.shortName || bank.name,
      bankBin: bank.bin,
    }));
    setBankSearch("");
    setBankListOpen(false);
  }

  function validate() {
    if (!form.bankName || !form.bankBin) return "Vui lòng chọn ngân hàng.";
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

    if (hasExistingMethod) {
      setConfirmChange(true);
      return;
    }
    await savePayoutMethod();
  }

  async function savePayoutMethod() {
    try {
      setSaving(true);
      await sellerApi.updatePayoutMethod({
        bankName:
          selectedBank?.shortName || selectedBank?.name || form.bankName,
        bankBin: selectedBank?.bin || form.bankBin,
        bankAccountNumber: form.bankAccountNumber.trim(),
        bankAccountName: form.bankAccountName.trim().toUpperCase(),
      });
      setForm((current) => ({
        ...current,
        bankName:
          selectedBank?.shortName || selectedBank?.name || current.bankName,
        bankBin: selectedBank?.bin || current.bankBin,
        bankAccountNumber: current.bankAccountNumber.trim(),
        bankAccountName: current.bankAccountName.trim().toUpperCase(),
      }));
      setToastType("success");
      setMessage("Lưu thông tin ngân hàng thành công.");
      setConfirmChange(false);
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
        <h1 className="mt-2 neo-page-title">Thông tin ngân hàng</h1>
      </div>

      <section className="neo-card mb-6 bg-acid p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-white shadow-brutal-sm">
            <AlertTriangle aria-hidden="true" className="h-5 w-5 text-black" />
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
          Đang tải thông tin ngân hàng...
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

          <button
            type="button"
            onClick={() => setBankListOpen((open) => !open)}
            className="flex min-h-14 w-full items-center justify-between gap-3 border-2 border-black bg-white px-3 py-3 text-left font-bold shadow-brutal-sm outline-none transition hover:bg-paper focus:ring-4 focus:ring-acid"
            aria-expanded={bankListOpen}
          >
            <span className="flex min-w-0 items-center gap-3">
              {selectedBank?.logo ? (
                <ImageWithLoading
                  src={selectedBank.logo}
                  alt={selectedBank.shortName || selectedBank.name}
                  wrapperClassName="h-8 w-8 shrink-0 bg-white"
                  className="h-8 w-8 shrink-0 object-contain"
                />
              ) : (
                <span className="grid h-8 w-8 shrink-0 place-items-center border-2 border-black bg-acid">
                  <Building2 aria-hidden="true" className="h-4 w-4" />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-black uppercase">
                  {selectedBank
                    ? selectedBank.shortName || selectedBank.name
                    : "Chọn ngân hàng"}
                </span>
                <span className="block break-words text-xs text-muted">
                  {selectedBank
                    ? `${selectedBank.name} - ${selectedBank.bin}`
                    : "Tìm theo tên, mã ngân hàng hoặc BIN"}
                </span>
              </span>
            </span>
            {bankLoading ? (
              <Loader2 aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin" />
            ) : (
              <span className="shrink-0 text-lg font-black">▾</span>
            )}
          </button>

          {bankListOpen ? (
            <div className="border-2 border-black bg-white p-3 shadow-brutal">
              <Input
                id="bank-search"
                value={bankSearch}
                onChange={(event) => setBankSearch(event.target.value)}
                placeholder="Tìm ngân hàng, ví dụ Vietcom hoặc 970436"
                autoComplete="off"
              />

              {bankLoadError ? (
                <p className="mt-2 text-sm font-bold text-punch">
                  {bankLoadError}
                </p>
              ) : null}

              <div className="mt-3 max-h-72 overflow-y-auto pr-1">
                {filteredBanks.length > 0 ? (
                  <div className="grid gap-2">
                    {filteredBanks.map((bank) => {
                      const isSelected = selectedBank?.bin === bank.bin;

                      return (
                        <button
                          key={`${bank.bin}-${bank.id}`}
                          type="button"
                          onClick={() => selectBank(bank)}
                          className="flex w-full items-center gap-3 border-2 border-black bg-paper p-3 text-left shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid focus:ring-4 focus:ring-acid"
                        >
                          {bank.logo ? (
                            <ImageWithLoading
                              src={bank.logo}
                              alt={bank.shortName || bank.name}
                              wrapperClassName="h-10 w-10 shrink-0 bg-white"
                              className="h-10 w-10 shrink-0 object-contain"
                            />
                          ) : (
                            <span className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-white">
                              <Building2 className="h-5 w-5" />
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-sm font-black uppercase">
                              {bank.shortName || bank.name}
                            </span>
                            <span className="block break-words text-xs font-semibold text-muted">
                              {bankLabel(bank)}
                            </span>
                          </span>
                          {isSelected ? (
                            <Check className="h-5 w-5 shrink-0" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="border-2 border-black bg-paper p-3 text-sm font-bold">
                    Không tìm thấy ngân hàng phù hợp.
                  </p>
                )}
              </div>
            </div>
          ) : null}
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
          placeholder="Tên chủ tài khoản (viết hoa, không dấu)"
          required
        />
        {validationError ? (
          <p className="text-sm font-black text-punch">{validationError}</p>
        ) : null}
        <Button type="submit" disabled={saving || Boolean(validationError)}>
          {saving ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Save aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {saving ? "Đang lưu..." : "Lưu thông tin"}
        </Button>
      </form>
      <Toast message={message} type={toastType} />
      <ConfirmDialog
        open={confirmChange}
        title="Xác nhận thay đổi tài khoản nhận tiền"
        description="Các yêu cầu rút tiền tiếp theo sẽ sử dụng thông tin nhận tiền mới."
        confirmText="Lưu thay đổi"
        loading={saving}
        onConfirm={savePayoutMethod}
        onClose={() => {
          if (!saving) setConfirmChange(false);
        }}
      >
        <ConfirmationSummary
          items={[
            { label: "Ngân hàng mới", value: form.bankName },
            {
              label: "Tài khoản mới",
              value: `******${form.bankAccountNumber.slice(-4)}`,
            },
            {
              label: "Chủ tài khoản",
              value: form.bankAccountName.trim().toUpperCase(),
            },
          ]}
        />
      </ConfirmDialog>
    </div>
  );
}

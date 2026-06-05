export type BankOption = {
  id: number;
  name: string;
  code: string;
  bin: string;
  shortName: string;
  logo?: string;
};

type VietQrBank = {
  id?: number;
  name?: string;
  code?: string;
  bin?: string;
  shortName?: string;
  short_name?: string;
  logo?: string;
};

type VietQrBanksResponse = {
  data?: VietQrBank[];
};

export const fallbackBanks: BankOption[] = [
  { id: 1, name: "Vietcombank", code: "VCB", bin: "970436", shortName: "Vietcombank" },
  { id: 2, name: "Techcombank", code: "TCB", bin: "970407", shortName: "Techcombank" },
  { id: 3, name: "MB Bank", code: "MBB", bin: "970422", shortName: "MB Bank" },
  { id: 4, name: "BIDV", code: "BIDV", bin: "970418", shortName: "BIDV" },
  { id: 5, name: "VietinBank", code: "ICB", bin: "970415", shortName: "VietinBank" },
  { id: 6, name: "ACB", code: "ACB", bin: "970416", shortName: "ACB" },
  { id: 7, name: "TPBank", code: "TPB", bin: "970423", shortName: "TPBank" },
  { id: 8, name: "VPBank", code: "VPB", bin: "970432", shortName: "VPBank" },
  { id: 9, name: "Sacombank", code: "STB", bin: "970403", shortName: "Sacombank" },
  { id: 10, name: "HDBank", code: "HDB", bin: "970437", shortName: "HDBank" },
];

export async function fetchVietQrBanks(): Promise<BankOption[]> {
  const response = await fetch("https://api.vietqr.io/v2/banks");

  if (!response.ok) {
    throw new Error("Không thể tải danh sách ngân hàng");
  }

  const json = (await response.json()) as VietQrBanksResponse;

  if (!Array.isArray(json.data)) {
    throw new Error("Không thể tải danh sách ngân hàng");
  }

  return json.data
    .map((bank, index) => ({
      id: bank.id ?? index,
      name: bank.name?.trim() ?? "",
      code: bank.code?.trim() ?? "",
      bin: bank.bin?.trim() ?? "",
      shortName: (bank.shortName ?? bank.short_name ?? bank.name ?? "").trim(),
      logo: bank.logo,
    }))
    .filter((bank) => bank.name && bank.bin);
}

export function findBankBySavedValue(
  banks: BankOption[],
  saved: { bankName?: string | null; bankBin?: string | null },
) {
  const savedName = saved.bankName?.trim().toLowerCase();
  const savedBin = saved.bankBin?.trim();

  return (
    banks.find((bank) => savedBin && bank.bin === savedBin) ??
    banks.find(
      (bank) =>
        savedName &&
        [bank.name, bank.shortName, bank.code].some(
          (value) => value.trim().toLowerCase() === savedName,
        ),
    ) ??
    null
  );
}

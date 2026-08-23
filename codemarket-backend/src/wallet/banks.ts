export const BANKS = [
  { name: "Vietcombank", code: "VCB", bin: "970436" },
  { name: "Techcombank", code: "TCB", bin: "970407" },
  { name: "MB Bank", code: "MBB", bin: "970422" },
  { name: "BIDV", code: "BIDV", bin: "970418" },
  { name: "VietinBank", code: "ICB", bin: "970415" },
  { name: "ACB", code: "ACB", bin: "970416" },
  { name: "TPBank", code: "TPB", bin: "970423" },
  { name: "VPBank", code: "VPB", bin: "970432" },
  { name: "Sacombank", code: "STB", bin: "970403" },
  { name: "HDBank", code: "HDB", bin: "970437" },
] as const;

export function findBankByName(name: string) {
  return BANKS.find(
    (bank) => bank.name.toLowerCase() === name.trim().toLowerCase(),
  );
}

export function findBankByCode(code: string) {
  const normalized = code.trim().toUpperCase();
  return BANKS.find(
    (bank) => bank.code === normalized || bank.bin === normalized,
  );
}

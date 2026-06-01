export const BANKS = [
  { name: 'Vietcombank', bin: '970436' },
  { name: 'Techcombank', bin: '970407' },
  { name: 'MB Bank', bin: '970422' },
  { name: 'BIDV', bin: '970418' },
  { name: 'VietinBank', bin: '970415' },
  { name: 'ACB', bin: '970416' },
  { name: 'TPBank', bin: '970423' },
  { name: 'VPBank', bin: '970432' },
  { name: 'Sacombank', bin: '970403' },
  { name: 'HDBank', bin: '970437' },
] as const;

export function findBankByName(name: string) {
  return BANKS.find((bank) => bank.name.toLowerCase() === name.trim().toLowerCase());
}

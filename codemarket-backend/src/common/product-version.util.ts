export const PRODUCT_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export function compareProductVersions(left: string, right: string) {
  const leftParts = left.split('.').map((part) => BigInt(part));
  const rightParts = right.split('.').map((part) => BigInt(part));

  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] > rightParts[index]) return 1;
    if (leftParts[index] < rightParts[index]) return -1;
  }
  return 0;
}

// How the usage screens write amounts. All are estimates in US dollars.

/** Never "$0.00": a tiny cost isn't free, and zero is said in words. */
export function usd(amount: number): string {
  if (amount === 0) return "No charge";
  return amount < 0.01 ? "under $0.01" : `$${amount.toFixed(2)}`;
}

export const costText = (amount: number | null) => (amount === null ? "Price unknown" : usd(amount));

export const aboutText = (amount: number | null) =>
  amount !== null && amount >= 0.01 ? `About ${usd(amount)}` : costText(amount);

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

// BNB Chain itself, read only. Server only.

const url = () => process.env.BNB_CHAIN_URL || "https://bsc-dataseed.bnbchain.org";
const USDT_CONTRACT = "0x55d398326f99059fF775485246999027B3197955";
const BALANCE_OF = "0x70a08231";

/**
 * True only when the chain says this address holds no USDT and has never sent anything on.
 * No answer, or half of one, is a no: a new address costs nothing, and paying a used one might.
 */
export async function isUnused(address: string): Promise<boolean> {
  const ask = (id: number, method: string, first: unknown) => ({ jsonrpc: "2.0", id, method, params: [first, "latest"] });
  const holding = { to: USDT_CONTRACT, data: BALANCE_OF + address.slice(2).toLowerCase().padStart(64, "0") };
  try {
    const response = await fetch(url(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([ask(1, "eth_getTransactionCount", address), ask(2, "eth_call", holding)]),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    const answers: { id: number; result?: unknown }[] = await response.json();
    return [1, 2].every((id) => /^0x0+$/.test(String(answers.find((answer) => answer.id === id)?.result)));
  } catch {
    return false;
  }
}

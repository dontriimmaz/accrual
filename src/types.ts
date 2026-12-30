/** A payment as collected from a source. Amounts are integer stroops encoded as decimal strings (JSON safe). */
export interface Payment {
  /** Stable unique id: `op:<horizon operation id>` or `ev:<rpc event id>`. */
  id: string;
  source: "horizon" | "rpc";
  /** ISO-8601 UTC time the ledger closed. */
  time: string;
  txHash: string;
  /** Base G... or C... address of the sender. */
  from: string;
  /** Base G... or C... address of the receiver. */
  to: string;
  fromMuxId?: string;
  toMuxId?: string;
  /** "native", "CODE:ISSUER" or a C... token contract id. */
  asset: string;
  amount: string;
  /** Path payments: what the sender actually spent, when different from what arrived. */
  sentAsset?: string;
  sentAmount?: string;
  memo?: string;
}

/** A network fee paid by one of the synced accounts. Always XLM. */
export interface FeeRecord {
  txHash: string;
  time: string;
  payer: string;
  amount: string;
}

export interface Store {
  version: 1;
  network: string;
  accounts: string[];
  payments: Payment[];
  fees: FeeRecord[];
}

export interface Posting {
  account: string;
  /** Signed stroops: positive is a debit, negative is a credit. */
  amount: bigint;
  commodity: string;
}

export interface LedgerTx {
  id: string;
  /** UTC date, YYYY-MM-DD. */
  date: string;
  time: string;
  narration: string;
  payee?: string;
  txHash: string;
  tags: Record<string, string>;
  postings: Posting[];
}

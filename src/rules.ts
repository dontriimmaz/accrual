import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { parsePriceTable, type PriceTable } from "./prices.js";
import { parseAddress } from "./strkey.js";

export interface RuleMatch {
  /** The other side of the payment. A W or M address also requires its mux id. */
  counterparty?: string;
  muxId?: string;
  memo?: string;
  memoPrefix?: string;
  /** Asset string ("native", "CODE:ISSUER", "C...") or commodity symbol ("USDC"). */
  asset?: string;
  direction?: "in" | "out";
}

export interface Rule {
  match: RuleMatch;
  post?: string;
  vendor?: string;
  tag?: Record<string, string>;
}

export interface AccountInfo {
  name: string;
  agent?: string;
}

export interface Rules {
  reportingCurrency: string;
  /** Owned accounts (base G/C address) -> ledger account and agent name. */
  accounts: Record<string, AccountInfo>;
  /** Asset string -> commodity symbol. */
  assets: Record<string, string>;
  prices: PriceTable;
  rules: Rule[];
}

export class RulesError extends Error {}

// Beancount only accepts these five root accounts.
const ACCOUNT_NAME = /^(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z0-9][A-Za-z0-9-]*)+$/;
// Written by Accrual itself, so a rule may not set them.
const RESERVED_TAGS = new Set(["agent", "vendor", "muxid", "txhash"]);
const COMMODITY = /^[A-Z][A-Z0-9'._-]{0,22}[A-Z0-9]$/;

function obj(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new RulesError(`${path} must be a mapping`);
  return value as Record<string, unknown>;
}

function str(value: unknown, path: string): string {
  if (typeof value !== "string" && typeof value !== "number") throw new RulesError(`${path} must be a string`);
  return String(value);
}

function ledgerAccount(value: unknown, path: string): string {
  const name = str(value, path);
  if (!ACCOUNT_NAME.test(name)) {
    throw new RulesError(`${path}: "${name}" is not a valid account name (start with Assets, Liabilities, Equity, Income or Expenses, then :Capitalised-Words)`);
  }
  return name;
}

function address(value: unknown, path: string) {
  const text = str(value, path);
  try {
    return parseAddress(text);
  } catch (err) {
    throw new RulesError(`${path}: invalid address "${text}" (${(err as Error).message})`);
  }
}

export function parseRules(yamlText: string): Rules {
  const doc = obj(parse(yamlText) ?? {}, "rules file");
  const reportingCurrency = doc.reportingCurrency === undefined ? "USD" : str(doc.reportingCurrency, "reportingCurrency");
  if (!COMMODITY.test(reportingCurrency)) throw new RulesError(`reportingCurrency "${reportingCurrency}" is not a valid commodity symbol`);

  const accounts: Record<string, AccountInfo> = {};
  for (const [key, raw] of Object.entries(obj(doc.accounts ?? {}, "accounts"))) {
    const base = address(key, `accounts.${key}`).base;
    const entry = obj(raw, `accounts.${key}`);
    accounts[base] = {
      name: ledgerAccount(entry.name, `accounts.${key}.name`),
      ...(entry.agent !== undefined ? { agent: str(entry.agent, `accounts.${key}.agent`) } : {}),
    };
  }

  const assets: Record<string, string> = {};
  for (const [key, raw] of Object.entries(obj(doc.assets ?? {}, "assets"))) {
    const symbol = str(raw, `assets.${key}`);
    if (!COMMODITY.test(symbol)) throw new RulesError(`assets.${key}: "${symbol}" is not a valid commodity symbol`);
    assets[key] = symbol;
  }

  const rawPrices = obj(doc.prices ?? {}, "prices");
  const priceInput: Record<string, Record<string, string>> = {};
  for (const [currency, table] of Object.entries(rawPrices)) {
    priceInput[currency] = Object.fromEntries(
      Object.entries(obj(table, `prices.${currency}`)).map(([c, p]) => [c, str(p, `prices.${currency}.${c}`)]),
    );
  }
  let prices: PriceTable;
  try {
    prices = parsePriceTable(priceInput);
  } catch (err) {
    throw new RulesError(`prices: ${(err as Error).message}`);
  }

  const rules: Rule[] = [];
  const rawRules = doc.rules ?? [];
  if (!Array.isArray(rawRules)) throw new RulesError("rules must be a list");
  rawRules.forEach((raw, i) => {
    const path = `rules[${i}]`;
    const entry = obj(raw, path);
    const m = obj(entry.match ?? {}, `${path}.match`);
    const match: RuleMatch = {};
    if (m.counterparty !== undefined) {
      const parsed = address(m.counterparty, `${path}.match.counterparty`);
      match.counterparty = parsed.base;
      if (parsed.muxId !== undefined) match.muxId = parsed.muxId;
    }
    if (m.muxId !== undefined) match.muxId = str(m.muxId, `${path}.match.muxId`);
    if (m.memo !== undefined) match.memo = str(m.memo, `${path}.match.memo`);
    if (m.memoPrefix !== undefined) match.memoPrefix = str(m.memoPrefix, `${path}.match.memoPrefix`);
    if (m.asset !== undefined) match.asset = str(m.asset, `${path}.match.asset`);
    if (m.direction !== undefined) {
      if (m.direction !== "in" && m.direction !== "out") throw new RulesError(`${path}.match.direction must be "in" or "out"`);
      match.direction = m.direction;
    }
    if (Object.keys(match).length === 0) throw new RulesError(`${path}.match must contain at least one condition`);
    const rule: Rule = { match };
    if (entry.post !== undefined) rule.post = ledgerAccount(entry.post, `${path}.post`);
    if (entry.vendor !== undefined) rule.vendor = str(entry.vendor, `${path}.vendor`);
    if (entry.tag !== undefined) {
      rule.tag = Object.fromEntries(
        Object.entries(obj(entry.tag, `${path}.tag`)).map(([k, v]) => {
          if (!/^[a-z][a-z0-9_-]+$/.test(k)) throw new RulesError(`${path}.tag: key "${k}" must match [a-z][a-z0-9_-]+`);
          if (RESERVED_TAGS.has(k)) throw new RulesError(`${path}.tag: "${k}" is set by Accrual and cannot be tagged`);
          return [k, str(v, `${path}.tag.${k}`)];
        }),
      );
    }
    if (rule.post === undefined && rule.tag === undefined && rule.vendor === undefined) {
      throw new RulesError(`${path} needs at least one of post, vendor or tag`);
    }
    rules.push(rule);
  });

  return { reportingCurrency, accounts, assets, prices, rules };
}

export async function loadRules(path: string): Promise<Rules> {
  return parseRules(await readFile(path, "utf8"));
}

export const EMPTY_RULES: Rules = { reportingCurrency: "USD", accounts: {}, assets: {}, prices: {}, rules: [] };

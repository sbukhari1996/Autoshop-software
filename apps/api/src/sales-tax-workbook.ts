import ExcelJS from 'exceljs';
import { ApiError } from './errors.js';

export type TaxBankRow = { entryDate: Date; description: string; amount: number; direction: string; type: string };
type Coverage = { periodStart: Date; periodEnd: Date };
type Deposit = { date: Date; month: string; description: string; payer: string; memo: string; amount: number; category: string; note: string };
type Expense = { date: Date; month: string; description: string; payee: string; kind: string; amount: number; category: string; note: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const round = (n: number) => Math.round(n * 100) / 100;

// NY sales tax quarters are offset from the calendar: Q1 Mar-May, Q2 Jun-Aug, Q3 Sep-Nov, Q4 Dec-Feb.
// A quarter is named by the year it starts in (Q4 2026 = Dec 2026 - Feb 2027). `end` is exclusive.
export function salesTaxPeriod(year: number, quarter: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2200 || !Number.isInteger(quarter) || quarter < 1 || quarter > 4) {
    throw new ApiError(400, 'Choose a year from 2000 to 2200 and a sales tax quarter from 1 to 4');
  }
  const month = [2, 5, 8, 11][quarter - 1];
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 3, 1));
  // Due on the 20th after quarter end; a weekend moves to Monday. shortcut: holidays are not checked, confirm on tax.ny.gov.
  const due = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 20));
  if (due.getUTCDay() === 6) due.setUTCDate(22);
  if (due.getUTCDay() === 0) due.setUTCDate(21);
  return { start, end, due };
}

// shortcut: one shop, so owner/family names come from the OWNER_NAMES env var (comma separated); move to a per-shop setting for more shops.
const DEFAULT_OWNERS = 'syed bukhari,saleem bukhari,mohammad yousaf bukhari,touchstone inc,anam zahra,syed r bukhari,anam shahzadi,syed muhammad bukhari';
export const ownerNames = () => (process.env.OWNER_NAMES ?? DEFAULT_OWNERS).split(',').map((name) => name.trim()).filter(Boolean);
const squash = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
const isOwner = (text: string, owners: string[]) => owners.some((name) => squash(text).includes(squash(name)));

const zelle = (description: string, way: 'from' | 'to') => {
  const match = new RegExp(`Zelle payment ${way} (.+?)(?: for "([^"]*)";?)?(?:\\s*Conf#.*)?$`, 'i').exec(description);
  return match ? { name: match[1].trim(), memo: match[2] ?? '' } : null;
};

const DEPOSIT_CATEGORIES: [string, string, string][] = [
  ['Customer – Zelle', 'Taxable', 'Zelle payment from a customer for a repair, parts or invoice'],
  ['Customer – Square', 'Taxable', 'Card sales paid out by Square (net of Square fees)'],
  ['Customer – Card (LQ Merchant)', 'Taxable', 'Card-sales payouts from LQ Merchant (net of processing fees)'],
  ['Customer – Insurance', 'Taxable', 'Insurance company payments for repair work'],
  ['Customer – Deposit', 'Taxable', 'Check/cash deposit confirmed to be from a customer'],
  ['Owner/Family', 'Non-taxable', "Your own or family money (names on the 'Family Names' tab), owner contributions"],
  ['Bank Verification', 'Non-taxable', 'Tiny test/verification deposits'],
  ['Needs Review', 'Review', 'Source unclear – check the deposit slip/check image, then re-categorize'],
];
const EXPENSE_CATEGORIES: [string, string, string][] = [
  ['Parts & Supplies', 'Yes', 'Auto parts, paint/body supplies, tools, hardware, eBay parts, salvage'],
  ['Utilities', 'Yes', 'Con Edison electric'],
  ['Insurance', 'Yes', 'Insurance premiums'],
  ['Fees & Tax', 'Yes', 'Bank/merchant fees and similar'],
  ['Waste & Recycling', 'Yes', 'Recycling and carting'],
  ['Professional & Software', 'Yes', 'Software subscriptions, tax-prep fees'],
  ['Labor / Payroll', 'Yes', 'Weekly pay / helpers paid by Zelle – confirm employee vs. contractor with your CPA'],
  ['Sales Tax Paid to NYS', 'No', 'A payment of sales tax you collected – not an expense; it settles a return'],
  ['Checks – Payee Unknown', 'Review', "Checks you wrote – the statement doesn't show the payee. Check the images/register and re-categorize"],
  ['Zelle to Individuals/Vendors', 'Review', 'Zelle sent to people/companies – decide if vendor, labor, or other'],
  ['Owner Draw / Family', 'No', 'Money sent to yourself/family or personal items – not a business expense'],
  ['Meals & Food', 'Review', 'Restaurants / food'],
  ['Stores & Misc', 'Review', 'Grocery/convenience stores, fuel, parking, transit – business or personal?'],
  ['Amazon', 'Review', 'Amazon purchases/Prime – shop supplies or personal?'],
];

const REVIEW_NOTE = 'Payer not shown. Check the deposit slip/image – customer payment or your own funds?';
const PROCESSORS: [RegExp, string, string][] = [[/LQ MERCHANT/, 'LQ Merchant', 'Customer – Card (LQ Merchant)'], [/SQUARE INC/, 'Square Inc', 'Customer – Square']];

export function classifyDeposit(row: TaxBankRow, owners: string[]) {
  const d = row.description, u = d.toUpperCase();
  const out = (payer: string, category: string, note = '', memo = '') => ({ payer, memo, category, note });
  if (row.type === 'transfer_in') return out(d, 'Owner/Family', 'Marked as an owner transfer in bank review.');
  if (/MOBILE.*DEPOSIT/.test(u)) return out('Unknown (mobile deposit)', 'Needs Review', REVIEW_NOTE);
  if (/\bATM\b.*DEPOSIT/.test(u)) return out(`Unknown (ATM deposit, ${d.replace(/^.*?DEPOSIT\s+/i, '').replace(/\s+NY$/i, '')})`, 'Needs Review', `Cash or check? ${REVIEW_NOTE}`);
  if (/^COUNTER CREDIT/.test(u)) return out('Unknown (counter credit)', 'Needs Review', `Teller credit. ${REVIEW_NOTE}`);
  const processor = PROCESSORS.find(([pattern]) => pattern.test(u));
  if (processor) {
    if (row.amount <= 0.05) return out(processor[1], 'Bank Verification', 'Tiny processor test deposit.');
    return out(processor[1], processor[2], 'Card-processor payout (net of fees). Ask the processor for its gross sales report for the period.');
  }
  if (/PMNT RCVD/.test(u)) return out(`Insurance (${/HW\*(\w+)/.exec(d)?.[1] ?? 'company'})`, 'Customer – Insurance', 'Insurance company payment for repair work. Ask your CPA how insurance payments are reported.');
  const z = zelle(d, 'from');
  if (z) {
    if (isOwner(z.name, owners)) return out(z.name, 'Owner/Family', `Matches your family list.${z.memo ? ` Memo '${z.memo}'.` : ''}`, z.memo);
    const business = /\b(INC|LLC|CORP|SERVICE|AUTO)\b/i.test(z.name) ? 'Business customer – may have a resale certificate (ask your CPA).' : '';
    return out(z.name, 'Customer – Zelle', business, z.memo);
  }
  if (isOwner(d, owners)) return out(d, 'Owner/Family', 'Matches your family list.');
  return out(d, 'Needs Review', `Unrecognized deposit. ${REVIEW_NOTE}`);
}

// First match wins. Anything unmatched lands in Stores & Misc for review.
const EXPENSE_RULES: [RegExp, string, string?][] = [
  [/NYS DTF SALES|TAX PAYM/, 'Sales Tax Paid to NYS', 'Sales tax PAYMENT, not an expense. Match it to the return it paid.'],
  [/CON ED|CECONY/, 'Utilities'],
  [/INS PREM|LIAB & FIRE|INSURANCE/, 'Insurance'],
  [/BORO WIDE|CARTING|RECYCL/, 'Waste & Recycling'],
  [/MERCH FEES|MONTHLY FEE|SERVICE FEE|BANK FEE|DES:FEE/, 'Fees & Tax'],
  [/GOOGLE \*|ZOOM|LEXISNEXIS|QUICKBOOKS/, 'Professional & Software'],
  [/IDENTOGO/, 'Owner Draw / Family', 'Looks personal, not shop-related – confirm.'],
  [/AMAZON|AMZN/, 'Amazon', 'Shop supplies or personal?'],
  [/FENDER BENDER|AUTO ?PARTS?|\bPARTS\b|SALVAGE|EBAY|SUPPLY CO|HOME DEPOT|MASTER AUTO BODY|TOYOTA|HYUNDAI|HEADLIGHT|NAPA|AUTOZONE|PAINT/, 'Parts & Supplies'],
  [/TRADE FAIR|GROCER|99CENTS|GAS &|SHELL|PARKING|BLUE LOT|\bMTA\b|LAUNDRY|BAZAR|BEER/, 'Stores & Misc'],
  [/RESTAURANT|RESTA\b|SEAFOOD|SWEET|DELI|FOOD|CHICKEN|ROTI|PIZZA|GRILL|CAFE|COFFEE/, 'Meals & Food'],
];
const merchant = (d: string) => d.replace(/^(CHECKCARD|PURCHASE)\s+\d{4}\s+/i, '').replace(/\s+\d\d\/\d\d\s+PURCHASE.*$/i, '').replace(/\b\d{12,}\b.*$/, '')
  .replace(/\s+(CKCD|XXXX|DEBIT CARD).*$/i, '').replace(/\s+DES:.*$/i, '').replace(/\s+/g, ' ').trim() || d;

export function classifyExpense(row: TaxBankRow, owners: string[]) {
  const d = row.description, u = d.toUpperCase();
  const out = (payee: string, kind: string, category: string, note = '') => ({ payee, kind, category, note });
  const check = /^Check\s*#?(\d+)/i.exec(d);
  if (check) return out(`Check #${check[1]}`, 'Check', 'Checks – Payee Unknown', "Payee not shown on the statement – see the check image/register.");
  if (row.type === 'transfer_out') return out(d, 'Other', 'Owner Draw / Family', 'Marked as an owner transfer in bank review.');
  const z = zelle(d, 'to');
  if (z) {
    const memo = z.memo ? ` Memo: '${z.memo}'.` : '';
    const both = `${z.name} ${z.memo}`;
    if (isOwner(z.name, owners)) return out(z.name, 'Zelle', 'Owner Draw / Family', `Money to you/family – not a business expense.${memo}`);
    if (/weekly pay|payroll|salary/i.test(z.memo)) return out(z.name, 'Zelle', 'Labor / Payroll', `Confirm employee vs. contractor with your CPA.${memo}`);
    if (/PARTS?|SALVAGE|PAINT|SUPPL|MATERIAL|\bAUTO\b/i.test(both)) return out(z.name, 'Zelle', 'Parts & Supplies', memo.trim());
    if (/PROFESSIONAL SERVICES|\bCPA\b|ACCOUNTING|\bTAX\b/i.test(both)) return out(z.name, 'Zelle', 'Professional & Software', `Confirm it is business.${memo}`);
    return out(z.name, 'Zelle', 'Zelle to Individuals/Vendors', `Who is this and what was it for? (vendor, labor, other)${memo}`);
  }
  const rule = EXPENSE_RULES.find(([pattern]) => pattern.test(u));
  const kind = /MONTHLY FEE|SERVICE FEE/.test(u) ? 'Fee' : / DES:/.test(u) ? 'ACH' : 'Debit card';
  return out(merchant(d), kind, rule?.[1] ?? 'Stores & Misc', rule?.[2] ?? (rule ? '' : 'Unrecognized merchant – business or personal?'));
}

const BOX = { top: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } }, bottom: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } }, left: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } }, right: { style: 'thin' as const, color: { argb: 'FFBFBFBF' } } };
const MONEY = '$#,##0.00;($#,##0.00);-';
type Style = { bold?: boolean; blue?: boolean; fmt?: string; wrap?: boolean; yellow?: boolean; center?: boolean; plain?: boolean };
function put(ws: ExcelJS.Worksheet, address: string, value: ExcelJS.CellValue, style: Style = {}) {
  const cell = ws.getCell(address);
  cell.value = value;
  cell.font = { name: 'Arial', size: 10, bold: style.bold, color: style.blue ? { argb: 'FF0000FF' } : undefined };
  if (style.fmt) cell.numFmt = style.fmt;
  if (style.yellow) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
  cell.alignment = { vertical: 'top', wrapText: style.wrap, horizontal: style.center ? 'center' : undefined };
  if (!style.plain) cell.border = BOX;
}
const col = (index: number) => String.fromCharCode(64 + index);
function head(ws: ExcelJS.Worksheet, row: number, labels: string[]) {
  labels.forEach((label, index) => {
    const cell = ws.getCell(`${col(index + 1)}${row}`);
    cell.value = label;
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } };
    cell.border = BOX;
    cell.alignment = { vertical: 'middle', horizontal: index ? 'center' : undefined, wrapText: true };
  });
  ws.getRow(row).height = 30;
}
const fill = (argb: string) => ({ fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb } } });
function colorStatus(ws: ExcelJS.Worksheet, ref: string, column: string, good: string, none: string) {
  ws.addConditionalFormatting({ ref, rules: [
    { type: 'expression', priority: 1, formulae: [`$${column}5="${good}"`], style: fill('FFC6EFCE') },
    { type: 'expression', priority: 2, formulae: [`$${column}5="${none}"`], style: fill('FFD9D9D9') },
    { type: 'expression', priority: 3, formulae: [`$${column}5="Review"`], style: fill('FFFFD966') },
  ] });
}
function list(ws: ExcelJS.Worksheet, column: string, first: number, last: number, formula: string) {
  for (let row = first; row <= last; row += 1) ws.getCell(`${column}${row}`).dataValidation = { type: 'list', allowBlank: true, formulae: [formula] };
}

export async function buildSalesTaxWorkbook({ year, quarter, rows, covered, excluded }: { year: number; quarter: number; rows: TaxBankRow[]; covered: Coverage[]; excluded: number }) {
  const { start, due } = salesTaxPeriod(year, quarter);
  const owners = ownerNames();
  const months = [0, 1, 2].map((offset) => monthLabel(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset, 1))));
  const sorted = [...rows].sort((a, b) => a.entryDate.getTime() - b.entryDate.getTime());

  const deposits: Deposit[] = sorted.filter((r) => r.direction === 'in').map((r) => {
    const c = classifyDeposit(r, owners);
    return { date: r.entryDate, month: monthLabel(r.entryDate), description: r.description, amount: r.amount, payer: c.payer, memo: c.memo, category: c.category, note: c.note };
  });
  const expenses: Expense[] = sorted.filter((r) => r.direction !== 'in').map((r) => ({ date: r.entryDate, month: monthLabel(r.entryDate), description: r.description, amount: r.amount, ...classifyExpense(r, owners) }));

  // An amount that repeats in more than one month is probably a standing payment (rent/lease), not a sale.
  const monthsByAmount = (items: { amount: number; month: string }[]) => {
    const seen = new Map<number, Set<string>>();
    for (const item of items) seen.set(item.amount, (seen.get(item.amount) ?? new Set()).add(item.month));
    return (amount: number) => (seen.get(amount)?.size ?? 0) > 1;
  };
  const repeatedDeposit = monthsByAmount(deposits.filter((d) => d.category === 'Needs Review' && d.amount >= 1000));
  for (const d of deposits) if (d.category === 'Needs Review' && d.amount >= 1000 && repeatedDeposit(d.amount)) d.note += ' Same amount shows up in more than one month – a recurring payment (e.g. rent/lease)? If it is not a sale, it is not taxable.';
  const checks = expenses.filter((e) => e.kind === 'Check');
  const repeatedCheck = monthsByAmount(checks);
  for (const e of checks) {
    if (e.amount >= 10000) e.note += ' LARGE check – confirm the payee.';
    if (repeatedCheck(e.amount)) e.note += ' Same amount clears in more than one month – recurring (rent?). Confirm.';
    e.note = e.note.trim();
  }

  const depositTreatment = new Map(DEPOSIT_CATEGORIES.map(([name, treatment]) => [name, treatment]));
  const expenseTreatment = new Map(EXPENSE_CATEGORIES.map(([name, treatment]) => [name, treatment]));
  const treatment = (category: string) => depositTreatment.get(category) ?? 'Review';
  const business = (category: string) => expenseTreatment.get(category) ?? 'Review';
  const sum = <T extends { amount: number }>(items: T[], test: (item: T) => boolean = () => true) => round(items.filter(test).reduce((total, item) => total + item.amount, 0));

  const wb = new ExcelJS.Workbook();
  const summary = wb.addWorksheet('Summary');
  const depositSheet = wb.addWorksheet('Deposits');
  const expenseSheet = wb.addWorksheet('Expenses');
  const categories = wb.addWorksheet('Categories');
  const expenseCategories = wb.addWorksheet('Expense Categories');
  const family = wb.addWorksheet('Family Names');

  // ---- reference tabs
  put(categories, 'A1', 'Deposit categories & tax treatment', { bold: true, plain: true });
  put(categories, 'A2', 'Edit the Tax Treatment column (Taxable / Non-taxable / Review) to change how a category is counted everywhere. Add new categories in empty rows (up to row 20).', { plain: true });
  head(categories, 4, ['Category', 'Tax Treatment', 'What it means']);
  DEPOSIT_CATEGORIES.forEach(([name, tax, meaning], i) => { put(categories, `A${5 + i}`, name); put(categories, `B${5 + i}`, tax, { blue: true }); put(categories, `C${5 + i}`, meaning); });
  list(categories, 'B', 5, 20, '"Taxable,Non-taxable,Review"');
  put(expenseCategories, 'A1', 'Expense categories', { bold: true, plain: true });
  put(expenseCategories, 'A2', 'Business expense? = Yes / No / Review. Edit to change how a category is counted. Add new categories in empty rows (up to row 20).', { plain: true });
  head(expenseCategories, 4, ['Category', 'Business expense?', 'What it means']);
  EXPENSE_CATEGORIES.forEach(([name, yes, meaning], i) => { put(expenseCategories, `A${5 + i}`, name); put(expenseCategories, `B${5 + i}`, yes, { blue: true }); put(expenseCategories, `C${5 + i}`, meaning); });
  list(expenseCategories, 'B', 5, 20, '"Yes,No,Review"');
  put(family, 'A1', 'Family / owner names', { bold: true, plain: true });
  put(family, 'A2', "A deposit whose Payer contains one of these names is flagged 'Match' on the Deposits tab. Add/edit names below (rows 5–30). Categories are set when the workbook is built, so for a missing name also change the Category cell on the Deposits tab.", { plain: true });
  head(family, 4, ['Name (not case sensitive)']);
  owners.forEach((name, i) => put(family, `A${5 + i}`, name, { blue: true }));
  for (const [sheet, widths] of [[categories, [30, 16, 90]], [expenseCategories, [30, 18, 110]], [family, [40]]] as const) widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w; });

  // ---- deposits
  put(depositSheet, 'A1', 'Deposits & other credits', { bold: true, plain: true });
  put(depositSheet, 'A2', `Sales tax quarter Q${quarter} ${year}: ${months[0]} – ${months[2]}. Change the blue Category cells (dropdown) – Tax Treatment updates automatically.`, { plain: true });
  put(depositSheet, 'E3', 'Total deposits:', { bold: true, plain: true });
  put(depositSheet, 'F3', { formula: 'SUM(F5:F500)', result: sum(deposits) }, { bold: true, fmt: MONEY, plain: true });
  head(depositSheet, 4, ['Date', 'Statement', 'Bank description', 'Payer', 'Memo', 'Amount', 'Category', 'Tax Treatment', 'Family name match?', 'Notes']);
  deposits.forEach((d, i) => {
    const r = 5 + i;
    put(depositSheet, `A${r}`, d.date, { fmt: 'mm/dd/yyyy' }); put(depositSheet, `B${r}`, d.month); put(depositSheet, `C${r}`, d.description, { wrap: true });
    put(depositSheet, `D${r}`, d.payer, { wrap: true }); put(depositSheet, `E${r}`, d.memo, { wrap: true });
    put(depositSheet, `F${r}`, d.amount, { blue: true, fmt: MONEY }); put(depositSheet, `G${r}`, d.category, { blue: true });
    put(depositSheet, `H${r}`, { formula: `IFERROR(INDEX(Categories!$B$5:$B$20,MATCH(G${r},Categories!$A$5:$A$20,0)),"Review")`, result: treatment(d.category) }, { center: true });
    put(depositSheet, `I${r}`, { formula: `IF(SUMPRODUCT(('Family Names'!$A$5:$A$30<>"")*ISNUMBER(SEARCH('Family Names'!$A$5:$A$30,D${r})))>0,"Match","")`, result: owners.some((n) => d.payer.toLowerCase().includes(n.toLowerCase())) ? 'Match' : '' }, { center: true });
    put(depositSheet, `J${r}`, d.note.trim(), { wrap: true });
  });
  list(depositSheet, 'G', 5, 500, '=Categories!$A$5:$A$20');
  colorStatus(depositSheet, 'H5:H500', 'H', 'Taxable', 'Non-taxable');
  depositSheet.views = [{ state: 'frozen', ySplit: 4 }];
  depositSheet.autoFilter = `A4:J${Math.max(5, 4 + deposits.length)}`;
  [12, 11, 48, 28, 24, 13, 28, 14, 13, 70].forEach((w, i) => { depositSheet.getColumn(i + 1).width = w; });

  // ---- expenses
  put(expenseSheet, 'A1', 'Expenses (withdrawals, checks, fees)', { bold: true, plain: true });
  put(expenseSheet, 'A2', 'Amounts shown as positive numbers. Change the blue Category cells (dropdown) – Business expense? updates automatically.', { plain: true });
  put(expenseSheet, 'E3', 'Total expenses:', { bold: true, plain: true });
  put(expenseSheet, 'F3', { formula: 'SUM(F5:F500)', result: sum(expenses) }, { bold: true, fmt: MONEY, plain: true });
  head(expenseSheet, 4, ['Date', 'Statement', 'Bank description', 'Payee / merchant', 'Type', 'Amount', 'Category', 'Business expense?', 'Notes']);
  expenses.forEach((e, i) => {
    const r = 5 + i;
    put(expenseSheet, `A${r}`, e.date, { fmt: 'mm/dd/yyyy' }); put(expenseSheet, `B${r}`, e.month); put(expenseSheet, `C${r}`, e.description, { wrap: true });
    put(expenseSheet, `D${r}`, e.payee, { wrap: true }); put(expenseSheet, `E${r}`, e.kind);
    put(expenseSheet, `F${r}`, e.amount, { blue: true, fmt: MONEY }); put(expenseSheet, `G${r}`, e.category, { blue: true });
    put(expenseSheet, `H${r}`, { formula: `IFERROR(INDEX('Expense Categories'!$B$5:$B$20,MATCH(G${r},'Expense Categories'!$A$5:$A$20,0)),"Review")`, result: business(e.category) }, { center: true });
    put(expenseSheet, `I${r}`, e.note.trim(), { wrap: true });
  });
  list(expenseSheet, 'G', 5, 500, "='Expense Categories'!$A$5:$A$20");
  colorStatus(expenseSheet, 'H5:H500', 'H', 'Yes', 'No');
  expenseSheet.views = [{ state: 'frozen', ySplit: 4 }];
  expenseSheet.autoFilter = `A4:I${Math.max(5, 4 + expenses.length)}`;
  [12, 11, 60, 34, 11, 13, 28, 14, 70].forEach((w, i) => { expenseSheet.getColumn(i + 1).width = w; });

  // ---- summary
  const D = 'Deposits!', X = 'Expenses!', M = ['B', 'C', 'D'] as const;
  const monthCell = (c: number, row: number) => `${M[c]}$${row}`;
  put(summary, 'A1', `Sales Tax Summary – Q${quarter} ${year} (${months[0]} – ${months[2]})`, { bold: true, plain: true });
  put(summary, 'A2', `NY return due ${due.toISOString().slice(0, 10)}. All numbers pull from the Deposits and Expenses tabs. Draft for CPA review.`, { plain: true });
  head(summary, 4, ['Deposits by tax treatment', ...months, 'Quarter total']);
  const treatments = ['Taxable', 'Non-taxable', 'Review'];
  treatments.forEach((t, i) => {
    const r = 5 + i;
    put(summary, `A${r}`, t);
    const per = months.map((m) => sum(deposits, (d) => d.month === m && treatment(d.category) === t));
    per.forEach((v, c) => put(summary, `${M[c]}${r}`, { formula: `SUMIFS(${D}$F$5:$F$500,${D}$B$5:$B$500,${monthCell(c, 4)},${D}$H$5:$H$500,$A${r})`, result: v }, { fmt: MONEY }));
    put(summary, `E${r}`, { formula: `SUM(B${r}:D${r})`, result: round(per.reduce((a, b) => a + b, 0)) }, { fmt: MONEY });
  });
  const depositTotals = months.map((m) => sum(deposits, (d) => d.month === m));
  put(summary, 'A8', 'Total deposits', { bold: true });
  [...M, 'E'].forEach((c, i) => put(summary, `${c}8`, { formula: `SUM(${c}5:${c}7)`, result: i < 3 ? depositTotals[i] : sum(deposits) }, { bold: true, fmt: MONEY }));
  put(summary, 'A9', 'Total per bank statement (type in to check)');
  M.forEach((c) => put(summary, `${c}9`, null, { blue: true, yellow: true, fmt: MONEY }));
  put(summary, 'E9', { formula: 'IF(COUNT(B9:D9)=0,"",SUM(B9:D9))', result: '' }, { fmt: MONEY });
  put(summary, 'A10', 'Difference (should be 0)');
  [...M, 'E'].forEach((c) => put(summary, `${c}10`, { formula: `IF(${c}9="","",ROUND(${c}8-${c}9,2))`, result: '' }, { fmt: MONEY }));

  const dh = 12;
  head(summary, dh, ['Deposits by category', ...months, 'Quarter total', 'Tax Treatment']);
  DEPOSIT_CATEGORIES.forEach(([name, tax], i) => {
    const r = dh + 1 + i;
    put(summary, `A${r}`, { formula: `Categories!A${5 + i}`, result: name });
    const per = months.map((m) => sum(deposits, (d) => d.month === m && d.category === name));
    per.forEach((v, c) => put(summary, `${M[c]}${r}`, { formula: `SUMIFS(${D}$F$5:$F$500,${D}$B$5:$B$500,${monthCell(c, dh)},${D}$G$5:$G$500,$A${r})`, result: v }, { fmt: MONEY }));
    put(summary, `E${r}`, { formula: `SUM(B${r}:D${r})`, result: round(per.reduce((a, b) => a + b, 0)) }, { fmt: MONEY });
    put(summary, `F${r}`, { formula: `Categories!B${5 + i}`, result: tax }, { center: true });
  });
  const dt = dh + DEPOSIT_CATEGORIES.length + 1;
  put(summary, `A${dt}`, 'Total', { bold: true });
  [...M, 'E'].forEach((c, i) => put(summary, `${c}${dt}`, { formula: `SUM(${c}${dh + 1}:${c}${dt - 1})`, result: i < 3 ? depositTotals[i] : sum(deposits) }, { bold: true, fmt: MONEY }));

  const er = dt + 2;
  const taxable = sum(deposits, (d) => treatment(d.category) === 'Taxable');
  const review = sum(deposits, (d) => treatment(d.category) === 'Review');
  head(summary, er, ['Rough sales tax estimate', 'Confirmed taxable only', "If 'Review' items are also taxable"]);
  const rate = 0.08875;
  put(summary, `A${er + 1}`, 'Combined sales tax rate (NYC / Brooklyn)'); put(summary, `B${er + 1}`, rate, { blue: true, yellow: true, fmt: '0.000%' }); put(summary, `C${er + 1}`, null);
  const receipts = [taxable, round(taxable + review)];
  put(summary, `A${er + 2}`, 'Taxable receipts (deposits)');
  put(summary, `B${er + 2}`, { formula: 'E5', result: receipts[0] }, { fmt: MONEY }); put(summary, `C${er + 2}`, { formula: 'E5+E7', result: receipts[1] }, { fmt: MONEY });
  const estimate: [string, (c: string) => string, (n: number) => number][] = [
    ['A) If deposits already INCLUDE tax: sales before tax', (c) => `${c}${er + 2}/(1+$B$${er + 1})`, (n) => n / (1 + rate)],
    ['A) …sales tax contained in those deposits', (c) => `${c}${er + 2}-${c}${er + 3}`, (n) => n - n / (1 + rate)],
    ['B) If deposits are PRE-tax: sales tax owed on top', (c) => `${c}${er + 2}*$B$${er + 1}`, (n) => n * rate],
  ];
  estimate.forEach(([label, formula, calc], i) => {
    put(summary, `A${er + 3 + i}`, label);
    ['B', 'C'].forEach((c, k) => put(summary, `${c}${er + 3 + i}`, { formula: formula(c), result: round(calc(receipts[k])) }, { fmt: MONEY }));
  });

  const xr = er + 7;
  head(summary, xr, ['Expenses by category', ...months, 'Quarter total', 'Business expense?']);
  EXPENSE_CATEGORIES.forEach(([name, yes], i) => {
    const r = xr + 1 + i;
    put(summary, `A${r}`, { formula: `'Expense Categories'!A${5 + i}`, result: name });
    const per = months.map((m) => sum(expenses, (e) => e.month === m && e.category === name));
    per.forEach((v, c) => put(summary, `${M[c]}${r}`, { formula: `SUMIFS(${X}$F$5:$F$500,${X}$B$5:$B$500,${monthCell(c, xr)},${X}$G$5:$G$500,$A${r})`, result: v }, { fmt: MONEY }));
    put(summary, `E${r}`, { formula: `SUM(B${r}:D${r})`, result: round(per.reduce((a, b) => a + b, 0)) }, { fmt: MONEY });
    put(summary, `F${r}`, { formula: `'Expense Categories'!B${5 + i}`, result: yes }, { center: true });
  });
  const xt = xr + EXPENSE_CATEGORIES.length + 1;
  const expenseTotals = months.map((m) => sum(expenses, (e) => e.month === m));
  put(summary, `A${xt}`, 'Total expenses', { bold: true });
  [...M, 'E'].forEach((c, i) => put(summary, `${c}${xt}`, { formula: `SUM(${c}${xr + 1}:${c}${xt - 1})`, result: i < 3 ? expenseTotals[i] : sum(expenses) }, { bold: true, fmt: MONEY }));
  put(summary, `A${xt + 1}`, 'Total debits per bank statement (type in to check)');
  M.forEach((c) => put(summary, `${c}${xt + 1}`, null, { blue: true, yellow: true, fmt: MONEY }));
  put(summary, `E${xt + 1}`, { formula: `IF(COUNT(B${xt + 1}:D${xt + 1})=0,"",SUM(B${xt + 1}:D${xt + 1}))`, result: '' }, { fmt: MONEY });
  put(summary, `A${xt + 2}`, 'Difference (should be 0)');
  [...M, 'E'].forEach((c) => put(summary, `${c}${xt + 2}`, { formula: `IF(${c}${xt + 1}="","",ROUND(${c}${xt}-${c}${xt + 1},2))`, result: '' }, { fmt: MONEY }));
  [['Yes', '  of which Business expense = Yes'], ['Review', '  of which Review'], ['No', '  of which Not an expense (owner draws, sales tax paid)']].forEach(([key, label], k) => {
    const r = xt + 3 + k;
    put(summary, `A${r}`, label);
    const per = months.map((m) => sum(expenses, (e) => e.month === m && business(e.category) === key));
    per.forEach((v, c) => put(summary, `${M[c]}${r}`, { formula: `SUMIFS(${X}$F$5:$F$500,${X}$B$5:$B$500,${monthCell(c, xr)},${X}$H$5:$H$500,"${key}")`, result: v }, { fmt: MONEY }));
    put(summary, `E${r}`, { formula: `SUM(B${r}:D${r})`, result: round(per.reduce((a, b) => a + b, 0)) }, { fmt: MONEY });
  });

  const missing = months.filter((m, i) => {
    const from = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1)), to = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i + 1, 1));
    return !covered.some((s) => s.periodStart < to && s.periodEnd >= from);
  });
  const notes = [
    'Notes & assumptions',
    ...(missing.length ? [`• WARNING: no bank statement uploaded for ${missing.join(', ')}. Totals are incomplete until you upload it.`] : []),
    ...(excluded ? [`• ${excluded} bank row(s) marked "excluded" in Bank reconciliation were left out of this workbook.`] : []),
    '• Rate 8.875% = 4% NY State + 4.5% NYC + 0.375% MCTD (assumption – confirm with your CPA; edit the yellow cell).',
    '• Estimate is rough. Sales tax is generally based on what you sold/invoiced, not only what hit the bank. Cash, checks and card gross sales may differ from deposits.',
    "• 'Review' = deposits where the statement doesn't show who paid (mobile / ATM / counter deposits). Check the deposit slips/images; they drive the result.",
    '• Card-processor payouts (Square, LQ Merchant) are net of fees; ask them for gross sales reports for the quarter.',
    '• Cash you took in but never deposited is not on these statements and may still be taxable.',
    ...(deposits.some((d) => d.category === 'Customer – Insurance') ? ['• Insurance-company payments are counted as taxable repair income. Confirm how your CPA wants them reported.'] : []),
    ...(expenses.some((e) => e.category === 'Sales Tax Paid to NYS') ? ['• A "NYS DTF SALES" debit is a sales tax PAYMENT (not an expense). Match it to the return it paid.'] : []),
    '• Statements are read automatically. Re-check every category before filing; this is a draft, not a filed return.',
  ];
  const nr = xt + 7;
  notes.forEach((text, i) => put(summary, `A${nr + i}`, text, { bold: i === 0, plain: true }));
  summary.getColumn(1).width = 54;
  [2, 3, 4, 5, 6].forEach((c) => { summary.getColumn(c).width = 18; });

  wb.calcProperties.fullCalcOnLoad = true;
  return wb.xlsx.writeBuffer();
}

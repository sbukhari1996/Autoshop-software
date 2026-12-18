import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { buildSalesTaxWorkbook, classifyDeposit, classifyExpense, ownerNames, salesTaxPeriod } from '../src/sales-tax-workbook.js';

const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
const row = (date: string, description: string, amount: number, direction: 'in' | 'out') => ({ entryDate: day(date), description, amount, direction, type: direction === 'in' ? 'income' : 'expense' });
const owners = ownerNames();

test('NY sales tax quarters are offset from the calendar, with weekend due dates moved to Monday', () => {
  const q3 = salesTaxPeriod(2026, 3);
  assert.deepEqual([q3.start, q3.end, q3.due].map((d) => d.toISOString().slice(0, 10)), ['2026-09-01', '2026-12-01', '2026-12-21']);
  const q4 = salesTaxPeriod(2026, 4);
  assert.deepEqual([q4.start, q4.end, q4.due].map((d) => d.toISOString().slice(0, 10)), ['2026-12-01', '2027-03-01', '2027-03-22']);
  assert.throws(() => salesTaxPeriod(2026, 5), /quarter/);
});

test('deposits are sorted into taxable, owner and review buckets', () => {
  const cat = (description: string, amount = 100, type = 'income') => classifyDeposit({ ...row('2026-10-01', description, amount, 'in'), type }, owners).category;
  assert.equal(cat('Zelle payment from SYED BUKHARI Conf# g5swarlug'), 'Owner/Family');
  assert.equal(classifyDeposit(row('2026-10-06', 'Zelle payment from SYED MUHAMMAD BUKHARI for "pay to rent"; Conf# 99', 2000, 'in'), owners).memo, 'pay to rent');
  assert.equal(cat('Deposit Funding Transfer from CARD 5657, syed bukh ari'), 'Owner/Family');
  assert.equal(cat('Zelle payment from MOHAMMED WAHIB for "For door fix"; Conf# 0K9'), 'Customer – Zelle');
  assert.equal(cat('BKOFAMERICA MOBILE 10/03 3684171078 DEPOSIT *MOBILE NY'), 'Needs Review');
  assert.equal(cat('BKOFAMERICA ATM 10/02 #000004022 DEPOSIT MAPLETON BROOKLYN NY'), 'Needs Review');
  assert.equal(cat('LQ MERCHANT DES:DEPOSIT ID:584800000040006', 2172.33), 'Customer – Card (LQ Merchant)');
  assert.equal(cat('LQ MERCHANT DES:DEPOSIT ID:584800000040006', 0.02), 'Bank Verification');
  assert.equal(cat('HW*Allstate I 11/12 #000134733 PMNT RCVD HW*Allstate I Com Northbrook IL'), 'Customer – Insurance');
  assert.equal(cat('anything', 100, 'transfer_in'), 'Owner/Family');
});

test('expenses are sorted by payee and merchant', () => {
  const cat = (description: string) => classifyExpense(row('2026-10-01', description, 100, 'out'), owners);
  assert.equal(cat('Zelle payment to Riaz Muzaffar for "Weekly pay"; Conf# q7').category, 'Labor / Payroll');
  assert.equal(cat('Zelle payment to MESKLON AUT PAINT AND SUPPLIES LLC for "Payment for paint supplies";').category, 'Parts & Supplies');
  assert.equal(cat('Zelle payment to syed bukhari Conf# o5usbb89r').category, 'Owner Draw / Family');
  assert.equal(cat('Zelle payment to IVANHOE SOSA Conf# r20m6sjak').category, 'Zelle to Individuals/Vendors');
  assert.equal(cat('Check #1016').category, 'Checks – Payee Unknown');
  assert.equal(cat('NYS DTF SALES DES:Tax Paymnt ID:000000150823428').category, 'Sales Tax Paid to NYS');
  assert.equal(cat('NATL LIAB & FIRE DES:INS PREM ID:N8BP671925').category, 'Insurance');
  const card = cat('CHECKCARD 1008 FENDER BENDER AUTO PART 718-4729947 NY 24755426282132823468446');
  assert.deepEqual([card.category, card.payee], ['Parts & Supplies', 'FENDER BENDER AUTO PART 718-4729947 NY']);
});

test('workbook has the CPA layout, correct totals, and warns about a month with no statement', async () => {
  const rows = [
    row('2026-09-03', 'BKOFAMERICA MOBILE 09/03 1 DEPOSIT *MOBILE NY', 4800, 'in'),
    row('2026-10-06', 'BKOFAMERICA MOBILE 10/06 2 DEPOSIT *MOBILE NY', 4800, 'in'),
    row('2026-10-07', 'Zelle payment from MOHAMMED WAHIB for "door"; Conf# 0K9', 1000, 'in'),
    row('2026-10-08', 'Zelle payment from SYED BUKHARI Conf# g5', 2000, 'in'),
    row('2026-11-03', 'LQ MERCHANT DES:DEPOSIT ID:584800000040006', 500, 'in'),
    row('2026-09-15', 'Check 1008', 16500, 'out'),
    row('2026-10-13', 'Check #1016', 16500, 'out'),
    row('2026-10-20', 'NYS DTF SALES DES:Tax Paymnt ID:0', 100, 'out'),
  ];
  const buffer = await buildSalesTaxWorkbook({ year: 2026, quarter: 3, rows, covered: [{ periodStart: day('2026-09-01'), periodEnd: day('2026-10-31') }], excluded: 2 });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  assert.deepEqual(wb.worksheets.map((s) => s.name), ['Summary', 'Deposits', 'Expenses', 'Categories', 'Expense Categories', 'Family Names']);
  const summary = wb.getWorksheet('Summary')!;
  const value = (address: string) => (summary.getCell(address).value as ExcelJS.CellFormulaValue).result;
  assert.deepEqual(['B4', 'C4', 'D4'].map((a) => summary.getCell(a).value), ['Sep 2026', 'Oct 2026', 'Nov 2026']);
  assert.deepEqual(['E5', 'E6', 'E7', 'E8'].map(value), [1500, 2000, 9600, 13100]);
  assert.equal(value('E45'), 33100); // total expenses
  const notes = summary.getColumn(1).values.filter((v): v is string => typeof v === 'string');
  assert.ok(notes.some((n) => n.includes('no bank statement uploaded for Nov 2026')));
  assert.ok(notes.some((n) => n.includes('2 bank row(s)')));
  const deposits = wb.getWorksheet('Deposits')!;
  assert.match(String(deposits.getCell('J5').value), /Same amount shows up in more than one month/);
  assert.match(String(wb.getWorksheet('Expenses')!.getCell('I5').value), /LARGE check/);
});

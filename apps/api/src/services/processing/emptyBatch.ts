import type { EmptyStatement } from './NotificationService.js';

/**
 * Why a batch gave no transactions, when the files themselves say so. Each error
 * message still starts "No transactions found", so the job stays a client error.
 */

/**
 * Every statement parsed to no transactions, and each one's own summary says nothing
 * came in or went out. The files were read correctly; the account simply had no
 * activity (e.g. a deposit account sent instead of the current account).
 */
export class NoMovementError extends Error {
    constructor(public readonly statements: EmptyStatement[]) {
        super(`No transactions found: ${statements.length === 1 ? 'the statement shows' : `all ${statements.length} statements show`} no money in or out`);
    }
}

/**
 * Every file is an invoice, not a bank statement (e.g. a courier's self-billed
 * invoices sent for a VAT return). There is nothing for a statement reader to find.
 */
export class NotStatementsError extends Error {
    constructor(public readonly filenames: string[]) {
        super(`No transactions found: ${filenames.length === 1 ? 'the file is an invoice' : `all ${filenames.length} files are invoices`}, not bank statements`);
    }
}

export interface EmptyFile {
    filename: string;
    statementTotals?: { moneyIn?: number; moneyOut?: number; openingBalance?: number; closingBalance?: number };
    /** The file's text as read by Azure DI (the start is enough). */
    content?: string;
}

// The title near the top of the page.
const INVOICE_TITLE  = /\b(self[- ]billed invoice|tax invoice|vat invoice|invoice|credit note)\b/i;
// A field only an invoice has.
const INVOICE_FIELD  = /\binvoice\s*(no\b|number|date)/i;
// Anything a bank statement has and an invoice does not. "Balance due" on an invoice is not among them.
const STATEMENT_SIGN = /\b(opening|closing|start|end|previous|new) balance\b|\bbalance (brought|carried) forward\b|\bstatement (period|date|number)\b|\bmoney (in|out)\b|\bpaid (in|out)\b/i;

/** The text reads as an invoice and shows nothing of a bank statement. */
export function looksLikeInvoice(content: string | undefined): boolean {
    if (!content) return false;
    return INVOICE_TITLE.test(content.slice(0, 400))
        && INVOICE_FIELD.test(content)
        && !STATEMENT_SIGN.test(content);
}

/**
 * The specific reason a batch is empty, or null when the files do not say why.
 * `emptyFiles` = the files that parsed to no transactions; every file in the batch
 * must be among them. A file that proves nothing (no declared totals, not an
 * invoice) rules the specific reason out.
 */
export function explainEmptyBatch(fileCount: number, emptyFiles: EmptyFile[]): NoMovementError | NotStatementsError | null {
    if (fileCount === 0 || emptyFiles.length !== fileCount) return null;

    if (emptyFiles.every(f => f.statementTotals?.moneyIn === 0 && f.statementTotals?.moneyOut === 0)) {
        return new NoMovementError(emptyFiles.map(f => ({
            filename:       f.filename,
            openingBalance: f.statementTotals?.openingBalance,
            closingBalance: f.statementTotals?.closingBalance,
        })));
    }
    if (emptyFiles.every(f => looksLikeInvoice(f.content))) {
        return new NotStatementsError(emptyFiles.map(f => f.filename));
    }
    return null;
}

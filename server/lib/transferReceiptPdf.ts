type LogoAsset = {
  buffer: Buffer;
  aspectRatio: number;
};

type BankingRegion = "USA" | "EUROPE";

type TransferReceiptPdfInput = {
  receipt: {
    receiptNumber: string;
    amount: string;
    grossAmount?: string | null;
    fee?: string | null;
    currency: string;
    status: string;
    issuedAt: Date | string;
    paymentMethod?: string | null;
    reference?: string | null;
    transferType?: string | null;
    senderName?: string | null;
    senderAccount?: string | null;
    accountType?: string | null;
    recipientName?: string | null;
    recipientAccount?: string | null;
    beneficiaryBankName?: string | null;
    recipientIban?: string | null;
    swiftBic?: string | null;
    routingNumber?: string | null;
    paymentReference?: string | null;
    orderAt?: Date | string | null;
    executionAt?: Date | string | null;
    totalDebit?: string;
    rejectionReason?: string | null;
  };
  context: {
    websiteName: string;
    websiteType?: string | null;
    bankingRegion: BankingRegion | null;
    bankingCountry?: string | null;
    timeZone?: string | null;
    supportEmail?: string | null;
    supportPhone?: string | null;
    privacyPolicyUrl?: string | null;
    logo?: LogoAsset | null;
  };
};

function formatMoney(value: string | null | undefined, currency: string, locale: string): string {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return "—";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numericValue);
  } catch {
    return `${currency.toUpperCase()} ${new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numericValue)}`;
  }
}

export function getBankingTimeZone(
  _bankingRegion: BankingRegion | null | undefined,
  _country: string | null | undefined,
  preferredTimeZone?: string | null,
): string {
  const preferred = String(preferredTimeZone ?? "").trim();
  if (preferred) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: preferred });
      return preferred;
    } catch {
      // Ignore invalid client-provided timezone values.
    }
  }
  return "UTC";
}

export function bankingReceiptStatusLabel(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (normalized === "completed") return "Completed";
  if (normalized === "successful") return "Successful";
  if (normalized === "paid") return "Paid";
  if (normalized === "approved") return "Approved";
  if (["pending", "processing", "confirming", "pending review"].includes(normalized)) {
    return "Pending — Under Review/network";
  }
  if (normalized === "rejected") return "Rejected";
  return statusLabel(status);
}

export function bankingReceiptStatusRows(
  status: string,
  rejectionReason?: string | null,
): Array<[string, string]> {
  const rows: Array<[string, string]> = [["Status", bankingReceiptStatusLabel(status)]];
  if (status.trim().toLowerCase() === "rejected" && rejectionReason?.trim()) {
    rows.push(["Rejection reason", rejectionReason.trim()]);
  }
  return rows;
}

function formatDate(value: Date | string | null | undefined, locale: string, timeZone: string): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const formatted = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
  return timeZone === "UTC" ? `${formatted} UTC` : formatted;
}

export function maskReceiptAccount(value: string | null | undefined): string | null {
  if (!value) return null;
  const compact = value.replace(/[^A-Za-z0-9]/g, "");
  if (!compact) return null;
  const lastFour = compact.slice(-4);
  return `•••• ${lastFour}`;
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: "Pending",
    processing: "Processing",
    approved: "Approved",
    completed: "Completed",
    failed: "Failed",
    rejected: "Rejected",
    cancelled: "Cancelled",
    reversed: "Reversed",
  };
  return labels[status.toLowerCase()] ?? status.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function transferTypeLabel(type: string | null | undefined): string | null {
  if (!type) return null;
  const labels: Record<string, string> = {
    internal: "Internal account transfer",
    national: "Domestic bank transfer",
    international: "International bank transfer",
  };
  return labels[type.toLowerCase()] ?? type.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function isSuccessfulReceiptStatus(status: string | null | undefined): boolean {
  return ["approved", "completed", "paid", "successful"].includes((status ?? "").toLowerCase());
}

export function getBankingDepositInsuranceNotice(
  websiteType: string | null | undefined,
  bankingRegion: BankingRegion | null | undefined,
  status: string | null | undefined,
): string | null {
  if (websiteType !== "banking" || !isSuccessfulReceiptStatus(status)) return null;
  if (bankingRegion === "USA") {
    return "FDIC insurance applies.";
  }
  if (bankingRegion === "EUROPE") {
    return "Eligible deposits may be protected by the applicable national deposit guarantee scheme.";
  }
  return null;
}

export function getTransactionDateTime(receipt: {
  status: string;
  issuedAt: Date | string;
  orderAt?: Date | string | null;
  executionAt?: Date | string | null;
}): Date | string {
  if (isSuccessfulReceiptStatus(receipt.status) && receipt.executionAt) return receipt.executionAt;
  return receipt.orderAt ?? receipt.issuedAt;
}

function safePrivacyPolicyUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function drawFallbackBankMark(doc: any, x: number, y: number, size: number) {
  doc.save();
  doc.circle(x + size / 2, y + size / 2, size / 2).fill("#e8edf2");
  doc.fillColor("#253342");
  doc.moveTo(x + 10, y + 18).lineTo(x + size / 2, y + 9).lineTo(x + size - 10, y + 18).closePath().fill();
  doc.rect(x + 11, y + 19, size - 22, 3).fill();
  const columnWidth = 4;
  for (const columnX of [x + 14, x + 22, x + 30]) {
    doc.rect(columnX, y + 23, columnWidth, 12).fill();
  }
  doc.rect(x + 11, y + 36, size - 22, 3).fill();
  doc.restore();
}

const BANKING_RECEIPT_WATERMARK_OPACITY = 0.028;

/**
 * Paint a separate, faint logo layer behind receipt content on every page.
 * The source logo is only read; the normal header logo is rendered separately.
 */
export function drawBankingReceiptLogoWatermark(doc: any, logo: LogoAsset | null): void {
  const drawCurrentPage = () => {
    const pageWidth = Number(doc.page?.width) || 595.28;
    const pageHeight = Number(doc.page?.height) || 841.89;
    const tileWidth = 84;
    const tileHeight = 48;
    const horizontalSpacing = 150;
    const verticalSpacing = 120;

    doc.save();
    doc.rect(0, 0, pageWidth, pageHeight).fill("#05070c");
    doc.opacity(BANKING_RECEIPT_WATERMARK_OPACITY);
    for (let row = 0, y = -24; y < pageHeight; row++, y += verticalSpacing) {
      const stagger = row % 2 === 0 ? 0 : -75;
      for (let x = -34 + stagger; x < pageWidth; x += horizontalSpacing) {
        if (logo) {
          doc.image(logo.buffer, x, y, {
            fit: [tileWidth, tileHeight],
            align: "center",
            valign: "center",
          });
        } else {
          drawFallbackBankMark(doc, x + 21, y + 3, 42);
        }
      }
    }
    doc.restore();
  };

  doc.on("pageAdded", drawCurrentPage);
  drawCurrentPage();
}

export async function renderTransferReceiptPdf({ receipt, context }: TransferReceiptPdfInput): Promise<Buffer> {
  if (!receipt.recipientName?.trim() && receipt.reference) {
    try {
      const { pool } = await import("../db.js");
      const result = await pool.query("SELECT beneficiary_details FROM transfers WHERE reference=$1 LIMIT 1", [receipt.reference]);
      const details = result.rows[0]?.beneficiary_details && typeof result.rows[0].beneficiary_details === "object"
        ? result.rows[0].beneficiary_details : {};
      receipt.recipientName = [details.recipientAccountName, details.recipientName, details.beneficiaryName, details.accountName]
        .find((value: unknown) => typeof value === "string" && value.trim())?.trim();
    } catch {
      // Keep receipt generation available if recipient lookup is unavailable.
    }
  }

  const PDFDocument = (await import("pdfkit")).default;
  const doc = new PDFDocument({ size: "A4", margin: 46 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  const locale = context.bankingRegion === "EUROPE" ? "de-DE" : "en-US";
  const timeZone = context.websiteType === "banking"
    ? getBankingTimeZone(context.bankingRegion, context.bankingCountry, context.timeZone)
    : "UTC";
  const pageWidth = 595.28;
  const left = 48;
  const right = pageWidth - 48;
  const contentWidth = right - left;
  const isBankingReceipt = context.websiteType === "banking";
  const logo = context.logo;
  if (isBankingReceipt) drawBankingReceiptLogoWatermark(doc, logo ?? null);

  const ink = isBankingReceipt ? "#f8fafc" : "#17212b";
  const muted = isBankingReceipt ? "#cbd5e1" : "#27313a";
  const faint = isBankingReceipt ? "#64748b" : "#68737d";
  const gold = "#f5c76b";
  const divider = isBankingReceipt ? "#30343b" : "#c8cdd2";
  const logoHeight = 42;
  const logoWidth = logo
    ? logo.aspectRatio > 1.55 ? Math.min(92, Math.max(58, logo.aspectRatio * logoHeight)) : logoHeight
    : logoHeight;
  const logoY = 38;

  if (logo) {
    doc.save();
    if (logo.aspectRatio > 1.55) {
      doc.roundedRect(left, logoY, logoWidth, logoHeight, 8).clip();
      doc.image(logo.buffer, left, logoY, { fit: [logoWidth, logoHeight], align: "center", valign: "center" });
    } else {
      doc.circle(left + logoHeight / 2, logoY + logoHeight / 2, logoHeight / 2).clip();
      doc.image(logo.buffer, left, logoY, { fit: [logoHeight, logoHeight], align: "center", valign: "center" });
    }
    doc.restore();
  } else if (isBankingReceipt) {
    drawFallbackBankMark(doc, left, logoY, logoHeight);
  }

  const nameX = left + logoWidth + 12;
  doc.fillColor(ink).font("Helvetica-Bold").fontSize(17)
    .text(context.websiteName.toUpperCase(), nameX, logoY + 5, { width: right - nameX - 112 });
  doc.fillColor(muted).font("Helvetica").fontSize(10)
    .text("Transaction confirmation", nameX, logoY + 26, { width: right - nameX - 112 });

  const statusText = bankingReceiptStatusLabel(receipt.status);
  const statusColor = isSuccessfulReceiptStatus(receipt.status)
    ? "#16a34a"
    : ["pending", "processing", "confirming"].includes(receipt.status.toLowerCase()) ? "#d97706" : "#dc2626";
  const badgeText = statusText + (isSuccessfulReceiptStatus(receipt.status) ? "*" : "");
  doc.font("Helvetica-Bold").fontSize(9);
  const badgeWidth = Math.max(76, doc.widthOfString(badgeText) + 22);
  doc.save();
  doc.roundedRect(right - badgeWidth, logoY + 13, badgeWidth, 22, 11).fill(isBankingReceipt ? "#10251b" : "#e8f5ec");
  doc.fillColor(statusColor).font("Helvetica-Bold").fontSize(9)
    .text(badgeText, right - badgeWidth + 8, logoY + 19, { width: badgeWidth - 16, align: "center" });
  doc.restore();

  let y = 112;
  const rule = () => {
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.7).strokeColor(divider).stroke();
    y += 18;
  };
  rule();

  const principal = receipt.grossAmount ?? receipt.amount;
  const fee = receipt.fee ?? "0";
  const totalDebit = receipt.totalDebit ?? (Number(principal) + Number(fee)).toFixed(2);
  doc.fillColor(muted).font("Helvetica").fontSize(11)
    .text("TRANSFER AMOUNT", left, y + 3, { width: contentWidth, align: "center" });
  y += 27;
  doc.fillColor(ink).font("Helvetica-Bold").fontSize(29)
    .text(formatMoney(totalDebit, receipt.currency, locale), left, y, { width: contentWidth, align: "center" });
  y += 43;
  const transferDescription = receipt.currency.toUpperCase() + " · " + (transferTypeLabel(receipt.transferType) ?? "Bank transfer");
  doc.fillColor(muted).font("Helvetica").fontSize(12)
    .text(transferDescription, left, y, { width: contentWidth, align: "center" });
  y += 36;
  rule();

  doc.fillColor(ink).font("Helvetica-Bold").fontSize(15)
    .text("Transaction details", left, y, { width: contentWidth });
  y += 34;

  const fieldWidth = 218;
  const detailX = left + fieldWidth + 12;
  const detailWidth = right - detailX;
  doc.fillColor(ink).font("Helvetica-Bold").fontSize(10).text("Field", left, y, { width: fieldWidth });
  doc.fillColor(ink).font("Helvetica-Bold").fontSize(10).text("Details", detailX, y, { width: detailWidth });
  y += 24;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(0.65).strokeColor(divider).stroke();
  y += 9;

  const transactionDate = formatDate(getTransactionDateTime(receipt), locale, timeZone);
  const accountLabel = receipt.senderAccount
    ? (receipt.accountType ? receipt.accountType + " " : "") + (maskReceiptAccount(receipt.senderAccount) ?? "")
    : null;
  const detailRows: Array<[string, string | null | undefined, boolean?]> = [
    ["Recipient", receipt.recipientName],
    ["Beneficiary bank", receipt.beneficiaryBankName],
    ["Beneficiary account", maskReceiptAccount(receipt.recipientAccount)],
    ["Sender", receipt.senderName],
    ["Debit account", accountLabel],
    ["Transfer fee", formatMoney(fee, receipt.currency, locale)],
    ["Total debited", formatMoney(totalDebit, receipt.currency, locale), true],
    ["Date/time", transactionDate],
  ];

  for (const [label, rawValue, emphasized] of detailRows) {
    if (rawValue === null || rawValue === undefined || rawValue.trim() === "") continue;
    const valueHeight = doc.font("Helvetica").fontSize(10).heightOfString(rawValue, { width: detailWidth, lineGap: 2 });
    const rowHeight = Math.max(34, valueHeight + 16);
    doc.fillColor(ink).font(emphasized ? "Helvetica-Bold" : "Helvetica").fontSize(10)
      .text(label, left, y + 8, { width: fieldWidth });
    doc.fillColor(emphasized ? gold : ink).font(emphasized ? "Helvetica-Bold" : "Helvetica").fontSize(10)
      .text(rawValue, detailX, y + 8, { width: detailWidth, lineGap: 2 });
    y += rowHeight;
    doc.moveTo(left, y).lineWidth(0.55).strokeColor(divider).stroke();
  }

  y += 22;
  rule();
  doc.fillColor(ink).font("Helvetica-Bold").fontSize(15).text("Reference number", left, y, { width: contentWidth });
  y += 30;
  doc.fillColor(muted).font("Helvetica").fontSize(10)
    .text("Unique transaction reference", left, y + 3, { width: 205 });
  doc.fillColor(ink).font("Helvetica-Bold").fontSize(10)
    .text(receipt.reference ?? receipt.receiptNumber, left + 215, y + 3, { width: contentWidth - 215, align: "right" });
  y += 28;
  rule();

  const supportContacts = [context.supportPhone, context.supportEmail].filter((value): value is string => Boolean(value?.trim()));
  if (supportContacts.length > 0) {
    doc.fillColor(muted).font("Helvetica").fontSize(8)
      .text("For assistance, contact Avenqora Bank through its verified support channels: " + supportContacts.join(" · "), left, y, {
        width: contentWidth, lineGap: 2,
      });
    y = doc.y + 8;
  }

  // Preserve the existing insurance-notice eligibility and wording unchanged.
  const insuranceNotice = getBankingDepositInsuranceNotice(context.websiteType, context.bankingRegion, receipt.status);
  if (insuranceNotice) {
    doc.fillColor(faint).font("Helvetica").fontSize(7).text(insuranceNotice, left, y, { width: contentWidth, lineGap: 1 });
    y = doc.y + 6;
  }

  if (context.websiteType === "banking") {
    const copyright = "© " + new Date().getFullYear() + " " + context.websiteName + ". All rights reserved.";
    doc.fillColor(faint).font("Helvetica").fontSize(7)
      .text(copyright, left, Math.max(y, doc.page.height - 54), { width: contentWidth, align: "center" });
    const privacyPolicyUrl = safePrivacyPolicyUrl(context.privacyPolicyUrl);
    if (privacyPolicyUrl) {
      doc.fillColor("#d6b56d").font("Helvetica").fontSize(7)
        .text("Privacy Policy", left, Math.max(y + 12, doc.page.height - 40), {
          width: contentWidth, align: "center", link: privacyPolicyUrl, underline: true,
        });
    }
  }

  doc.end();
  return done;
}

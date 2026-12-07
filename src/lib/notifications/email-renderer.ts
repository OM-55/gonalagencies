import "server-only";

import { formatINR } from "@/lib/utils";

export interface TransactionalEmailPayload {
  storeName: string;
  storeAddress: string;
  storePhone: string | null;
  subject: string;
  heading: string;
  bodyIntro: string;
  footerNote: string;
  orderNumber: string;
  statusLabel: string;
  fulfillmentLabel: string;
  deliverySummary: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  items: readonly { title: string; quantity: number; lineTotal: number }[];
  trackingUrl: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Generates a responsive, clean, branded HTML + plain-text email for Gonal
 * transactional order, delivery, and Sakoli showroom pickup notifications.
 */
export function buildOrderTransactionalEmail(payload: TransactionalEmailPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const itemRowsHtml = payload.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0f172a;">
          ${escapeHtml(item.title)} <span style="color:#64748b;">&times; ${item.quantity}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:700;color:#0f172a;white-space:nowrap;">
          ${escapeHtml(formatINR(item.lineTotal))}
        </td>
      </tr>`
    )
    .join("");

  const deliveryFeeText =
    payload.deliveryFee === 0 ? "FREE (₹0)" : formatINR(payload.deliveryFee);

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(payload.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background-color:#1e293b;padding:20px 24px;">
              <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#f59e0b;">
                ${escapeHtml(payload.storeName)} · Sakoli Showroom
              </p>
              <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;color:#ffffff;">
                ${escapeHtml(payload.heading)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                ${escapeHtml(payload.bodyIntro)}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
                <tr>
                  <td style="font-size:12px;color:#64748b;padding-bottom:6px;">Order Reference</td>
                  <td align="right" style="font-size:13px;font-weight:700;font-family:monospace;color:#0f172a;padding-bottom:6px;">
                    ${escapeHtml(payload.orderNumber)}
                  </td>
                </tr>
                <tr>
                  <td style="font-size:12px;color:#64748b;padding-bottom:6px;">Current Status</td>
                  <td align="right" style="font-size:13px;font-weight:700;color:#0f766e;padding-bottom:6px;">
                    ${escapeHtml(payload.statusLabel)}
                  </td>
                </tr>
                <tr>
                  <td style="font-size:12px;color:#64748b;">Fulfillment</td>
                  <td align="right" style="font-size:13px;font-weight:600;color:#0f172a;">
                    ${escapeHtml(payload.fulfillmentLabel)}
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#475569;">
                <strong>Delivery / Pickup Info:</strong> ${escapeHtml(payload.deliverySummary)}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
                ${itemRowsHtml}
                <tr>
                  <td style="padding:10px 0 4px;font-size:13px;color:#64748b;">Product Subtotal</td>
                  <td align="right" style="padding:10px 0 4px;font-size:13px;font-weight:600;color:#0f172a;">
                    ${escapeHtml(formatINR(payload.subtotal))}
                  </td>
                </tr>
                <tr>
                  <td style="padding:4px 0 10px;font-size:13px;color:#64748b;">Delivery / Pickup Charge</td>
                  <td align="right" style="padding:4px 0 10px;font-size:13px;font-weight:600;color:#0f172a;">
                    ${escapeHtml(deliveryFeeText)}
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 0 0;border-top:2px solid #0f172a;font-size:15px;font-weight:700;color:#0f172a;">
                    Total Payable
                  </td>
                  <td align="right" style="padding:10px 0 0;border-top:2px solid #0f172a;font-size:17px;font-weight:800;color:#0f172a;">
                    ${escapeHtml(formatINR(payload.totalAmount))}
                  </td>
                </tr>
              </table>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0;">
                <tr>
                  <td style="background-color:#d97706;border-radius:8px;">
                    <a href="${escapeHtml(payload.trackingUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">
                      Track Order Details
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:18px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
                ${escapeHtml(payload.footerNote)}<br />
                ${escapeHtml(payload.storeAddress)}${payload.storePhone ? ` · Phone: ${escapeHtml(payload.storePhone)}` : ""}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const itemsText = payload.items
    .map((i) => `- ${i.title} x${i.quantity}: ${formatINR(i.lineTotal)}`)
    .join("\n");

  const text = [
    `${payload.storeName} — ${payload.heading}`,
    "",
    payload.bodyIntro,
    "",
    `Order Reference: ${payload.orderNumber}`,
    `Current Status: ${payload.statusLabel}`,
    `Fulfillment: ${payload.fulfillmentLabel}`,
    `Details: ${payload.deliverySummary}`,
    "",
    "Items:",
    itemsText,
    `Subtotal: ${formatINR(payload.subtotal)}`,
    `Delivery/Pickup: ${deliveryFeeText}`,
    `Total Payable: ${formatINR(payload.totalAmount)}`,
    "",
    `Track your order: ${payload.trackingUrl}`,
    "",
    payload.footerNote,
    `${payload.storeAddress}${payload.storePhone ? ` | ${payload.storePhone}` : ""}`,
  ].join("\n");

  return { subject: payload.subject, html, text };
}

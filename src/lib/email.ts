import "server-only";

/**
 * Sends email through Resend (https://resend.com), used only for password-reset links.
 * Set on Vercel: RESEND_API_KEY, and EMAIL_FROM (an address on a domain verified in Resend,
 * e.g. "Winnow <noreply@astrowinnow.com>"). Without a key, production shows no "Forgot password?"
 * link; in local development the link is printed to the terminal instead of emailed.
 */
export function emailEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY) || process.env.NODE_ENV !== "production";
}

export async function sendEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n[email, not sent: no RESEND_API_KEY] to ${to}: ${subject}\n${text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || "Winnow <noreply@astrowinnow.com>",
      to,
      subject,
      text,
      html,
    }),
  });
  if (!res.ok) console.error(`Email to ${to} failed: ${res.status} ${await res.text()}`);
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function resetEmail(link: string) {
  const text = `Someone (hopefully you) asked to reset your Winnow password.

Choose a new password here (the link works once, for 1 hour):
${link}

If you didn't ask for this, ignore this email; your password stays the same.`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#2a2140">
<h1 style="font-size:22px;margin:0 0 12px">Reset your Winnow password</h1>
<p>Someone (hopefully you) asked to reset your Winnow password.</p>
<p><a href="${escape(link)}" style="display:inline-block;background:#6e4084;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Choose a new password</a></p>
<p style="font-size:13px;color:#6b6280">The link works once, for 1 hour. If you didn't ask for this, ignore this email; your password stays the same.</p>
</div>`;
  return { subject: "Reset your Winnow password", text, html };
}

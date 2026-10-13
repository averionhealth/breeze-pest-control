// Netlify event-triggered function: runs automatically after every verified
// Netlify Forms submission (spam-filtered). Texts the lead via the Quo API.
//
// Required env vars (Netlify > Project configuration > Environment variables):
//   QUO_API_KEY       - Quo API key
//   QUO_FROM_NUMBER   - Quo number to send from, E.164 (e.g. +18504008445) or PN... id
// Optional:
//   QUO_NOTIFY_NUMBER - your cell/office number(s), comma-separated, to get a new-lead alert

const QUO_URL = "https://api.quo.com/v1/messages";

function toE164(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

async function sendText(apiKey, from, to, content) {
  const res = await fetch(QUO_URL, {
    method: "POST",
    headers: { Authorization: apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, content }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Quo ${res.status}: ${body}`);
  return body;
}

export default async (req) => {
  const { payload } = await req.json();
  if (payload?.form_name !== "quote-request") return new Response("ignored");

  const apiKey = process.env.QUO_API_KEY;
  const from = process.env.QUO_FROM_NUMBER;
  if (!apiKey || !from) {
    console.error("Missing QUO_API_KEY or QUO_FROM_NUMBER");
    return new Response("not configured", { status: 500 });
  }

  const d = payload.data || {};
  const first = (d.first_name || "").trim();
  const phone = toE164(d.phone);

  if (phone) {
    const msg =
      `Hi ${first || "there"}, this is Roman from Breeze Pest Control. ` +
      `We see that you submitted a form on our site. ` +
      `Is right now a good time to call you about your pest problem? ` +
      `Reply STOP to opt out.`;
    try {
      await sendText(apiKey, from, [phone], msg);
      console.log(`Lead text sent to ${phone}`);
    } catch (e) {
      console.error("Lead text failed:", e.message);
    }
  } else {
    console.warn("Invalid phone on submission:", d.phone);
  }

  const notify = (process.env.QUO_NOTIFY_NUMBER || "")
    .split(",").map(toE164).filter(Boolean);
  if (notify.length) {
    const alert =
      `New Breeze lead: ${first} ${d.last_name || ""}\n${d.phone || ""} | ${d.email || ""}\n` +
      `${d.street_address || ""} ${d.zip || ""}\n${d.service || ""}`;
    try {
      await sendText(apiKey, from, notify, alert.slice(0, 1600));
    } catch (e) {
      console.error("Owner alert failed:", e.message);
    }
  }

  return new Response("ok");
};

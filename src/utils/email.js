import nodemailer from "nodemailer";

let transporter; 

export function makeTransport() {
  if (transporter) return transporter;

  const {
    SMTP_HOST = "localhost",
    SMTP_PORT = "25",
    SMTP_SECURE = "false",
    SMTP_USER,
    SMTP_PASS,
  } = process.env;

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_SECURE === "true",
    auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return transporter;
}

function fromAddress() {
  return process.env.SMTP_FROM || (process.env.SMTP_USER ? `"E-Shop Login" <${process.env.SMTP_USER}>` : "E-Shop Login <no-reply@example.com>");
}

export async function sendMagicLink(to, link) {
  const tx = makeTransport();

  const html = `
    <div style="font-family:system-ui,Segoe UI,Arial,sans-serif; line-height:1.5; color:#0b0f14;">
      <p>Click the link below to sign in:</p>
      <p>
        <a href="${link}" style="display:inline-block; background:#238636; color:#fff; text-decoration:none; padding:10px 14px; border-radius:8px; font-weight:600;">
          Sign in to E‑Shop
        </a>
      </p>
      <p style="margin-top:12px; color:#475569;">If the button doesn't work, copy and paste this URL into your browser:</p>
      <p style="word-break:break-all;"><a href="${link}">${link}</a></p>
      <p style="margin-top:16px; color:#6b7280;">This link expires in 10 minutes.</p>
    </div>
  `;

  const text = `Sign in to E‑Shop:\n\n${link}\n\nThis link expires in 10 minutes.`;

  const info = await tx.sendMail({
    from: fromAddress(),
    to,
    subject: "Your Login Link",
    text,
    html,
  });

  return info;
}

export async function sendOTP(to, otp) {
  const tx = makeTransport();

  const html = `
    <div style="font-family:system-ui,Segoe UI,Arial,sans-serif; line-height:1.5; color:#0b0f14;">
      <p>Use the following one-time code to sign in:</p>
      <h2 style="letter-spacing:3px; font-size:28px; margin:8px 0 4px;">${otp}</h2>
      <p style="color:#6b7280;">This code expires in 5 minutes.</p>
    </div>
  `;

  const text = `Your one-time code is: ${otp}\n\nThis code expires in 5 minutes.`;

  const info = await tx.sendMail({
    from: fromAddress(),
    to,
    subject: "Your OTP Code",
    text,
    html,
  });

  return info;
}

export async function sendPasswordReset(email, link) {
   const tx = makeTransport();
  const html = `
    <h2>Password Reset</h2>
    <p>Click the link below to reset your password:</p>
    <a href="${link}">${link}</a>
    <p>This link expires in 30 minutes.</p>
  `;

  await tx.sendMail({
    to: email,
    subject: "Reset your password",
    html
  });
}
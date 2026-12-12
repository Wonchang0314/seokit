export async function notify(text) {
  if (!process.env.SLACK_WEBHOOK_URL) return; // 없으면 보내지 않는다
  await fetch(process.env.SLACK_WEBHOOK_URL, { method: 'POST', body: JSON.stringify({ text }) });
}

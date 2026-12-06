// An OmO sub-agent's field log, read from its session transcript (one JSON record per line).
// The first read scans the whole file but keeps only the records the log shows (messages, failed tool
// results, lifecycle), so a busy sub-agent whose transcript is mostly tool output and screenshots still
// shows its recent moves. Later reads take only the bytes written since, from the end of the last whole
// line. It is given `exec` (Herdr's) rather than importing it, so it also runs outside Herdr.

export const LOG_ITEMS = 80;
const FIRST_RECORDS = 600;
const SHOWN = '"role":"(user|assistant)"|"isError":true|"customType":"session-lifecycle"|"type":"model_change_rejected"';

export const oneLine = (text, max = 220) => {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}\u2026` : s;
};

// Herdr's mod runtime has no TextEncoder: count a string's UTF-8 bytes by hand.
export function utf8Bytes(text) {
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

// A message without the blocks the harness wraps around it (<Category_Context>, <system-reminder>...).
export const cleanText = (text) => String(text ?? "").replace(/<([A-Za-z_][\w-]*)(\s[^>]*)?>[\s\S]*?<\/\1>/g, "").trim();
const same = (a, b) => oneLine(a, 120) === oneLine(b, 120);

export class TranscriptLog {
  // `orders`: what the entry already shows as the sub-agent's orders; the log doesn't repeat them.
  // `taskLog`: OmO's own log for the task, where a failure before the first turn (no credentials, every
  // fallback model refused) is recorded while the transcript stays empty and the task still says running.
  constructor(path, exec, orders = null, taskLog = null) {
    this.taskLog = taskLog;
    this.failures = new Set();
    this.stuck = false;
    this.path = path;
    this.exec = exec;
    this.orders = orders;
    this.offset = null;
    this.items = [];
    this.state = null;
    this.stopAt = null;
  }

  async read() {
    const before = this.items.length + (this.items.at(-1)?.text ?? "") + this.state + this.stuck;
    if (this.offset == null) {
      // The size first, so the incremental reads start exactly where this one stopped.
      const r = await this.exec("sh", ["-c", 'n=$(wc -c < "$1" | tr -d " "); echo "$n"; head -c "$n" "$1" | grep -E "$2" | tail -n "$3"',
        "sh", this.path, SHOWN, String(FIRST_RECORDS)], { timeout: 20000 });
      if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
      const nl = r.stdout.indexOf("\n");
      this.offset = Number(r.stdout.slice(0, nl)) || 0;
      for (const line of r.stdout.slice(nl + 1).split("\n")) this.take(line);
    } else {
      const r = await this.exec("tail", ["-c", `+${this.offset + 1}`, this.path], { timeout: 10000 });
      if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
      // Only whole lines: a record still being written is read again next time.
      const end = r.stdout.lastIndexOf("\n");
      if (end >= 0) {
        const whole = r.stdout.slice(0, end + 1);
        this.offset += utf8Bytes(whole);
        for (const line of whole.split("\n")) this.take(line);
      }
    }
    if (this.taskLog) await this.readTaskLog();
    if (this.items.length > LOG_ITEMS) this.items = this.items.slice(-LOG_ITEMS);
    return before !== this.items.length + (this.items.at(-1)?.text ?? "") + this.state + this.stuck;
  }

  async readTaskLog() {
    const r = await this.exec("tail", ["-n", "100", this.taskLog], { timeout: 5000 });
    if (r.code !== 0) return;
    for (const line of r.stdout.split("\n")) {
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      const p = e.payload ?? {};
      const text = e.type === "child_error" ? p.message : e.type === "retry_fallback_exhausted" ? `Every fallback model failed: ${p.last_error ?? ""}` : null;
      if (e.type === "retry_fallback_exhausted") this.stuck = true;
      if (!text || this.failures.has(text)) continue;
      this.failures.add(text);
      this.items.push({ kind: "miss", text: oneLine(text, 300) });
    }
  }

  take(line) {
    if (!line) return;
    let e;
    try { e = JSON.parse(line); } catch { return; }
    // Why a sub-agent can sit "running" with nothing to show: its turn stopped, or its model couldn't be switched.
    if (e.type === "model_change_rejected") this.items.push({ kind: "miss", text: oneLine(`Model ${e.provider}/${e.modelId} rejected (${e.reason}): ${e.detail ?? ""}`, 240) });
    if (e.type === "custom" && e.customType === "session-lifecycle") {
      this.state = e.data?.state ?? this.state;
      const stop = e.data?.lastStop;
      if (stop?.at && stop.at !== this.stopAt) {
        this.stopAt = stop.at;
        if (stop.cause && stop.cause !== "completed") this.items.push({ kind: "miss", text: `Turn stopped: ${stop.cause}` });
      }
    }
    if (e.type !== "message" || !e.message) return;
    const { role, content } = e.message;
    const parts = Array.isArray(content) ? content : [{ type: "text", text: content }];
    for (const p of parts) {
      if (role === "user" && p.type === "text") {
        const text = cleanText(p.text);
        if (text && !(this.orders && same(text, this.orders))) this.items.push({ kind: "order", text: oneLine(text, 400) });
      } else if (role === "assistant" && p.type === "text" && p.text?.trim()) this.items.push({ kind: "said", text: oneLine(p.text, 400) });
      else if (role === "assistant" && p.type === "toolCall") {
        const a = p.arguments ?? {};
        this.items.push({ kind: "move", name: p.name || "move", text: oneLine(a.summary ?? a.command ?? a.description ?? a.path ?? a.file_path ?? a.query ?? "", 160) });
      } else if (role === "toolResult" && e.message.isError && p.type === "text") this.items.push({ kind: "miss", text: oneLine(p.text, 160) });
    }
  }
}

"""Prints agent provider quotas as JSON: [{id, name, plan, error, windows: [{label, used, resetsAt}]}].

Tokens are read from the keychain / ~/.codex here and never leave this process. Nothing is
refreshed: each agent CLI refreshes its own token, and a refresh here would rotate it and log
the CLI out. `used` is 0..100, `resetsAt` is epoch ms.
"""
import base64, glob, json, os, subprocess, sys, time, uuid
from datetime import datetime

ENV = {k: v for k, v in os.environ.items() if k not in ("CURL_CA_BUNDLE", "SSL_CERT_FILE", "SSL_CERT_DIR")}


def keychain(service, account=None):
    args = ["security", "find-generic-password", "-s", service, "-w"] + (["-a", account] if account else [])
    r = subprocess.run(args, capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def http(url, token, headers=(), body=None):
    args = ["curl", "-s", "-m", "10", "-w", "\n%{http_code}", url, "-H", f"Authorization: Bearer {token}"]
    for h in headers:
        args += ["-H", h]
    if body is not None:
        args += ["-X", "POST", "-H", "Content-Type: application/json", "-d", json.dumps(body)]
    out = subprocess.run(args, capture_output=True, text=True, env=ENV).stdout
    text, _, code = out.rpartition("\n")
    if code != "200":
        raise RuntimeError(f"HTTP {code or 'error'}")
    return json.loads(text)


def iso_ms(s):
    return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() * 1000) if s else None


def window(label, used, resets, span=None):
    return {"label": label, "used": round(float(used)), "resetsAt": resets, "span": span}


def claude():
    # Exact entry names only, never a keychain listing. Claude Code suffixes the name per config dir
    # ("Claude Code-credentials-<hash>"); list yours in quota.local.json: {"claude": ["..."]}.
    try:
        extra = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "quota.local.json"))).get("claude", [])
    except (OSError, ValueError):
        extra = []
    creds = []
    for svc in ["Claude Code-credentials", *extra]:
        raw = keychain(svc)
        if raw:
            try:
                creds.append(json.loads(raw)["claudeAiOauth"])
            except Exception:
                pass
    if not creds:
        raise RuntimeError("not signed in")
    fresh = [c for c in creds if c.get("expiresAt", 0) > time.time() * 1000]
    if not fresh:
        raise RuntimeError("token expired - open Claude Code")
    c = max(fresh, key=lambda c: c["expiresAt"])
    d = http("https://api.anthropic.com/api/oauth/usage", c["accessToken"], ["anthropic-beta: oauth-2025-04-20"])
    spans = {"session": 5 * 3600, "weekly": 7 * 86400}
    names = {"session": "5-hour", "weekly_all": "Weekly"}
    wins = []
    for lim in d.get("limits") or []:
        model = (((lim.get("scope") or {}).get("model") or {}).get("display_name"))
        label = names.get(lim.get("kind")) or (f"Weekly \u00b7 {model}" if model else lim.get("kind", "?").replace("_", " ").title())
        wins.append(window(label, lim.get("percent_precise", lim.get("percent", 0)), iso_ms(lim.get("resets_at")), spans.get(lim.get("group"))))
    if not wins:
        wins = [window(lbl, d[k]["utilization"], iso_ms(d[k].get("resets_at")), span)
                for k, lbl, span in (("five_hour", "5-hour", 5 * 3600), ("seven_day", "Weekly", 7 * 86400)) if d.get(k)]
    return {"plan": (c.get("subscriptionType") or "").upper(), "windows": wins}


def codex_homes():
    """Each Codex login is a folder with an auth.json: ~/.codex, plus ~/.codex-<name> made with
    `CODEX_HOME=~/.codex-<name> codex login`. Ids: "codex" and "codex-<name>"."""
    homes = {}
    for auth in sorted(glob.glob(os.path.expanduser("~/.codex*/auth.json"))):
        name = os.path.basename(os.path.dirname(auth))
        homes["codex" if name == ".codex" else "codex-" + name.removeprefix(".codex").lstrip("-_.")] = auth
    return homes


def codex_auth(auth_file):
    tokens = json.load(open(auth_file))["tokens"]
    return tokens["access_token"], [f"ChatGPT-Account-Id: {tokens.get('account_id') or ''}"]


def codex_windows(rate_limit, prefix=""):
    wins = []
    for w in ((rate_limit or {}).get("primary_window"), (rate_limit or {}).get("secondary_window")):
        if w:
            secs = w.get("limit_window_seconds") or 0
            span = "Weekly" if secs == 7 * 86400 else f"{secs // 86400}-day" if secs >= 86400 else f"{max(1, secs // 3600)}-hour"
            wins.append(window(prefix + span, w["used_percent"], w["reset_at"] * 1000, secs or None))
    return wins


def codex(auth_file):
    token, headers = codex_auth(auth_file)
    d = http("https://chatgpt.com/backend-api/wham/usage", token, headers)
    wins = codex_windows(d.get("rate_limit"))
    for extra in d.get("additional_rate_limits") or []:
        wins += codex_windows(extra.get("rate_limit"), f"{extra.get('limit_name') or 'Extra'} \u00b7 ")
    sc = (d.get("spend_control") or {}).get("individual_limit")
    if sc:
        wins.append(window("Credits", sc["used_percent"], sc["reset_at"] * 1000))
    resets = (d.get("rate_limit_reset_credits") or {}).get("available_count")
    return {"plan": (d.get("plan_type") or "").upper(), "windows": wins, "resets": resets, "email": d.get("email")}


def agy():
    raw = keychain("gemini", "antigravity")
    if not raw:
        raise RuntimeError("not signed in")
    tok = json.loads(base64.b64decode(raw.removeprefix("go-keyring-base64:")))["token"]["access_token"]
    host = "https://daily-cloudcode-pa.googleapis.com/v1internal"
    ua = ["User-Agent: antigravity"]
    load = http(f"{host}:loadCodeAssist", tok, ua, {"metadata": {"ideType": "ANTIGRAVITY", "pluginType": "GEMINI"}})
    proj = load.get("cloudaicompanionProject")
    proj = proj.get("id") if isinstance(proj, dict) else proj
    models = http(f"{host}:fetchAvailableModels", tok, ua, {"project": proj or ""}).get("models", {})
    pools = {}
    for mid, m in models.items():
        q = m.get("quotaInfo") or {}
        if "remainingFraction" not in q or mid.startswith("tab_"):
            continue
        pool = "Claude" if mid.startswith("claude") else "Gemini"
        used = (1 - float(q["remainingFraction"])) * 100
        reset = iso_ms(q.get("resetTime"))
        if pool not in pools or used > pools[pool]["used"]:
            pools[pool] = {"used": used, "resetsAt": reset}
    wins = [window(k, v["used"], v["resetsAt"]) for k, v in sorted(pools.items(), key=lambda kv: kv[0] != "Gemini")]
    paid = (load.get("paidTier") or {}).get("name")
    plan = paid.removeprefix("Google AI ") if paid else ((load.get("currentTier") or {}).get("id") or "").replace("-tier", "")
    return {"plan": plan.upper(), "windows": wins}


if sys.argv[1:2] == ["--consume"]:
    auth_file = codex_homes().get((sys.argv[2:3] or [""])[0])
    if not auth_file:
        print(json.dumps({"ok": False, "error": "only Codex has quota resets"}))
        sys.exit(0)
    try:
        token, headers = codex_auth(auth_file)
        r = http("https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume", token, headers,
                 {"redeem_request_id": str(uuid.uuid4())})
        print(json.dumps({"ok": True, "result": r}))
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}))
    sys.exit(0)

out = []
only = set(sys.argv[1:])
providers = [("claude", "Claude", claude)]
providers += [(cid, "Codex", (lambda f: lambda: codex(f))(f)) for cid, f in codex_homes().items()]
providers += [("agy", "Antigravity", agy)]
for pid, name, fn in providers:
    if only and pid not in only:
        continue
    try:
        out.append({"id": pid, "name": name, "error": None, **fn()})
    except FileNotFoundError:
        continue
    except Exception as e:
        out.append({"id": pid, "name": name, "error": str(e), "plan": "", "windows": []})
print(json.dumps(out))

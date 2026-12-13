#!/bin/bash
# 检查本机 /Applications 与云端软件清单的差异（只读，不安装任何东西）
# 用法：curl -fsSL https://0515364.xyz/check.sh | bash
set -u

BASE="${APPS_BASE:-https://8004-agrgtoy6ce2hxecbbxubsknsay.instabox.tech}"
TMP=$(mktemp -d 2>/dev/null || mktemp -d -t appscheck)
trap 'rm -rf "$TMP"' EXIT

if ! curl -fsSL --max-time 25 "$BASE/apps.json" -o "$TMP/apps.json"; then
  echo "✗ 下载清单失败，请检查网络或换个地址（APPS_BASE=… 可自定义）"
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "✗ 需要 python3（装了 Xcode 命令行工具或系统自带即可）"
  exit 1
fi

python3 - "$TMP/apps.json" <<'PY'
import json, os, sys, glob, subprocess

data = json.load(open(sys.argv[1], encoding="utf-8"))
remote = data.get("apps", [])


def read_app(path):
    plist = os.path.join(path, "Contents", "Info.plist")
    if not os.path.isfile(plist):
        return None
    try:
        out = subprocess.run(["plutil", "-convert", "json", "-o", "-", plist],
                             capture_output=True, text=True, timeout=10)
        if out.returncode != 0:
            return None
        j = json.loads(out.stdout)
        return {"bundle": j.get("CFBundleIdentifier", ""),
                "version": j.get("CFBundleShortVersionString", "") or j.get("CFBundleVersion", "")}
    except Exception:
        return None


local = {}
for p in glob.glob("/Applications/*.app"):
    if os.path.islink(p) or not os.path.isdir(p):
        continue
    info = read_app(p)
    if not info:
        continue
    info["path"] = p
    info["name"] = os.path.basename(p)[:-4]
    if info["bundle"]:
        local[info["bundle"]] = info
    local.setdefault("name:" + info["name"], info)


def vnum(s):
    import re
    m = re.search(r"\d+(\.\d+)*", s or "")
    return m.group(0) if m else ""


def vcmp(a, b):
    x = [int(n) for n in (vnum(a).split(".") or [0]) if n != ""]
    y = [int(n) for n in (vnum(b).split(".") or [0]) if n != ""]
    for i in range(max(len(x), len(y))):
        d = (x[i] if i < len(x) else 0) - (y[i] if i < len(y) else 0)
        if d:
            return 1 if d > 0 else -1
    return 0


missing, upgrade, same, extra = [], [], [], []
for a in remote:
    hit = local.get(a.get("bundle_id") or "") or local.get("name:" + a["name"])
    if not hit:
        missing.append(a)
        continue
    ins = a.get("install") or {}
    if ins.get("tag") and vcmp(ins["tag"], hit["version"]) > 0:
        upgrade.append((a, hit["version"], ins["tag"]))
    else:
        same.append(a)

for k, v in local.items():
    if k.startswith("name:"):
        continue
    if not any((a.get("bundle_id") or "") == k for a in remote):
        extra.append(v)

print(f"\n本机 /Applications 应用：{len([k for k in local if not k.startswith('name:')])} 个")
print(f"清单收录：{len(remote)} 个（快照日期 {data.get('updated')}）\n")

if missing:
    print(f"● 本机未安装 {len(missing)} 个（清单里有）：")
    for a in missing:
        ins = a.get("install") or {}
        cmd = ins.get("cmd") or ins.get("url") or a.get("url") or "见官网"
        print(f"  - {a['name']} v{a['version']}  [{a.get('source_kind')}]")
        print(f"    {cmd}")
else:
    print("● 清单里的应用本机都有。")

if upgrade:
    print(f"\n● 本机版本落后、可升级 {len(upgrade)} 个：")
    for a, mine, latest in upgrade:
        ins = a.get("install") or {}
        print(f"  - {a['name']}：本机 v{mine} → 官方 {latest}")
        print(f"    {ins.get('url') or a.get('url') or ''}")
else:
    print("\n● 没有检测到需要升级的应用（依据清单记录的版本号）。")

try:
    import shutil
    if shutil.which("mas"):
        o = subprocess.run(["mas", "outdated"], capture_output=True, text=True, timeout=20)
        if o.returncode == 0 and o.stdout.strip():
            print("\n● App Store 侧有更新（mas outdated）：")
            print(o.stdout.strip())
except Exception:
    pass

if extra:
    print(f"\n● 本机装了但清单没收录 {len(extra)} 个（可让同步脚本补录）：")
    for e in extra:
        print(f"  - {e['name']} v{e['version']}  ({e['bundle']})")

print("\n提示：本脚本只读取 Info.plist 做比对，不下载、不安装任何文件。")
PY

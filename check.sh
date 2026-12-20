#!/bin/bash
# 检查本机 /Applications 与云端软件清单的差异，并可在终端按编号直接安装
# 用法：curl -fsSL https://apps.0515364.xyz/check.sh | bash
# 也可预选编号跳过交互： curl -fsSL .../check.sh | bash -s -- 2 5
# 只看不装：DO_CHECK_ONLY=1 bash check.sh
set -u

BASE="${APPS_BASE:-https://8004-agrgtoy6ce2hxecbbxubsknsay.instabox.tech}"
TMP=$(mktemp -d 2>/dev/null || mktemp -d -t appscheck)
trap 'rm -rf "$TMP"' EXIT
DRY="${DRY:-0}"

if ! curl -fsSL --max-time 25 "$BASE/apps.json" -o "$TMP/apps.json"; then
  echo "主站清单拿不到，改用 GitHub 备份清单…"
  if ! curl -fsSL --max-time 25 "https://raw.githubusercontent.com/bb1026/web/main/json/apps.json" -o "$TMP/apps.json"; then
    echo "✗ 下载清单失败，请检查网络或换地址（APPS_BASE=… 可自定义）"
    exit 1
  fi
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "✗ 需要 python3（装 Xcode 命令行工具即可）"
  exit 1
fi

python3 - "$TMP/apps.json" "$TMP/plan.tsv" <<'PY'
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


plans = []          # (kind, app, detail, local_path)
missing, upgrade, extra = [], [], []
for a in remote:
    hit = local.get(a.get("bundle_id") or "") or local.get("name:" + a["name"])
    if not hit:
        missing.append(a)
        plans.append(("未安装", a, f"v{a['version']}", ""))
        continue
    ins = a.get("install") or {}
    if ins.get("tag") and vcmp(ins["tag"], hit["version"]) > 0:
        upgrade.append((a, hit["version"], ins["tag"]))
        plans.append(("可升级", a, f"v{hit['version']} → {ins['tag']}", hit["path"]))

for k, v in local.items():
    if k.startswith("name:"):
        continue
    if not any((a.get("bundle_id") or "") == k for a in remote):
        extra.append(v)

print(f"\n本机 /Applications：{len([k for k in local if not k.startswith('name:')])} 个应用　"
      f"清单收录：{len(remote)} 个（快照 {data.get('updated')}）")

if missing:
    print(f"\n● 本机未安装 {len(missing)} 个")
else:
    print("\n● 清单里的应用本机都有")
if upgrade:
    print(f"● 可升级 {len(upgrade)} 个")

if extra:
    print(f"\n● 装了但清单没收录 {len(extra)} 个：")
    for e in extra:
        print(f"  - {e['name']} v{e['version']}")

with open(sys.argv[2], "w", encoding="utf-8") as f:
    for i, (kind, a, detail, path) in enumerate(plans, 1):
        ins = a.get("install") or {}
        f.write("\t".join([
            str(i), a["name"], kind, detail, a.get("source_kind", ""),
            ins.get("mode", "page"), ins.get("url") or a.get("url") or "",
            ins.get("open_url") or a.get("url") or "",
            str(a.get("mas_id") or ""), path, (a.get("note") or "").replace("\t", " "),
        ]) + "\n")
PY

PLAN="$TMP/plan.tsv"
if [ ! -s "$PLAN" ]; then
  echo ""; echo "✓ 全部已是最新，没有需要安装或升级的应用。"
  exit 0
fi

echo ""
echo "┌ 编号列表（输入编号即可安装）"
while IFS=$'\t' read -r idx name kind detail src mode url openurl mas path note; do
  if [ "$kind" = "未安装" ]; then mark="○"; else mark="↑"; fi
  printf " %2s) %s %-22s %-16s [%s]\n" "$idx" "$mark" "$name" "$detail" "$src"
done < "$PLAN"
echo "└ ○ 未安装　↑ 可升级"

if [ "${DO_CHECK_ONLY:-0}" = "1" ]; then
  echo ""
  echo "（仅检测模式，未安装任何应用）"
  exit 0
fi

# ---------- 选择编号 ----------
sel=""
case "${1:-}" in
  "") ;;
  q|Q) echo "已退出。"; exit 0 ;;
  *) sel="$*" ;;
esac

if [ -z "$sel" ]; then
  # 兼容 curl | bash：从终端而不是管道读取输入
  if [ -r /dev/tty ] && ( : </dev/tty ) 2>/dev/null; then
    exec 3</dev/tty
    printf "\n输入编号（空格/逗号分隔，支持 1-3 或 all；q 退出）: "
    read -r -u 3 sel || sel=""
  else
    echo ""
    echo "（当前没有可交互的终端，未执行安装。可改用：... | bash -s -- 1 3）"
    exit 0
  fi
fi

case "$sel" in
  ""|q|Q) echo "未选择，退出。"; exit 0 ;;
esac

MAX=$(wc -l < "$PLAN" | tr -d ' ')
if [ "$sel" = "all" ]; then sel="1-$MAX"; fi
sel=$(echo "$sel" | tr ',' ' ')

expand() {
  local out="" tok lo hi i
  for tok in $1; do
    case "$tok" in
      *-*)
        lo=${tok%-*}; hi=${tok#*-}
        if [[ "$lo" =~ ^[0-9]+$ && "$hi" =~ ^[0-9]+$ ]]; then
          for i in $(seq "$lo" "$hi"); do out="$out $i"; done
        fi
        ;;
      *)
        [[ "$tok" =~ ^[0-9]+$ ]] && out="$out $tok"
        ;;
    esac
  done
  echo "$out"
}

PICKS=$(expand "$sel")
[ -z "$PICKS" ] && { echo "没有有效的编号，退出。"; exit 0; }

# ---------- 安装 ----------
install_one() {
  local name="$1" kind="$2" mode="$3" url="$4" openurl="$5" mas="$6" dest="$7" note="$8" src="$9"
  printf '\n▶ %s（%s）\n' "$name" "$kind"
  case "$mode" in
    appstore)
      if command -v mas >/dev/null 2>&1; then
        if [ "$DRY" = "1" ]; then echo "[dry] mas install $mas"; return 0; fi
        mas install "$mas" && { echo "✓ 已通过 App Store 安装"; return 0; }
        echo "! mas 安装失败，改为打开发行页"
      fi
      if [ "$DRY" = "1" ]; then echo "[dry] open $openurl"; return 0; fi
      open "$openurl"
      echo "→ 已在 App Store 打开发行页，点「获取 / 安装」即可"
      return 0
      ;;
  esac

  local file="$TMP/pkg"
  case "$url" in
    *.zip) file="$TMP/pkg.zip" ;;
    *.dmg) file="$TMP/pkg.dmg" ;;
    *.tar.gz|*.tgz) file="$TMP/pkg.tgz" ;;
  esac
  if [ -z "$url" ] || [ "$mode" = "page" ]; then
    if [ "$DRY" = "1" ]; then echo "[dry] open $openurl"; return 0; fi
    open "$openurl"
    echo "→ 已打开官方下载页（该应用没有可直链的安装包）"
    return 0
  fi

  if [ "$DRY" = "1" ]; then
    echo "[dry] curl -L \"$url\" -o $file"
    echo "[dry] 安装到 ${dest:-/Applications/<包内同名>.app}"
    return 0
  fi

  echo "↓ 下载安装包…"
  if ! curl -fL --progress-bar --max-time 600 "$url" -o "$file"; then
    echo "✗ 下载失败，可手动访问 $openurl"
    return 1
  fi

  local srcdir="$TMP/src" app=""
  mkdir -p "$srcdir"
  case "$file" in
    *.dmg)
      local mnt="$TMP/mnt"
      hdiutil attach "$file" -nobrowse -quiet -mountpoint "$mnt" || { echo "✗ 挂载 dmg 失败"; return 1; }
      app=$(find "$mnt" -maxdepth 3 -name "*.app" -type d | head -1)
      ;;
    *.zip)
      ditto -x -k "$file" "$srcdir" || { echo "✗ 解压失败"; return 1; }
      app=$(find "$srcdir" -maxdepth 3 -name "*.app" -type d | head -1)
      ;;
    *.tgz)
      tar -xzf "$file" -C "$srcdir" || { echo "✗ 解压失败"; return 1; }
      app=$(find "$srcdir" -maxdepth 3 -name "*.app" -type d | head -1)
      ;;
    *)
      echo "✗ 未知安装包格式：$file，请手动处理"
      rm -f "$file"; return 1
      ;;
  esac

  if [ -z "$app" ]; then
    echo "✗ 安装包里没找到 .app"
    [ -d "${mnt:-}" ] && hdiutil detach "$mnt" -quiet 2>/dev/null
    return 1
  fi

  local target="${dest:-/Applications/$(basename "$app")}"
  local backup=""
  if [ -e "$target" ]; then
    backup="$TMP/backup.app"
    mv "$target" "$backup" || { echo "✗ 无法替换 $target"; return 1; }
  fi
  if ditto "$app" "$target"; then
    if [ "$src" = "GitHub" ]; then xattr -dr com.apple.quarantine "$target" 2>/dev/null || true; fi
    [ -n "$backup" ] && rm -rf "$backup"
    echo "✓ 已安装到 $target"
  else
    echo "✗ 复制失败"
    [ -n "$backup" ] && mv "$backup" "$target"
    [ -d "${mnt:-}" ] && hdiutil detach "$mnt" -quiet 2>/dev/null
    return 1
  fi

  [ -d "${mnt:-}" ] && hdiutil detach "$mnt" -quiet 2>/dev/null
  if [ "$kind" = "未安装" ]; then open "$target" 2>/dev/null || true; fi
  return 0
}

for n in $PICKS; do
  line=$(awk -F'\t' -v n="$n" '$1==n' "$PLAN")
  [ -z "$line" ] && { echo "跳过无效编号 $n"; continue; }
  IFS=$'\t' read -r idx name kind detail src mode url openurl mas dest note <<< "$line"
  install_one "$name" "$kind" "$mode" "$url" "$openurl" "$mas" "$dest" "$note" "$src" \
    || echo "! $name 安装未完成，可到 $openurl 手动安装"
done

echo ""; echo "完成。若桌面出现新图标或 App Store 提示安装，按提示确认即可。"
echo "提示：脚本只处理你明确选择的编号；未选中的应用不会被动下载。"

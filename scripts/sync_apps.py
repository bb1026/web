#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Mac 已安装软件清单 —— 单一数据源同步脚本

一份数据，三处产物，保证「本地清单 = 网站页面」完全一致：
  1) 仓库数据：~/Github/web/json/apps.json      （网站页面读取它渲染）
  2) 本地清单：~/Doubao/chats/2026-12-08/new-chat/已安装软件清单.md
  3) 云端备份：~/Library/CloudStorage/OneDrive-个人/软件清单备份/已安装软件清单.md

用法：
  python3 sync_apps.py            # 只扫描并生成本地文件
  python3 sync_apps.py --push     # 再提交推送到 GitHub（网站自动更新）
  python3 sync_apps.py --date 2026-12-13   # 指定「最近更新」日期（默认今天，新加坡时区）
"""

import json, os, plistlib, subprocess, sys, shutil
from datetime import datetime, timezone, timedelta

HOME = os.path.expanduser("~")
WEB = os.path.join(HOME, "Github", "web")
DATA = os.path.join(WEB, "json", "apps.json")
MD = os.path.join(HOME, "Doubao", "chats", "2026-12-08", "new-chat", "已安装软件清单.md")
BASELINE = os.path.join(HOME, "Doubao", "chats", "2026-12-08", "new-chat", "软件清单-基线.json")
ONEDRIVE = os.path.join(HOME, "Library", "CloudStorage", "OneDrive-个人", "软件清单备份", "已安装软件清单.md")
APPS_DIR = "/Applications"

CATS = ["办公与文档", "开发与 AI", "社交与娱乐", "系统工具", "浏览器与下载", "虚拟机"]

# bundle_id -> (显示名, 分类, 官方下载页, 备注)
META = {
    "com.microsoft.Word":        ("Microsoft Word", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.Excel":       ("Microsoft Excel", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.Powerpoint":  ("Microsoft PowerPoint", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.Outlook":     ("Microsoft Outlook", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.OneDrive":    ("OneDrive", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365/onedrive/download", ""),
    "com.pdfeditor.pdfeditormac":("PDFgear", "办公与文档", "https://apps.apple.com/cn/app/id6469021132", ""),
    "com.snowtale.desktop":      ("SnowTale", "办公与文档", "https://github.com/zeyu-snowtale/SnowTale/releases", "ad-hoc 签名，重装后若打不开执行 xattr -cr"),

    "com.apple.dt.Xcode":        ("Xcode", "开发与 AI", "https://apps.apple.com/cn/app/id497799835", ""),
    "com.microsoft.VSCode":      ("VS Code", "开发与 AI", "https://code.visualstudio.com/download", ""),
    "com.todesktop.241012ess7yxs0e": ("Comfy Desktop", "开发与 AI", "https://www.comfy.org/download", ""),
    "com.openai.codex":          ("ChatGPT", "开发与 AI", "https://chatgpt.com/download", ""),
    "com.bot.pc.doubao":         ("豆包", "开发与 AI", "https://www.doubao.com/download", ""),
    "com.meta.endo":             ("Muse", "开发与 AI", "", "Meta 内测原型应用，无公开下载页"),

    "com.tencent.xinWeChat":     ("微信 WeChat", "社交与娱乐", "https://mac.weixin.qq.com/", ""),
    "com.tencent.qq":            ("QQ", "社交与娱乐", "https://im.qq.com/macqq/index.shtml", ""),
    "com.bytedance.douyin.desktop": ("抖音", "社交与娱乐", "https://www.douyin.com/downloadpage/pc", ""),
    "io.github.jackotom.hongguo-drama-mac": ("红果短剧", "社交与娱乐", "https://github.com/jackotom/hongguo-drama-mac", ""),

    "com.mak5er.aircard":        ("AirCard", "系统工具", "https://github.com/Mak5er/AirCard/releases", ""),
    "com.onkesh.CloseAll":       ("CloseAll", "系统工具", "https://github.com/Alhamou/closeAll", ""),
    "com.finetuneapp.FineTune":  ("FineTune", "系统工具", "https://github.com/ronitsingh10/FineTune/releases", ""),
    "com.hegenberg.KeyboardCleanTool": ("KeyboardCleanTool", "系统工具", "https://folivora.ai/keyboardcleantool", ""),
    "org.p0deje.Maccy":          ("Maccy", "系统工具", "https://github.com/p0deje/Maccy/releases", ""),
    "com.Snipaste":              ("Snipaste", "系统工具", "https://www.snipaste.com/download.html", ""),
    "eu.exelban.Stats":          ("Stats", "系统工具", "https://github.com/exelban/stats/releases", ""),
    "com.stonerl.Thaw":          ("Thaw", "系统工具", "https://github.com/stonerl/Thaw/releases", ""),

    "com.google.Chrome":         ("Google Chrome", "浏览器与下载", "https://www.google.com/chrome/", ""),
    "com.xychr.ghostdownloader": ("Ghost Downloader", "浏览器与下载", "https://github.com/XiaoYouChR/Ghost-Downloader-3/releases", ""),
    "com.tencent.yybmac":        ("腾讯应用宝", "浏览器与下载", "https://sj.qq.com/", ""),

    "com.vmware.fusion":         ("VMware Fusion", "虚拟机", "https://www.vmware.com/products/fusion.html", ""),
    "vip.datatool.datatool":     ("DataTool", "浏览器与下载", "https://www.datatool.vip/", "视频下载工具（DataTool.vip）"),
}

LOGIN_ITEMS = "Stats、Snipaste、Thaw、豆包、FineTune"


def today_str() -> str:
    return datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d")


def size_text(size_kb: int) -> str:
    mb = size_kb / 1024.0
    if mb >= 1024:
        return f"{mb/1024:.1f} GB"
    return f"{int(round(mb))} MB"


def scan():
    out = []
    for name in sorted(os.listdir(APPS_DIR)):
        if not name.endswith(".app"):
            continue
        p = os.path.join(APPS_DIR, name)
        if os.path.islink(p) or not os.path.isdir(p):
            continue
        bid, ver = "", ""
        try:
            with open(os.path.join(p, "Contents", "Info.plist"), "rb") as f:
                d = plistlib.load(f)
            bid = d.get("CFBundleIdentifier", "")
            ver = d.get("CFBundleShortVersionString") or d.get("CFBundleVersion", "")
        except Exception:
            pass
        size_kb = int(subprocess.run(["du", "-sk", p], capture_output=True, text=True).stdout.split()[0])
        mtime = datetime.fromtimestamp(os.stat(p).st_mtime).strftime("%Y-%m-%d")
        mas = os.path.isdir(os.path.join(p, "Contents", "_MASReceipt"))
        display, cat, url, note = META.get(bid, (name[:-4], "系统工具", "", "待确认下载地址"))
        out.append({
            "id": bid or name[:-4],
            "name": display,
            "bundle_id": bid,
            "version": ver,
            "size_kb": size_kb,
            "size": size_text(size_kb),
            "installed": mtime,
            "source": "App Store" if mas else "官网/第三方",
            "category": cat,
            "url": url,
            "note": note,
        })
    return out


def store_links(apps):
    """为 App Store 应用补 App Store 链接（带缓存，查不到就留空）"""
    for a in apps:
        a.pop("store_url", None) if a.get("source") != "App Store" else None
    mas = [a for a in apps if a["source"] == "App Store" and a["bundle_id"]]
    for a in mas:
        if a["bundle_id"] == "com.pdfeditor.pdfeditormac":
            a["url"] = "https://apps.apple.com/cn/app/id6469021132"
        elif a["bundle_id"] == "com.apple.dt.Xcode":
            a["url"] = "https://apps.apple.com/cn/app/id497799835"
    return apps


def load_old():
    if os.path.exists(DATA):
        with open(DATA, encoding="utf-8") as f:
            return json.load(f)
    # 首次运行：从旧基线继承 first_seen
    if os.path.exists(BASELINE):
        with open(BASELINE, encoding="utf-8") as f:
            b = json.load(f)
        return {"apps": [{"id": x.get("bundle_id") or x.get("name"), "first_seen": x.get("first_seen")} for x in b.get("apps", [])],
                "changes": [], "removed": []}
    return {"apps": [], "changes": [], "removed": []}


def main():
    date = today_str()
    push = "--push" in sys.argv
    if "--date" in sys.argv:
        date = sys.argv[sys.argv.index("--date") + 1]

    old = load_old()
    old_map = {}
    for x in old.get("apps", []):
        old_map[x.get("id") or x.get("bundle_id") or x.get("name")] = x

    apps = scan()
    store_links(apps)

    changes = old.get("changes", [])[:]
    removed = old.get("removed", [])
    removed_names = {r["name"] for r in removed}

    for a in apps:
        prev = old_map.get(a["id"])
        a["first_seen"] = (prev or {}).get("first_seen") or date
        if prev is None and a["name"] not in removed_names:
            changes.append({"date": date, "name": a["name"], "version": a["version"],
                            "size": a["size"], "source": a["source"], "url": a["url"]})

    # 补全历史变更记录里缺失的下载链接（例如新装当天还没查到官网）
    by_name = {a["name"]: a for a in apps}
    for x in changes:
        a = by_name.get(x.get("name"))
        if a and not x.get("url") and a.get("url"):
            x["url"] = a["url"]
            x["size"] = a.get("size") or x.get("size")
            x["version"] = a.get("version") or x.get("version")

    current_ids = {a["id"] for a in apps}
    for k, x in old_map.items():
        if k not in current_ids:
            name = x.get("name") or k
            if name not in removed_names:
                removed.append({"date": date, "name": name, "version": x.get("version", "—")})

    total_kb = sum(a["size_kb"] for a in apps)
    data = {
        "updated": date,
        "device": "MacBook Pro（Apple Silicon，macOS）",
        "login_items": LOGIN_ITEMS,
        "totals": {"count": len(apps), "size": size_text(total_kb),
                   "mas": sum(1 for a in apps if a["source"] == "App Store")},
        "apps": apps,
        "changes": changes,
        "removed": removed,
    }

    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)

    write_md(data)
    write_baseline(data)
    sync_onedrive()
    push_server(data)
    if push:
        git_push(date)
    print(f"完成：{len(apps)} 个应用，分类写盘，日期 {date}")


def write_md(d):
    val = {}
    for c in CATS:
        items = [a for a in d["apps"] if a["category"] == c]
        items.sort(key=lambda x: -x["size_kb"])
        val[c] = sum(a["size_kb"] for a in items)
    L = []
    L.append("# Mac 已安装软件清单\n")
    L.append(f"> 最近更新：{d['updated']}　设备：{d['device']}")
    L.append("> 统计范围：`/Applications` 顶层应用，Safari 与系统自带应用（`/System/Applications`）不计入。")
    L.append("> 这份清单是唯一数据源：同一份数据同时生成本地 md、网站镜像与云电脑页面 " + SERVER_PAGE + "\n")
    L.append("## 概览\n")
    L.append("| 指标 | 数值 |")
    L.append("| --- | --- |")
    L.append(f"| 自行安装的应用 | {d['totals']['count']} 个 |")
    L.append(f"| 占用空间 | 约 {size_text(sum(a['size_kb'] for a in d['apps']))} |")
    L.append(f"| App Store 来源 | {d['totals']['mas']} 个（" + "、".join(a['name'] for a in d['apps'] if a['source'] == 'App Store') + "） |")
    L.append(f"| 官网 / 第三方来源 | {d['totals']['count'] - d['totals']['mas']} 个 |")
    L.append(f"| 开机登录项 | {d['login_items']} |")
    L.append("\n---\n")
    for c in CATS:
        items = [a for a in d["apps"] if a["category"] == c]
        items.sort(key=lambda x: -x["size_kb"])
        L.append(f"## {c}（约 {size_text(val[c])}）\n")
        L.append("| 应用 | 版本 | 体积 | 安装日期 | 来源 | 下载链接 |")
        L.append("| --- | --- | --- | --- | --- | --- |")
        for a in items:
            link = a["url"] or (a["note"] or "待确认")
            L.append(f"| {a['name']} | {a['version']} | {a['size']} | {a['installed']} | {a['source']} | {link} |")
        L.append("")
    L.append("---\n")
    L.append("## 安装变更记录\n")
    L.append("> 由「软件清单同步」脚本自动追加；基线概念已合并进 `json/apps.json`，两边数据同源。\n")
    L.append("| 日期 | 应用 | 版本 | 体积 | 来源 | 下载链接 |")
    L.append("| --- | --- | --- | --- | --- | --- |")
    for x in d["changes"]:
        L.append(f"| {x['date']} | {x['name']} | {x['version']} | {x['size']} | {x['source']} | {x['url'] or '待确认'} |")
    L.append("\n## 卸载记录\n")
    if d["removed"]:
        L.append("| 日期 | 应用 | 原版本 |")
        L.append("| --- | --- | --- |")
        for x in d["removed"]:
            L.append(f"| {x['date']} | {x['name']} | {x['version']} |")
    else:
        L.append("_暂无卸载记录_")
    L.append("\n## 备注\n")
    L.append("- `Safari.app` 只是指向系统 Cryptex 目录的别名，未计入；`豆包浏览器.app` 是指向「豆包」的 Mac 别名文件，不算独立应用。")
    L.append("- 体积按 `du -sk` 统计，含应用内资源；安装日期取应用包体更新时间。")
    L.append("- App Store 应用带 `_MASReceipt` 收据，链接为 App Store 商品页；其余为官网或 GitHub Release。")
    L.append("- 同步方式：`python3 ~/Github/web/scripts/sync_apps.py --push`，一条命令刷新 md、云电脑页面、OneDrive 备份并推送 GitHub。")
    os.makedirs(os.path.dirname(MD), exist_ok=True)
    with open(MD, "w", encoding="utf-8") as f:
        f.write("\n".join(L) + "\n")


def write_baseline(d):
    """基线 JSON 与网站数据同源，供巡检脚本比对用"""
    apps = [{"name": a["name"], "bundle_id": a["bundle_id"], "version": a["version"],
             "size_kb": a["size_kb"], "first_seen": a["first_seen"]} for a in d["apps"]]
    with open(BASELINE, "w", encoding="utf-8") as f:
        json.dump({"updated": d["updated"], "source": "json/apps.json", "apps": apps}, f,
                  ensure_ascii=False, indent=1)


def sync_onedrive():
    try:
        os.makedirs(os.path.dirname(ONEDRIVE), exist_ok=True)
        shutil.copy2(MD, ONEDRIVE)
        if os.path.exists(ONEDRIVE):
            print(f"OneDrive 备份已覆盖：{ONEDRIVE}（{os.path.getsize(ONEDRIVE)} 字节）")
    except Exception as e:
        print(f"！OneDrive 备份失败：{e}")


SERVER_MACHINE = "m_agrgtoy6ce2hxecbbxubsknsay"
SERVER_API = "https://api.instabox.sh/v1/machines/" + SERVER_MACHINE + "/exec"
SERVER_DIR = "/data/apps"
SERVER_PAGE = "https://8004-agrgtoy6ce2hxecbbxubsknsay.instabox.tech"
KEY_FILE = os.path.expanduser("~/.config/doubao/instabox.key")


def push_server(d):
    """把页面与数据同步到云电脑（instabox），保证两边数据完全一致"""
    import urllib.request, urllib.error
    if not os.path.exists(KEY_FILE):
        print(f"！未找到 API Key（{KEY_FILE}），跳过云电脑同步")
        return
    key = open(KEY_FILE).read().strip()
    def run(cmd, stdin_text=""):
        body = json.dumps({"cmd": cmd, "stdin": stdin_text, "timeoutSeconds": 120}).encode()
        req = urllib.request.Request(SERVER_API, data=body, method="POST",
                                     headers={"Authorization": "Bearer " + key,
                                              "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=150) as r:
            res = json.loads(r.read().decode())
        if res.get("exitCode") not in (0, None):
            raise RuntimeError((res.get("stderr") or "")[:300])
        return res

    try:
        run(f"mkdir -p {SERVER_DIR}")
        page = open(os.path.join(WEB, "pages", "apps.html"), encoding="utf-8").read()
        run(f"cat > {SERVER_DIR}/index.html.tmp && mv {SERVER_DIR}/index.html.tmp {SERVER_DIR}/index.html", page)
        run(f"cat > {SERVER_DIR}/apps.json.tmp && mv {SERVER_DIR}/apps.json.tmp {SERVER_DIR}/apps.json",
            json.dumps(d, ensure_ascii=False, indent=1))
        # 确保服务已启动（idempotent）
        run("systemctl is-active --quiet muse-apps || (systemctl daemon-reload; systemctl enable --now muse-apps)")
        print(f"云电脑已同步：{SERVER_PAGE}（{d['updated']}，{len(d['apps'])} 个应用）")
    except Exception as e:
        print(f"！云电脑同步失败：{e}")


def git_push(date):
    def run(*a):
        return subprocess.run(a, cwd=WEB, capture_output=True, text=True)
    run("git", "add", "json/apps.json", "pages/apps.html", "scripts/sync_apps.py", "index.html", "sitemap.xml")
    st = run("git", "status", "--porcelain")
    if not st.stdout.strip():
        print("无改动，跳过提交")
        return
    run("git", "commit", "-m", f"软件清单同步 {date}")
    r = run("git", "push", "origin", "HEAD:main")
    print("git push:", (r.stdout + r.stderr).strip()[-300:])


if __name__ == "__main__":
    main()

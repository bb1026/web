#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Mac 已安装软件清单 —— 单一数据源同步脚本

一份数据，四处产物，保证「本地清单 = 云电脑页面 = OneDrive = GitHub 镜像」完全一致：
  1) 仓库数据：~/Github/web/json/apps.json      （网站/云电脑页面读取它渲染）
  2) 本地清单：~/Doubao/chats/2026-12-08/new-chat/已安装软件清单.md
  3) 云端备份：~/Library/CloudStorage/OneDrive-个人/软件清单备份/已安装软件清单.md
  4) 云电脑页面：https://8004-agrgtoy6ce2hxecbbxubsknsay.instabox.tech （/data/apps）

用法：
  python3 sync_apps.py            # 扫描 → 生成本地文件 → 同步云电脑
  python3 sync_apps.py --push     # 再提交推送到 GitHub 镜像
  python3 sync_apps.py --date 2026-12-13   # 指定「最近更新」日期（默认今天，新加坡时区）
  python3 sync_apps.py --fast     # 跳过 GitHub 最新版本探测（沿用缓存）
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

SERVER_MACHINE = "m_agrgtoy6ce2hxecbbxubsknsay"
SERVER_API = "https://api.instabox.sh/v1/machines/" + SERVER_MACHINE + "/exec"
SERVER_DIR = "/data/apps"
SERVER_PAGE = "https://8004-agrgtoy6ce2hxecbbxubsknsay.instabox.tech"
KEY_FILE = os.path.expanduser("~/.config/doubao/instabox.key")

CATS = ["办公与文档", "开发与 AI", "社交与娱乐", "系统工具", "浏览器与下载", "虚拟机"]
LOGIN_ITEMS = "Stats、Snipaste、Thaw、豆包、FineTune"

# bundle_id -> (显示名, 分类, 官方网站, 备注)
META = {
    "com.microsoft.Word":        ("Microsoft Word", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.Excel":       ("Microsoft Excel", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.Powerpoint":  ("Microsoft PowerPoint", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.Outlook":     ("Microsoft Outlook", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365", ""),
    "com.microsoft.OneDrive":    ("OneDrive", "办公与文档", "https://www.microsoft.com/zh-cn/microsoft-365/onedrive/download", ""),
    "com.pdfeditor.pdfeditormac":("PDFgear", "办公与文档", "https://apps.apple.com/cn/app/id6469021132", ""),
    "com.snowtale.desktop":      ("SnowTale", "系统工具", "https://github.com/zeyu-snowtale/SnowTale/releases", "ad-hoc 签名，重装后若打不开执行 xattr -cr"),

    "com.apple.dt.Xcode":        ("Xcode", "开发与 AI", "https://apps.apple.com/cn/app/id497799835", ""),
    "com.microsoft.VSCode":      ("VS Code", "开发与 AI", "https://code.visualstudio.com/download", ""),
    "com.todesktop.241012ess7yxs0e": ("Comfy Desktop", "开发与 AI", "https://www.comfy.org/download", ""),
    "com.openai.codex":          ("ChatGPT", "开发与 AI", "https://chatgpt.com/download", ""),
    "com.bot.pc.doubao":         ("豆包", "开发与 AI", "https://www.doubao.com/download", ""),
    "com.liguangming.Shadowrocket": ("Shadowrocket", "系统工具", "https://apps.apple.com/sg/app/id932747118", "iPad 版在 Mac 上运行，需 App Store 购买"),
    "com.cloudflare.1dot1dot1dot1.macos": ("Cloudflare WARP", "系统工具", "https://1.1.1.1/download", "Zero Trust 客户端，需登录团队域名"),
    "io.tailscale.ipn.macsys":  ("Tailscale", "系统工具", "https://tailscale.com/download/mac", "组虚拟局域网；需在系统设置里允许网络扩展"),
    "com.proxyman.NSProxy":      ("Proxyman", "开发与 AI", "https://proxyman.io/", "App Store 亦有；HTTPS 需装证书"),
    "org.wireshark.Wireshark":   ("Wireshark", "系统工具", "https://www.wireshark.org/download.html", "抓包需授权 BPF 权限"),
    "me.yudaotor.lyrimuse":      ("Lyrimuse", "系统工具", "https://yudaotor.github.io/lyrimuse/zh/", "开源逐字歌词，挂在桌面/菜单栏/刘海，支持 Apple Music、QQ 音乐、网易云等 30 款播放器"),
    "com.autonavi.amap":         ("高德地图", "系统工具", "https://apps.apple.com/cn/app/id461703208", "App Store 原生 Mac 版（0.6.2），导航/打车/公交地铁；同账号亦有 iPhone iPad 版"),
    "com.userscripts.macos":     ("Userscripts", "系统工具", "https://apps.apple.com/cn/app/id1463298887", "Safari 用户脚本扩展（.user.js），装完到 Safari 设置里启用"),
    "com.meta.endo":             ("Muse", "开发与 AI", "https://www.meta.com/", "Meta 内测原型应用，无公开下载页"),
    "com.dajiu.stay.pro":        ("Stay", "浏览器与下载", "https://apps.apple.com/cn/app/id1591620171", "Stay for Safari 用户脚本与广告拦截扩展的宿主 App"),

    "com.tencent.xinWeChat":     ("微信 WeChat", "社交与娱乐", "https://mac.weixin.qq.com/", ""),
    "com.tencent.qq":            ("QQ", "社交与娱乐", "https://im.qq.com/macqq/index.shtml", ""),
    "com.bytedance.douyin.desktop": ("抖音", "社交与娱乐", "https://www.douyin.com/downloadpage/pc", ""),
    "com.soda.music":            ("汽水音乐", "社交与娱乐", "https://www.qishui.com/download", "抖音音乐版，Mac 桌面客户端"),
    "io.github.jackotom.hongguo-drama-mac": ("红果短剧", "社交与娱乐", "https://github.com/jackotom/hongguo-drama/releases", ""),
    "net.whatsapp.WhatsApp":     ("WhatsApp", "社交与娱乐", "https://www.whatsapp.com/download", "App Store 亦有同一版本"),

    "com.mak5er.aircard":        ("AirCard", "系统工具", "https://github.com/Mak5er/AirCard/releases", ""),
    "com.onkesh.CloseAll":       ("CloseAll", "系统工具", "https://github.com/Alhamou/closeAll/releases", ""),
    "app.closeall.closeAll":     ("CloseAll", "系统工具", "https://github.com/Alhamou/closeAll/releases", ""),
    "com.finetuneapp.FineTune":  ("FineTune", "系统工具", "https://github.com/ronitsingh10/FineTune/releases", ""),
    "com.hegenberg.KeyboardCleanTool": ("KeyboardCleanTool", "系统工具", "https://folivora.ai/keyboardcleantool", ""),
    "org.p0deje.Maccy":          ("Maccy", "系统工具", "https://github.com/p0deje/Maccy/releases", ""),
    "com.Snipaste":              ("Snipaste", "系统工具", "https://www.snipaste.com/download.html", ""),
    "eu.exelban.Stats":          ("Stats", "系统工具", "https://github.com/exelban/stats/releases", ""),
    "com.stonerl.Thaw":          ("Thaw", "系统工具", "https://github.com/thaw-app/Thaw/releases", ""),

    "com.google.Chrome":         ("Google Chrome", "浏览器与下载", "https://www.google.com/chrome/", ""),
    "com.xychr.ghostdownloader": ("Ghost Downloader", "浏览器与下载", "https://github.com/XiaoYouChR/Ghost-Downloader-3/releases", ""),
    "com.tencent.yybmac":        ("腾讯应用宝", "浏览器与下载", "https://sj.qq.com/", ""),
    "vip.datatool.datatool":     ("DataTool", "浏览器与下载", "https://www.datatool.vip/", "视频下载工具（DataTool.vip）"),

    "com.vmware.fusion":         ("VMware Fusion", "虚拟机", "https://www.vmware.com/products/fusion.html", ""),

    "com.valvesoftware.steam":   ("Steam", "社交与娱乐", "https://store.steampowered.com/about/", "游戏平台；创意工坊壁纸需配合 Wallpaper Engine"),
    "app.wallpapermachine":      ("WallpaperMachine", "社交与娱乐", "https://github.com/MMFoundation/WallpaperMachine/releases/latest", "开源壁纸引擎，GitHub Releases 分发"),
    "xyz.0515364.scriptmac":     ("ScriptMac", "系统工具", "待确认", "本地自建小组件应用，无公开下载地址"),
    "me.nabdev.iloader":         ("iloader", "系统工具", "https://github.com/nab138/iloader/releases/latest", "开源 iOS 侧载工具（SideStore/IPA），官网 iloader.app"),
    "com.google.drivefs":        ("Google Drive", "办公与文档", "https://www.google.com/drive/download/", "随安装附带 Docs/Sheets/Slides 快捷入口"),
    "com.google.drivefs.shortcuts.docs": ("Google Docs", "办公与文档", "https://workspace.google.com/products/docs/", "Google Drive 安装时附加的快捷入口，实际用浏览器打开"),
    "com.google.drivefs.shortcuts.sheets": ("Google Sheets", "办公与文档", "https://workspace.google.com/products/sheets/", "Google Drive 安装时附加的快捷入口，实际用浏览器打开"),
    "com.google.drivefs.shortcuts.slides": ("Google Slides", "办公与文档", "https://workspace.google.com/products/slides/", "Google Drive 安装时附加的快捷入口，实际用浏览器打开"),
}

# bundle_id -> GitHub 仓库（来源标记为 GitHub，并可解析最新安装包）
GITHUB_REPO = {
    "com.mak5er.aircard": "Mak5er/AirCard",
    "com.onkesh.CloseAll": "Alhamou/closeAll",
    "app.closeall.closeAll": "Alhamou/closeAll",
    "com.finetuneapp.FineTune": "ronitsingh10/FineTune",
    "com.xychr.ghostdownloader": "XiaoYouChR/Ghost-Downloader-3",
    "io.github.jackotom.hongguo-drama-mac": "jackotom/hongguo-drama",
    "com.snowtale.desktop": "zeyu-snowtale/SnowTale",
    "com.stonerl.Thaw": "thaw-app/Thaw",
    "eu.exelban.Stats": "exelban/stats",
    "org.p0deje.Maccy": "p0deje/Maccy",
}

# bundle_id -> 官方安装包直链（已验证可下载）
DIRECT_DL = {
    "com.google.Chrome": "https://dl.google.com/chrome/mac/universal/stable/GGRO/googlechrome.dmg",
    "com.microsoft.VSCode": "https://update.code.visualstudio.com/latest/darwin-arm64/stable",
    "com.openai.codex": "https://persistent.oaistatic.com/sidekick/public/ChatGPT.dmg",
    "net.whatsapp.WhatsApp": "https://web.whatsapp.com/desktop/mac_native/release/?configuration=Release",
    "com.soda.music": "https://lf-luna-release.qishui.com/obj/luna-release/4.0.0/604844871/SodaMusic-v4.0.0-official-darwin_universal.dmg",
    "me.yudaotor.lyrimuse": "https://github.com/Yudaotor/lyrimuse/releases/download/v1.16.0/Lyrimuse-v1.16.0-macos-universal.dmg",
    "com.liguangming.Shadowrocket": ("Shadowrocket", "系统工具", "https://apps.apple.com/sg/app/id932747118", "iPad 版在 Mac 上运行，需 App Store 购买"),
    "com.cloudflare.1dot1dot1dot1.macos": ("Cloudflare WARP", "系统工具", "https://1.1.1.1/download", "Zero Trust 客户端，需登录团队域名"),
    "io.tailscale.ipn.macsys":  ("Tailscale", "系统工具", "https://tailscale.com/download/mac", "组虚拟局域网；需在系统设置里允许网络扩展"),
    "com.proxyman.NSProxy": "https://proxyman.com/release/osx/Proxyman_latest.dmg",
    "io.tailscale.ipn.macsys": "https://pkgs.tailscale.com/stable/Tailscale-latest-macos.pkg",
    "com.cloudflare.1dot1dot1dot1.macos": "https://downloads.cloudflareclient.com/v1/download/macos/ga",
    "org.wireshark.Wireshark": "https://2.na.dl.wireshark.org/osx/Wireshark%204.6.10.dmg",
}

MAS_IDS = {
    "com.pdfeditor.pdfeditormac": "6469021132",
    "com.apple.dt.Xcode": "497799835",
}

# bundle_id -> (一句话功能, [功能要点…])
DESC = {
    "com.microsoft.Word": ("写文档、排版与协作", ["富文本排版、样式与目录", "批注 / 修订 / 多人协作", "导出 PDF，兼容 docx"]),
    "com.microsoft.Excel": ("表格计算与数据分析", ["公式函数与数据透视表", "图表、条件格式与切片器", "几十万行数据汇总分析"]),
    "com.microsoft.Powerpoint": ("制作演示文稿与幻灯片", ["母版版式、动画与切换", "演示者视图与批注", "导出 PDF / 视频"]),
    "com.microsoft.Outlook": ("邮件、日历与联系人一体", ["多邮箱统一收发", "日历与会议邀请", "规则过滤与全局搜索"]),
    "com.microsoft.OneDrive": ("微软云盘，自动同步与备份", ["桌面 / 文档目录按需同步", "版本历史与回收站", "与 Office 深度联动"]),
    "com.pdfeditor.pdfeditormac": ("免费 PDF 阅读、编辑与转换", ["阅读、批注、表单填写", "PDF 转 Word / Excel / 图片", "合并、拆分、压缩、加密"]),
    "com.snowtale.desktop": ("桌面下雪特效与圣诞桌宠", ["全屏飘雪氛围动画", "桌面小宠物互动", "开源，占用极小"]),

    "com.apple.dt.Xcode": ("苹果平台开发工具链", ["Swift / Objective-C 编译调试", "模拟器与 Instruments 性能分析", "签名打包、上架 App Store"]),
    "com.microsoft.VSCode": ("轻量代码编辑器", ["多语言高亮与智能补全", "内置终端与 Git 集成", "插件市场按需扩展"]),
    "com.todesktop.241012ess7yxs0e": ("节点式 AI 图像 / 视频生成", ["ComfyUI 图形化工作流", "文生图、图生图、图生视频", "本地模型管理，数据不出本机"]),
    "com.openai.codex": ("OpenAI 官方 AI 对话客户端", ["多轮对话与联网搜索", "文件上传、图片理解", "语音输入与快捷唤起"]),
    "com.bot.pc.doubao": ("字节 AI 助手桌面端", ["问答、写作与翻译", "文档 / 图片 / PDF 解析", "划词与截图问答"]),
    "com.liguangming.Shadowrocket": ("Shadowrocket", "系统工具", "https://apps.apple.com/sg/app/id932747118", "iPad 版在 Mac 上运行，需 App Store 购买"),
    "com.cloudflare.1dot1dot1dot1.macos": ("Cloudflare WARP", "系统工具", "https://1.1.1.1/download", "Zero Trust 客户端，需登录团队域名"),
    "io.tailscale.ipn.macsys":  ("Tailscale", "系统工具", "https://tailscale.com/download/mac", "组虚拟局域网；需在系统设置里允许网络扩展"),
    "com.proxyman.NSProxy":      ("Proxyman", "开发与 AI", "https://proxyman.io/", "App Store 亦有；HTTPS 需装证书"),
    "org.wireshark.Wireshark":   ("Wireshark", "系统工具", "https://www.wireshark.org/download.html", "抓包需授权 BPF 权限"),
    "com.meta.endo": ("Meta 内测原型应用，功能未公开", ["Endo 项目实验性客户端", "无公开下载渠道"]),
    "me.yudaotor.lyrimuse": ("Mac 桌面逐字歌词", ["歌词挂在桌面、菜单栏和刘海", "支持 Apple Music、QQ 音乐、网易云等 30 款播放器", "开源免费，可切灵动岛样式"]),

    "com.tencent.xinWeChat": ("即时通讯与文件互传", ["聊天、群聊、语音视频", "文件传输助手跨设备互传", "小程序与公众号"]),
    "com.tencent.qq": ("即时通讯与群组协作", ["好友 / 群聊、文件互传", "语音视频与屏幕共享", "QQ 空间、邮箱入口"]),
    "com.bytedance.douyin.desktop": ("短视频与直播客户端", ["竖屏短视频连播", "直播与弹幕互动", "本地上传、剪辑发布"]),
    "com.liguangming.Shadowrocket": ("Shadowrocket", "系统工具", "https://apps.apple.com/sg/app/id932747118", "iPad 版在 Mac 上运行，需 App Store 购买"),
    "com.cloudflare.1dot1dot1dot1.macos": ("Cloudflare WARP", "系统工具", "https://1.1.1.1/download", "Zero Trust 客户端，需登录团队域名"),
    "io.tailscale.ipn.macsys":  ("Tailscale", "系统工具", "https://tailscale.com/download/mac", "组虚拟局域网；需在系统设置里允许网络扩展"),
    "com.liguangming.Shadowrocket": ("按规则分流的代理客户端", ["导入订阅链接或二维码，规则自动分流", "全局 / 直连 / 规则三种模式", "支持 ss / vmess 等常见协议"]),
    "com.cloudflare.1dot1dot1dot1.macos": ("零信任客户端，接入 Cloudflare 内网", ["登录团队域名后加密接入", "访问隧道暴露的私有网络设备", "可配合 Gateway 做流量审计与过滤"]),
    "io.tailscale.ipn.macsys": ("跨设备组网与远程直连", ["登录账号后自动组虚拟局域网", "直连 NAS / 云主机，无需公网 IP", "支持 Exit Node 与内网穿透"]),
    "com.proxyman.NSProxy": ("图形化 HTTP(S) 抓包调试", ["实时抓 App / 网页请求，分栏查看", "JSON 高亮、断点改包、限速模拟弱网", "手机连同一 Wi-Fi 也能抓包"]),
    "org.wireshark.Wireshark": ("底层网络协议抓包分析", ["抓 TCP / UDP / DNS / TLS 全量数据包", "着色规则与协议解析", "导出 pcap 供深入分析"]),
    "net.whatsapp.WhatsApp": ("跨平台聊天与通话", ["文字 / 语音 / 视频通话", "端到端加密，手机扫码登录", "群组、文件传输与状态"]),
    "io.github.jackotom.hongguo-drama-mac": ("短剧搜索、播放与追剧", ["三来源聚合搜索", "在线播放与剧集下载", "追剧进度记录（开源第三方）"]),

    "com.mak5er.aircard": ("自定义 iPhone 钱包卡片外观", ["替换钱包卡片的图案样式", "支持 iOS 18+，免越狱", "开源小工具"]),
    "com.onkesh.CloseAll": ("菜单栏一键退出所有应用", ["一键强制退出 Dock 里的应用", "保留访达等常驻进程", "菜单栏常驻、零打扰"]),
    "app.closeall.closeAll": ("菜单栏一键退出所有应用", ["一键强制退出 Dock 里的应用", "保留访达等常驻进程", "菜单栏常驻、零打扰"]),
    "com.finetuneapp.FineTune": ("按应用独立控制音量", ["每个应用单独调音量", "多设备音频输出与路由", "10 段均衡器，SoundSource 替代"]),
    "com.hegenberg.KeyboardCleanTool": ("锁住键盘，方便清洁", ["一键屏蔽键盘输入", "屏幕提示防误触", "解锁即恢复，无需拔线"]),
    "org.p0deje.Maccy": ("剪贴板历史管理", ["记录文本 / 图片 / 文件复制历史", "快捷搜索、回车即粘贴", "可置顶常用片段"]),
    "com.Snipaste": ("截图、贴图与标注", ["区域截图与滚动截图", "把截图贴回屏幕当参照", "箭头、文字、马赛克标注"]),
    "eu.exelban.Stats": ("菜单栏系统监控", ["CPU / 内存 / 磁盘 / 网络曲线", "温度、风扇转速、电池健康", "模块可自定义显示"]),
    "com.stonerl.Thaw": ("菜单栏图标管理（Ice 类）", ["隐藏拥挤的菜单栏图标", "分组、悬停展开", "开源，Bartender 替代"]),

    "com.google.Chrome": ("Google 浏览器", ["多标签与标签组", "账号同步书签 / 密码 / 扩展", "内置 PDF 阅读与开发者工具"]),
    "com.xychr.ghostdownloader": ("多线程下载器", ["HTTP / BT 多任务并行", "断点续传与限速", "浏览器扩展接管下载"]),
    "com.tencent.yybmac": ("安卓应用与游戏管理客户端", ["应用 / 游戏搜索下载", "连接手机管理与安装", "应用更新与卸载"]),
    "vip.datatool.datatool": ("视频下载工具", ["多站点视频解析下载", "按清晰度、字幕选择", "批量任务队列"]),

    "com.vmware.fusion": ("在 Mac 上跑 Windows / Linux 虚拟机", ["创建 Win11 ARM / Linux 虚拟机", "与 macOS 共享文件、剪贴板", "快照回滚、多系统并存"]),
}

CACHE_TTL_DAYS = 7


def today_str() -> str:
    return datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d")


def now_str() -> str:
    return datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M")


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
        out.append({"id": bid or name[:-4], "raw": name, "bundle_id": bid, "version": ver,
                    "size_kb": size_kb, "installed": mtime, "mas": mas})
    return out


def resolve_github(repo, cache, fast):
    """返回最新 Release 里适合 macOS 的安装包直链与版本"""
    key = repo
    hit = cache.get(key)
    today = datetime.now(timezone(timedelta(hours=8)))
    if hit and hit.get("checked"):
        try:
            age = (today - datetime.strptime(hit["checked"][:10], "%Y-%m-%d")).days
            if fast or age <= CACHE_TTL_DAYS:
                return hit.get("asset"), hit.get("tag")
        except Exception:
            pass
    import urllib.request
    try:
        req = urllib.request.Request(f"https://api.github.com/repos/{repo}/releases?per_page=1",
                                     headers={"Accept": "application/vnd.github+json",
                                              "User-Agent": "doubao-apps-sync"})
        with urllib.request.urlopen(req, timeout=20) as r:
            rels = json.loads(r.read().decode())
        if not rels:
            return None, None
        rel = rels[0]
        assets = rel.get("assets", [])
        def score(a):
            n = a["name"].lower()
            if any(x in n for x in ("linux", "windows", "android", ".apk", ".exe", ".msi")):
                return -10
            s = 0
            if n.endswith(".dmg"):
                s = 5
            elif n.endswith(".zip"):
                s = 3
            if "mac" in n or "darwin" in n:
                s += 1
            if "arm64" in n:
                s += 1
            return s
        best = max(assets, key=score) if assets else None
        asset = best["browser_download_url"] if best and score(best) > 0 else None
        tag = rel.get("tag_name")
        cache[key] = {"checked": today.strftime("%Y-%m-%d"), "asset": asset, "tag": tag,
                      "name": (best or {}).get("name")}
        return asset, tag
    except Exception:
        if hit:
            return hit.get("asset"), hit.get("tag")
        return None, None


def enrich(items, cache, fast):
    apps = []
    for it in items:
        display, cat, url, note = META.get(it["bundle_id"], (it["raw"][:-4], "系统工具", "", "待确认下载地址"))
        dsc, feats = DESC.get(it["bundle_id"], ("", []))
        a = dict(it)
        a.update({"name": display, "category": cat, "url": url, "note": note,
                  "desc": dsc, "features": feats,
                  "size": size_text(it["size_kb"])})
        repo = GITHUB_REPO.get(it["bundle_id"])
        a["repo"] = repo
        if it["mas"]:
            a["source_kind"] = "App Store"
            mid = MAS_IDS.get(it["bundle_id"])
            a["install"] = {"mode": "appstore", "url": url,
                            "open_url": f"macappstore://apps.apple.com/cn/app/id{mid}" if mid else url,
                            "cmd": f"mas install {mid}" if mid else ""}
        elif repo:
            a["source_kind"] = "GitHub"
            asset, tag = resolve_github(repo, cache, fast)
            a["install"] = {"mode": "dmg" if asset else "page",
                            "url": asset or f"https://github.com/{repo}/releases",
                            "open_url": f"https://github.com/{repo}/releases", "tag": tag,
                            "cmd": (f'curl -L "{asset}" -o /tmp/{display.replace(" ", "")}.dmg && open /tmp/{display.replace(" ", "")}.dmg' if asset else "")}
        else:
            a["source_kind"] = "官方网站"
            direct = DIRECT_DL.get(it["bundle_id"])
            a["install"] = {"mode": "dmg" if direct else "page", "url": direct or url,
                            "open_url": url,
                            "cmd": (f'curl -L "{direct}" -o /tmp/{display.replace(" ", "")}.dmg && open /tmp/{display.replace(" ", "")}.dmg' if direct else "")}
        try:
            a["days"] = (datetime.now() - datetime.strptime(it["installed"], "%Y-%m-%d")).days
        except Exception:
            a["days"] = None
        apps.append(a)
    total = sum(x["size_kb"] for x in apps) or 1
    for a in apps:
        a["share"] = round(a["size_kb"] * 100.0 / total, 1)
        a.pop("mas", None)
        a.pop("raw", None)
    return apps


def load_old():
    if os.path.exists(DATA):
        with open(DATA, encoding="utf-8") as f:
            return json.load(f)
    if os.path.exists(BASELINE):
        with open(BASELINE, encoding="utf-8") as f:
            b = json.load(f)
        return {"apps": [{"id": x.get("bundle_id") or x.get("name"), "first_seen": x.get("first_seen")} for x in b.get("apps", [])],
                "changes": [], "removed": []}
    return {"apps": [], "changes": [], "removed": []}


def align_code_from_live():
    """以线上代码为最新标准：线上与本地不一致时，用线上版本覆盖本地（本地留 .local.bak）。"""
    import urllib.request
    pairs = [(SERVER_PAGE.rstrip("/") + "/", os.path.join(WEB, "pages", "apps.html")),
             (SERVER_PAGE.rstrip("/") + "/check.sh", os.path.join(WEB, "check.sh"))]
    for url, local in pairs:
        try:
            with urllib.request.urlopen(url + ("?t=%d" % int(datetime.now().timestamp()) if not url.endswith("check.sh") else ""), timeout=25) as r:
                live = r.read().decode("utf-8", "ignore")
        except Exception as e:
            print(f"！读取线上 {os.path.basename(local)} 失败：{e}")
            continue
        if not live.strip():
            continue
        try:
            cur = open(local, encoding="utf-8").read()
        except Exception:
            cur = None
        if cur == live:
            continue
        if cur is not None:
            shutil.copyfile(local, local + ".local.bak")
        open(local, "w", encoding="utf-8").write(live)
        print(f"· 线上 {os.path.basename(local)} 与本地不同，已按线上版本对齐（本地旧版存为 .local.bak）")


def fetch_live_apps():
    """读取线上 apps.json：作为「已有记录」的权威底稿，本机删掉的条目也保留。"""
    import urllib.request
    try:
        url = SERVER_PAGE.rstrip("/") + "/apps.json?t=" + str(int(datetime.now().timestamp()))
        with urllib.request.urlopen(url, timeout=25) as r:
            return json.loads(r.read().decode())
    except Exception as e:
        print(f"！读取线上 apps.json 失败：{e}（将只依赖本地旧数据）")
        return None


def keep_uninstalled(apps, live, date):
    """线上已有、本机已不存在的应用：不删除，标记为已卸载继续保留。"""
    if not live:
        return 0
    have = {a.get("id") for a in apps}
    kept = 0
    for a in live.get("apps", []):
        if a.get("id") in have:
            continue
        item = dict(a)
        item["uninstalled"] = True
        item["uninstalled_date"] = item.get("uninstalled_date") or date
        base_note = (item.get("note") or "").replace("已在 %s 从本机卸载" % item["uninstalled_date"], "").strip("；; ")
        item["note"] = (base_note + "；" if base_note else "") + "已在 %s 从本机卸载" % item["uninstalled_date"]
        apps.append(item)
        kept += 1
    return kept


def fetch_overrides():
    """读取云电脑后台保存的覆盖项（公开只读接口）。"""
    import urllib.request
    try:
        url = SERVER_PAGE.rstrip("/") + "/api/overrides"
        with urllib.request.urlopen(url, timeout=20) as r:
            return json.loads(r.read().decode())
    except Exception:
        return {"items": {}}


def apply_overrides(apps, ov):
    items = (ov or {}).get("items") or {}
    hit = 0
    for a in apps:
        p = items.get(a["id"]) or items.get(a.get("bundle_id") or "") or {}
        if not p:
            continue
        hit += 1
        for f in ("name", "category", "desc", "note", "version"):
            if isinstance(p.get(f), str) and p[f].strip():
                a[f] = p[f].strip()
        if isinstance(p.get("url"), str) and p["url"].strip():
            a["url"] = p["url"].strip()
            if a.get("install", {}).get("mode") == "page":
                a["install"]["open_url"] = a["url"]
        if isinstance(p.get("features"), list) and p["features"]:
            a["features"] = p["features"]
        if p.get("install_url"):
            u = p["install_url"].strip()
            a["install"].update({"url": u,
                                 "mode": "dmg" if u.lower().endswith((".dmg", ".zip", ".tgz")) else "page",
                                 "cmd": (f'curl -L "{u}" -o /tmp/pkg.dmg && open /tmp/pkg.dmg'
                                         if u.lower().endswith(".dmg") else "")})
        if "hidden" in p:
            a["hidden"] = bool(p["hidden"])
    return hit


def main():
    date = today_str()
    push = "--push" in sys.argv
    if "--no-align" not in sys.argv:
        align_code_from_live()
    fast = "--fast" in sys.argv
    if "--date" in sys.argv:
        date = sys.argv[sys.argv.index("--date") + 1]

    old = load_old()
    cache = old.get("install_cache", {})
    old_map = {}
    for x in old.get("apps", []):
        old_map[x.get("id") or x.get("bundle_id") or x.get("name")] = x

    apps = enrich(scan(), cache, fast)
    ov = fetch_overrides()
    ov_hits = apply_overrides(apps, ov)
    live = fetch_live_apps()
    kept = keep_uninstalled(apps, live, date)
    if kept:
        print(f"· 保留 {kept} 个已从本机卸载的应用（线上记录不删除）")

    changes = old.get("changes", [])[:]
    removed = old.get("removed", [])
    removed_names = {r["name"] for r in removed}

    for a in apps:
        prev = old_map.get(a["id"])
        a["first_seen"] = (prev or {}).get("first_seen") or date
        if prev is None and a["name"] not in removed_names:
            changes.append({"date": date, "name": a["name"], "version": a["version"],
                            "size": a["size"], "source": a["source_kind"], "url": a["url"]})

    by_name = {a["name"]: a for a in apps}
    for x in changes:
        a = by_name.get(x.get("name"))
        if a:
            if not x.get("url") or x.get("url") == "待确认":
                x["url"] = a.get("url") or x.get("url")
            x["source"] = a["source_kind"]

    current_ids = {a["id"] for a in apps}
    for k, x in old_map.items():
        if k not in current_ids:
            name = x.get("name") or k
            if name not in removed_names:
                removed.append({"date": date, "name": name, "version": x.get("version", "—")})

    for a in apps:
        if a.get("uninstalled") and not a.get("hidden") and a["name"] not in removed_names:
            removed.append({"date": a.get("uninstalled_date") or date, "name": a["name"],
                            "version": a.get("version", "—")})
            removed_names.add(a["name"])

    # 线上读不到时，沿用上一次 json 里的站点文案与下载区清单，避免兜底页（pages/apps.html）丢内容
    site = (ov or {}).get("site") or (old or {}).get("site") or {}
    prev_dl = (old or {}).get("downloads")

    visible = [a for a in apps if not a.get("hidden")]
    total_kb = sum(a["size_kb"] for a in visible)
    kinds = {k: sum(1 for a in visible if a["source_kind"] == k) for k in ("App Store", "GitHub", "官方网站")}
    data = {
        "updated": date,
        "updated_at": now_str(),
        "device": "MacBook Pro（Apple Silicon，macOS）",
        "login_items": LOGIN_ITEMS,
        "overrides_updated": (ov or {}).get("updated"),
        "site": site,
        "totals": {"count": len(visible), "size": size_text(total_kb),
                   "mas": kinds["App Store"], "github": kinds["GitHub"], "official": kinds["官方网站"]},
        "apps": apps,
        "changes": changes,
        "removed": removed,
        "install_cache": cache,
    }
    if prev_dl:
        data["downloads"] = prev_dl  # 下载区（Office 激活文件 / 清理工具等）不随每日扫描重建而丢失

    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)

    write_md(data)
    write_baseline(data)
    sync_onedrive()
    push_server(data)
    if push:
        git_push(date)
    print(f"完成：{len(apps)} 个应用（App Store {kinds['App Store']} / GitHub {kinds['GitHub']} / 官网 {kinds['官方网站']}），日期 {date}")


def write_md(d):
    L = []
    L.append("# Mac 已安装软件清单\n")
    L.append(f"> 最近更新：{d['updated']}　设备：{d['device']}")
    L.append("> 统计范围：`/Applications` 顶层应用，Safari 与系统自带应用（`/System/Applications`）不计入。")
    L.append("> 这份清单是唯一数据源：同一份数据同时生成本地 md、云电脑页面 " + SERVER_PAGE + "、OneDrive 备份与 GitHub 镜像。\n")
    L.append("## 概览\n")
    L.append("| 指标 | 数值 |")
    L.append("| --- | --- |")
    L.append(f"| 自行安装的应用 | {d['totals']['count']} 个 |")
    L.append(f"| 占用空间 | 约 {d['totals']['size']}（仅本机仍在的应用） |")
    _un = sum(1 for a in d['apps'] if a.get('uninstalled') and not a.get('hidden'))
    if _un:
        L.append(f"| 已卸载（仍保留记录） | {_un} 个 |")
    L.append(f"| App Store 来源 | {d['totals']['mas']} 个（" + "、".join(a['name'] for a in d['apps'] if a['source_kind'] == 'App Store') + "） |")
    L.append(f"| GitHub 来源 | {d['totals']['github']} 个（" + "、".join(a['name'] for a in d['apps'] if a['source_kind'] == 'GitHub') + "） |")
    L.append(f"| 官方网站来源 | {d['totals']['official']} 个 |")
    L.append(f"| 开机登录项 | {d['login_items']} |")
    L.append("\n---\n")
    for c in CATS:
        items = [a for a in d["apps"] if a["category"] == c and not a.get("hidden")]
        items.sort(key=lambda x: -x["size_kb"])
        cap = sum(a["size_kb"] for a in items if not a.get("uninstalled"))
        L.append(f"## {c}（约 {size_text(cap)}）\n")
        L.append("| 应用 | 功能 | 版本 | 体积 | 文件日期 | 来源 | 下载 / 安装链接 |")
        L.append("| --- | --- | --- | --- | --- | --- | --- |")
        for a in items:
            link = a["install"]["url"] or (a["note"] or "待确认")
            nm = a['name'] + ("（已卸载 %s）" % a['uninstalled_date'] if a.get("uninstalled") else "")
            L.append(f"| {nm} | {a.get('desc') or '—'} | {a['version']} | {a['size']} | {a['installed']} | {a['source_kind']} | {link} |")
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
    L.append("- 体积按 `du -sk` 统计，含应用内资源；「文件日期」是应用包体的修改时间，不等于真实安装日期，仅供参考。")
    L.append("- 来源判定：带 `_MASReceipt` 收据记 App Store；下载页为 github.com 记 GitHub；其余记官方网站。")
    L.append("- 云电脑页面上每张卡片都有「一键安装」，给出官方直链 / App Store 入口，并可复制命令到终端执行。")
    L.append("- 「功能」一列按官方介绍整理：一句话定位 + 页面点开可看 3 条功能要点。")
    L.append("- 同步方式：`python3 ~/Github/web/scripts/sync_apps.py --push`，一条命令刷新 md、云电脑页面、OneDrive 备份并推送 GitHub。")
    os.makedirs(os.path.dirname(MD), exist_ok=True)
    with open(MD, "w", encoding="utf-8") as f:
        f.write("\n".join(L) + "\n")


def write_baseline(d):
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


def push_server(d):
    import urllib.request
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

    force_code = "--force-code" in sys.argv
    state_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".deploy_state.json")
    try:
        state = json.load(open(state_file, encoding="utf-8"))
    except Exception:
        state = {}

    def md5s(text):
        import hashlib
        return hashlib.md5(text.encode("utf-8")).hexdigest()

    def remote_md5(name):
        try:
            res = run(f"md5sum {SERVER_DIR}/{name} 2>/dev/null || md5 -q {SERVER_DIR}/{name} 2>/dev/null")
            return (res.get("stdout") or "").strip().split(" ")[0] or None
        except Exception:
            return None

    def put_code(src, dst, note):
        """上传代码文件；若线上版本已被别人改过（相对上次部署的指纹），默认保留线上版本。"""
        try:
            text = open(src, encoding="utf-8").read()
        except Exception:
            return
        local = md5s(text)
        remote = remote_md5(dst)
        prev = state.get(dst)
        if remote and prev and remote != prev and remote != local and not force_code:
            run(f"cp -f {SERVER_DIR}/{dst} {SERVER_DIR}/{dst}.remote.bak 2>/dev/null || true")
            print(f"！线上 {dst} 与上次部署不同（{note}），已保留线上版本（备份 {dst}.remote.bak）；要用本地版本加 --force-code")
            return
        run(f"cat > {SERVER_DIR}/{dst}.tmp && mv {SERVER_DIR}/{dst}.tmp {SERVER_DIR}/{dst} && chmod 644 {SERVER_DIR}/{dst}",
            text)
        state[dst] = local

    try:
        run(f"mkdir -p {SERVER_DIR}")
        # 常规同步只写数据，绝不覆盖线上代码；要用本地代码显式加 --push-code
        run(f"cat > {SERVER_DIR}/apps.json.tmp && mv {SERVER_DIR}/apps.json.tmp {SERVER_DIR}/apps.json",
            json.dumps(d, ensure_ascii=False, indent=1))
        if "--push-code" in sys.argv:
            put_code(os.path.join(WEB, "pages", "apps.html"), "index.html", "公开页")
            chk = os.path.join(WEB, "check.sh")
            if os.path.exists(chk):
                put_code(chk, "check.sh", "检测脚本")
            extras = [(os.path.join(WEB, "server", "apps_server.py"), "server.py", "服务端"),
                      (os.path.join(WEB, "admin.html"), "admin.html", "后台"),
                      (os.path.join(WEB, "admin-login.html"), "admin-login.html", "登录页")]
            for src, dst, note in extras:
                if os.path.exists(src):
                    put_code(src, dst, note)
            run("python3 -m py_compile %s/server.py && (sudo -n systemctl restart muse-apps 2>/dev/null || systemctl restart muse-apps)" % SERVER_DIR)
            run("systemctl is-active --quiet muse-apps || (sudo -n systemctl daemon-reload; sudo -n systemctl enable --now muse-apps)")
        try:
            json.dump(state, open(state_file, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        except Exception:
            pass
        print(f"云电脑已同步：{SERVER_PAGE}（{d['updated']}，{len(d['apps'])} 个应用）")
    except Exception as e:
        print(f"！云电脑同步失败：{e}")


def git_push(date):
    def run(*a):
        return subprocess.run(a, cwd=WEB, capture_output=True, text=True)
    run("git", "add", "json/apps.json", "pages/apps.html", "scripts/sync_apps.py", "index.html", "sitemap.xml", "check.sh",
        "admin.html", "admin-login.html", "server/apps_server.py")
    st = run("git", "status", "--porcelain")
    if not st.stdout.strip():
        print("无改动，跳过提交")
        return
    run("git", "commit", "-m", f"软件清单同步 {date}")
    r = run("git", "push", "origin", "HEAD:main")
    print("git push:", (r.stdout + r.stderr).strip()[-300:])


if __name__ == "__main__":
    main()

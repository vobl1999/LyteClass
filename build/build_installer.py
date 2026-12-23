# -*- coding: utf-8 -*-
"""LyteClass+ Windows 安装包构建脚本（WinRAR SFX + 图形安装向导）。

用法（在仓库根目录执行）：
    python build/build_installer.py stage   # 1. 生成载荷 build/installer_payload
    python build/build_installer.py sign    # 2. 给载荷里的 exe 签名（可选，需要 .pfx）
    python build/build_installer.py pack    # 3. 打包 SFX 到 dist_installer/，并给安装包签名
    python build/build_installer.py all     # 依次执行 stage -> sign -> pack -> 给安装包签名

前置条件：
    1. 已用 `npm run package:win` 打包出 Windows x64 便携版目录
       （dist/LyteClass+-win32-x64），把它复制为 <仓库>/parts/LyteClass+-win32-x64，
       或用环境变量 LYTE_PARTS 指向该目录。
    2. 已安装 WinRAR（需要 rar.exe 来生成 RAR5 固实 SFX）；路径可用环境变量 RAR_EXE 指定。
    3. 需要给 exe 签名时：设置 CODESIGN_PFX 与 CODESIGN_PFX_PASS
       （PFX 私钥不要提交到仓库，.gitignore 已忽略 *.pfx）。

环境变量：
    LYTE_PARTS         待打包的便携版目录（默认 <仓库>/parts/LyteClass+-win32-x64）
    LYTE_VERSION       版本号（默认读 package.json 的 version）
    LYTE_OUT_DIR       安装包输出目录（默认 <仓库>/dist_installer）
    RAR_EXE            rar.exe 路径（默认取 PATH 或 WinRAR 默认安装位置）
    CODESIGN_PFX       代码签名证书（.pfx）路径；不设置则跳过签名
    CODESIGN_PFX_PASS  证书密码；无密码则不设置
"""
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(ROOT, "build")
ASSETS = os.path.join(BUILD_DIR, "installer_assets")
PAYLOAD = os.path.join(BUILD_DIR, "installer_payload")
PARTS = os.environ.get("LYTE_PARTS") or os.path.join(ROOT, "parts", "LyteClass+-win32-x64")
OUT_DIR = os.environ.get("LYTE_OUT_DIR") or os.path.join(ROOT, "dist_installer")

with open(os.path.join(ROOT, "package.json"), encoding="utf-8") as _f:
    VERSION = os.environ.get("LYTE_VERSION") or json.load(_f)["version"]
OUT = os.path.join(OUT_DIR, "LyteClass+-%s-安装包.exe" % VERSION)

PS = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")

KEEP_LOCALES = {"zh-CN.pak", "en-US.pak", "zh-TW.pak"}
DROP_FILES = {"dxcompiler.dll", "dxil.dll"}  # WebGPU 组件，本应用用不到

INSTALL_SECTION = """八、安装与卸载
  安装：双击“LyteClass+-%s-安装包.exe”，在安装向导中选择安装位置与是否创建桌面/开始菜单快捷方式，
        点击“立即安装”即可（默认装到 %%LOCALAPPDATA%%\\Programs\\LyteClass+，无需管理员权限）。
  卸载：开始菜单 → LyteClass+ → 卸载 LyteClass+，或在 Windows 设置 → 应用 中找到“LyteClass+ 班级电脑监控终端”卸载。
        卸载时可选择是否同时删除配置与留证数据；不勾选则保留，重装后可继续使用。
  说明：安装包内已精简运行库（仅保留中文/英文语言包及非 WebGPU 组件），功能与便携版完全一致。

"""


def find_rar():
    exe = os.environ.get("RAR_EXE")
    if exe:
        return exe
    for cand in (r"C:\Program Files\WinRAR\Rar.exe", r"C:\Program Files (x86)\WinRAR\Rar.exe"):
        if os.path.exists(cand):
            return cand
    found = shutil.which("rar") or shutil.which("Rar.exe")
    if found:
        return found
    raise SystemExit("找不到 rar.exe，请安装 WinRAR 或设置环境变量 RAR_EXE")


def _usage_text():
    """把 scripts/使用说明.txt 里的“更新摘要”一节换成“安装与卸载”一节。"""
    p = os.path.join(ROOT, "scripts", "使用说明.txt")
    usage = open(p, encoding="utf-8").read()
    start = usage.find("八、v1.2.0 更新摘要")
    end = usage.find("九、系统要求")
    if start > 0 and end > start:
        usage = usage[:start] + (INSTALL_SECTION % VERSION) + usage[end:]
    return usage


def stage():
    if not os.path.isdir(PARTS):
        raise SystemExit("找不到便携版目录：%s\n请先执行 npm run package:win，并把 dist/LyteClass+-win32-x64 复制到 parts/，或设置 LYTE_PARTS" % PARTS)
    if not os.path.exists(os.path.join(PARTS, "LyteClass+.exe")):
        raise SystemExit("便携版目录里没有 LyteClass+.exe：%s" % PARTS)
    if os.path.exists(PAYLOAD):
        shutil.rmtree(PAYLOAD)
    os.makedirs(PAYLOAD)
    copied = 0
    for root, dirs, names in os.walk(PARTS):
        rel_root = os.path.relpath(root, PARTS).replace("\\", "/")
        if rel_root == ".":
            rel_root = ""
        for n in names:
            rel = (rel_root + "/" + n) if rel_root else n
            low = n.lower()
            if ".bak" in low or low.endswith(".old") or low.endswith(".old-swap"):
                continue
            if n in DROP_FILES:
                continue
            if rel_root == "locales" and n not in KEEP_LOCALES:
                continue
            if rel == "使用说明.txt":
                continue  # 下面单独生成
            src = os.path.join(root, n)
            dst = os.path.join(PAYLOAD, rel.replace("/", os.sep))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
            copied += 1

    setup_dir = os.path.join(PAYLOAD, "_setup")
    os.makedirs(setup_dir, exist_ok=True)
    # 安装向导脚本放在 _setup（不会被复制到安装目录）；卸载脚本属于安装目录内容
    for n in ["install.cmd", "install.ps1"]:
        shutil.copyfile(os.path.join(ASSETS, n), os.path.join(setup_dir, n))
    for n in ["uninstall.cmd", "uninstall.ps1"]:
        shutil.copyfile(os.path.join(ASSETS, n), os.path.join(PAYLOAD, n))
    for p in [os.path.join(setup_dir, "install.ps1"), os.path.join(PAYLOAD, "uninstall.ps1")]:
        data = open(p, "rb").read()
        if not data.startswith(b"\xef\xbb\xbf"):
            open(p, "wb").write(b"\xef\xbb\xbf" + data)
    for stale in ["install.cmd", "install.ps1"]:
        p = os.path.join(PAYLOAD, stale)
        if os.path.exists(p):
            os.remove(p)

    usage = _usage_text()
    first = usage.split("\n", 1)[0]
    usage = usage.replace(first, "LyteClass+ 班级电脑监控终端 v%s（Windows x64 便携版 / 安装版）" % VERSION, 1)
    open(os.path.join(PAYLOAD, "使用说明.txt"), "w", encoding="utf-8-sig").write(usage)
    print("staged files:", copied, "->", PAYLOAD)


def _ps_sign(target):
    pfx = os.environ.get("CODESIGN_PFX")
    if not pfx:
        print("skip sign (CODESIGN_PFX not set):", target)
        return
    if not os.path.exists(pfx):
        raise SystemExit("CODESIGN_PFX 不存在: " + pfx)
    pw = os.environ.get("CODESIGN_PFX_PASS", "")
    pfx = pfx.replace("'", "''")
    target = target.replace("'", "''")
    pw = pw.replace("'", "''")
    ps = ("$c = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 '%s','%s'; "
          "$r = Set-AuthenticodeSignature -LiteralPath '%s' -Certificate $c -HashAlgorithm SHA256; "
          "Write-Output ($r.Status.ToString())" % (pfx, pw, target))
    out = subprocess.check_output([PS, "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], text=True).strip()
    print("signed:", os.path.basename(target), "->", out)
    if "Valid" not in out:
        raise SystemExit("签名失败: " + out)


def sign_payload():
    for n in ["LyteClass+.exe", "LyteClass+-一键清除记录.exe"]:
        _ps_sign(os.path.join(PAYLOAD, n))


def pack():
    if not os.path.isdir(PAYLOAD):
        raise SystemExit("payload missing, run stage first")
    rar = find_rar()
    comment = os.path.join(BUILD_DIR, "sfx_comment.txt")
    # 必须写成精确的 CRLF，否则 SFX 会忽略 Setup 指令
    open(comment, "wb").write(
        b";The comment below contains SFX script commands\r\n"
        b"Setup=_setup\\install.cmd\r\n"
        b"Path=%TEMP%\\LyteClassPlusSetup\r\n"
        b"Silent=1\r\n"
        b"Overwrite=1\r\n"
        b"Title=LyteClass+ Setup\r\n"
    )
    os.makedirs(OUT_DIR, exist_ok=True)
    if os.path.exists(OUT):
        os.remove(OUT)
    subprocess.check_call([rar, "a", "-sfx", "-s", "-r", "-m5", "-md256m", "-idq", OUT, ".\\*"], cwd=PAYLOAD)
    subprocess.check_call([rar, "c", "-z" + comment, "-idq", OUT], cwd=ROOT)
    print("installer:", OUT, "(%.1f MB)" % (os.path.getsize(OUT) / 1024 / 1024))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("stage", "all"):
        stage()
    if cmd in ("sign", "all"):
        sign_payload()
    if cmd in ("pack", "all"):
        pack()
        _ps_sign(OUT)

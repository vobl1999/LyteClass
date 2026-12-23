# 安装包构建说明

`build/` 目录只放**打包安装包**用的脚本，不参与应用运行。

| 文件 | 作用 |
| --- | --- |
| `build_installer.py` | 生成载荷 → 签名 → 打包 WinRAR SFX → 给安装包签名 |
| `installer_assets/install.cmd` / `install.ps1` | 图形安装向导（选择目录、快捷方式、写卸载项、自清理） |
| `installer_assets/uninstall.cmd` / `uninstall.ps1` | 卸载程序（可选是否同时删除数据） |

## 步骤

```bash
# 1. 打包便携版（输出 dist/LyteClass+-win32-x64）
npm ci
npm run package:win
mkdir -p parts && cp -r "dist/LyteClass+-win32-x64" "parts/LyteClass+-win32-x64"

# 2. 生成安装包（需要 WinRAR；输出去 dist_installer/）
python build/build_installer.py stage
python build/build_installer.py sign     # 可选：设置 CODESIGN_PFX / CODESIGN_PFX_PASS 才会真正签名
python build/build_installer.py pack

# 或者一步到位
python build/build_installer.py all
```

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `LYTE_PARTS` | 便携版目录，默认 `parts/LyteClass+-win32-x64` |
| `LYTE_OUT_DIR` | 输出目录，默认 `dist_installer/` |
| `RAR_EXE` | `rar.exe` 路径，默认自动查找 WinRAR 安装目录 |
| `CODESIGN_PFX` / `CODESIGN_PFX_PASS` | 代码签名证书（.pfx）与密码；不设置则跳过签名 |

> 签名私钥（`*.pfx`）已被 `.gitignore` 忽略，**不要**上传到仓库。仓库不内置任何证书。

## 安装包做了什么

1. SFX 静默解压到 `%TEMP%\LyteClassPlusSetup`，自动运行 `_setup\install.cmd`；
2. 安装向导把文件复制到 `%LOCALAPPDATA%\Programs\LyteClass+`（免管理员），创建桌面与开始菜单快捷方式，写入 `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\LyteClassPlus` 卸载项；
3. 完成后延时清理临时目录；卸载脚本会询问是否一并删除 `%APPDATA%\LyteClass+` 下的配置与留证数据。

## 已知问题

- 图形向导逐屏交互未纳入自动化测试；`install.ps1 -Auto`（静默安装）已实测可用。
- 安装包里的运行库只保留 `zh-CN / en-US / zh-TW` 语言包，并去掉了 `dxcompiler.dll`、`dxil.dll`（WebGPU 用不到）。

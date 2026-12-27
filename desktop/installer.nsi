; 雅词 Folio —— Windows 安装版（NSIS）
; 由 desktop/build-win-exe.sh 调用，输入为已打包好的 win/ 目录。
; 免管理员权限：默认装到 %LOCALAPPDATA%\Programs\雅词Folio

Unicode true
; 关键：不要用 /SOLID。payload 约 1.2 GB 全是 webp/音频，
; 整体固实压缩会让安装器启动时先把整块数据流式解压、校验一遍，
; 表现就是“双击 exe 半天没反应”。改成按文件压缩：窗口秒开、逐文件推进度。
SetCompressor lzma
SetCompressorDictSize 64
; 关掉启动时的全量 CRC 校验（默认 on 会先把 1 GB 数据读一遍）
CRCCheck off

!define APP_NAME "雅词Folio"
!define APP_EXE "雅词Folio.exe"
!define APP_PUBLISHER "算法狮教育"
!define APP_URL "https://www.algolion.cn"
!define APP_REPO "https://github.com/leeyefei/yaci-folio"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\YaciFolio"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\雅词Folio"
InstallDirRegKey HKCU "Software\YaciFolio" "InstallDir"
RequestExecutionLevel user
BrandingText "雅词 Folio · 一词一画"
Icon "icon.ico"
UninstallIcon "icon.ico"

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=2052 "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey /LANG=2052 "FileDescription" "雅词 Folio 桌面版安装程序"
VIAddVersionKey /LANG=2052 "FileVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "© 算法狮教育 · MIT"

!include "MUI2.nsh"
!include "FileFunc.nsh"

!define MUI_ABORTWARNING
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "现在打开雅词 Folio"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "在桌面创建快捷方式"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateDesktopShortcut

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"

Function CreateDesktopShortcut
  CreateShortCut "$DESKTOP\雅词 Folio.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
FunctionEnd

Section "主程序" SecMain
  SetOutPath "$INSTDIR"
  File /r "win\*.*"

  WriteRegStr HKCU "Software\YaciFolio" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\卸载雅词Folio.exe"

  CreateDirectory "$SMPROGRAMS\雅词 Folio"
  CreateShortCut "$SMPROGRAMS\雅词 Folio\雅词 Folio.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortCut "$SMPROGRAMS\雅词 Folio\卸载.lnk" "$INSTDIR\卸载雅词Folio.exe"
  CreateShortCut "$DESKTOP\雅词 Folio.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "URLInfoAbout" "${APP_URL}"
  WriteRegStr HKCU "${UNINST_KEY}" "HelpLink" "${APP_REPO}"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" "$INSTDIR\卸载雅词Folio.exe"
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\雅词 Folio.lnk"
  Delete "$SMPROGRAMS\雅词 Folio\雅词 Folio.lnk"
  Delete "$SMPROGRAMS\雅词 Folio\卸载.lnk"
  RMDir "$SMPROGRAMS\雅词 Folio"

  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\YaciFolio"
SectionEnd

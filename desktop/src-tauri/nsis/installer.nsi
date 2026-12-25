Unicode true
!include "MUI2.nsh"

!define APP_NAME "The Decoder Nexus Pro"
!define APP_VERSION "0.1.0-alpha.1"
!define APP_PUBLISHER "The Decoder Media Network"
!define APP_EXE "the-decoder-nexus-desktop.exe"
!define APP_ID "com.thedecodermedia.nexus.pro"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\target\release\bundle\nsis\The-Decoder-Nexus-Pro_0.1.0-alpha.1_x64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP_NAME}"
InstallDirRegKey HKCU "Software\${APP_ID}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ICON "..\icons\icon.ico"
!define MUI_UNICON "..\icons\icon.ico"
!define MUI_ABORTWARNING

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "The Decoder Nexus Pro" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  ; Core Tauri Desktop binary + bundled standalone Python worker sidecar
  File "..\target\release\${APP_EXE}"
  File "..\resources\nexus-worker.exe"
  File "..\icons\icon.ico"

  ; Bundled Tesseract OCR language packs (eng + hin)
  SetOutPath "$INSTDIR\resources\tessdata"
  File "..\resources\tessdata\eng.traineddata"
  File "..\resources\tessdata\hin.traineddata"

  ; Bundled Local Python Forensic Worker source (with Playwright support)
  SetOutPath "$INSTDIR\worker"
  File /r /x "__pycache__" /x "*.pyc" "..\..\..\worker\nexus_worker"
  File "..\..\..\worker\pyproject.toml"

  ; Release metadata & Smart App Control / signing notes
  SetOutPath "$INSTDIR"
  File "..\..\..\releases\release-manifest.json"

  ; Shortcuts
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\icon.ico"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\icon.ico"

  ; Uninstaller & Registry
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\${APP_ID}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"

  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\worker"
  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\nexus-worker.exe"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\release-manifest.json"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\${APP_ID}"
SectionEnd

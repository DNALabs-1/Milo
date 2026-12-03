; Milo installer for Windows. Installs for the current person only (no admin needed),
; adds Milo to the desktop and Start menu, gets Milo's engine, and opens Milo.
Unicode true
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
Name "Milo"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Milo"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Milo ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Milo"
VIAddVersionKey "FileDescription" "Milo installer"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Milo"
VIAddVersionKey "LegalCopyright" "Milo"

!include "MUI2.nsh"
!define MUI_ICON "milo.ico"
!define MUI_UNICON "milo.ico"
!define MUI_WELCOMEPAGE_TITLE "Welcome to Milo"
!define MUI_WELCOMEPAGE_TEXT "Milo puts all your AIs in one place.$\r$\n$\r$\nThis sets Milo up on your computer, adds it to your desktop and Start menu, and opens it when it's done. It takes about a minute.$\r$\n$\r$\nClick Install to start."
!define MUI_FINISHPAGE_TITLE "Milo is ready"
!define MUI_FINISHPAGE_TEXT "Milo opens in your web browser. Next time, just double-click Milo on your desktop."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open Milo now"
!define MUI_FINISHPAGE_RUN_FUNCTION StartMilo
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function StartMilo
  Exec '"$SYSDIR\wscript.exe" "$INSTDIR\Milo.vbs"'
FunctionEnd

Section "Milo"
  IfFileExists "$INSTDIR\Quit Milo.vbs" 0 +2
    nsExec::Exec '"$SYSDIR\wscript.exe" "$INSTDIR\Quit Milo.vbs"'
  DetailPrint "Copying Milo..."
  SetOutPath "$INSTDIR\app"
  File /r "app\*.*"
  SetOutPath "$INSTDIR"
  File "Milo.vbs"
  File "Quit Milo.vbs"
  File "setup-runtime.ps1"
  File "milo.ico"
  DetailPrint "Getting Milo's engine (Node.js, about 30 MB)..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\setup-runtime.ps1" -Dir "$INSTDIR\runtime"'
  Pop $0
  StrCmp $0 "0" engine_ok
    MessageBox MB_OK|MB_ICONEXCLAMATION "Milo couldn't download its engine. Check your internet connection and run the installer again."
    Abort
  engine_ok:
  CreateShortcut "$DESKTOP\Milo.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\Milo.vbs"' "$INSTDIR\milo.ico" 0
  CreateDirectory "$SMPROGRAMS\Milo"
  CreateShortcut "$SMPROGRAMS\Milo\Milo.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\Milo.vbs"' "$INSTDIR\milo.ico" 0
  CreateShortcut "$SMPROGRAMS\Milo\Quit Milo.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\Quit Milo.vbs"' "$INSTDIR\milo.ico" 0
  CreateShortcut "$SMPROGRAMS\Milo\Uninstall Milo.lnk" "$INSTDIR\Uninstall Milo.exe"
  WriteUninstaller "$INSTDIR\Uninstall Milo.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "DisplayName" "Milo"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "DisplayIcon" "$INSTDIR\milo.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "Publisher" "Milo"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "UninstallString" '"$INSTDIR\Uninstall Milo.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec '"$SYSDIR\wscript.exe" "$INSTDIR\Quit Milo.vbs"'
  Delete "$DESKTOP\Milo.lnk"
  RMDir /r "$SMPROGRAMS\Milo"
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\runtime"
  Delete "$INSTDIR\Milo.vbs"
  Delete "$INSTDIR\Quit Milo.vbs"
  Delete "$INSTDIR\setup-runtime.ps1"
  Delete "$INSTDIR\milo.ico"
  Delete "$INSTDIR\Uninstall Milo.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo"
  ; Your account, projects list and settings (in %APPDATA%\Milo) and your project folders are kept.
SectionEnd

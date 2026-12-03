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

ManifestDPIAware true
XPStyle on
Caption "Milo Setup"
!include "MUI2.nsh"
!define MUI_ICON "milo.ico"
!define MUI_UNICON "milo.ico"
; Milo's look: dark welcome and finish pages with the orb, Milo header on every page
!define MUI_BGCOLOR "04080B"
!define MUI_TEXTCOLOR "D6F5F1"
!define MUI_WELCOMEFINISHPAGE_BITMAP "side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "side.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "header.bmp"
!define MUI_INSTFILESPAGE_COLORS "D6F5F1 04080B"
!define MUI_INSTFILESPAGE_PROGRESSBAR "smooth"
!define MUI_ABORTWARNING
!define MUI_ABORTWARNING_TEXT "Stop setting up Milo?"
!define MUI_INSTFILESPAGE_FINISHHEADER_TEXT "Milo is installed"
!define MUI_INSTFILESPAGE_FINISHHEADER_SUBTEXT "Everything is in place."
!define MUI_WELCOMEPAGE_TITLE "Welcome to Milo"
!define MUI_WELCOMEPAGE_TEXT "Your AI, on your computer.$\r$\n$\r$\nThis installs Milo for you, adds it to your desktop and Start menu, and opens it when it's done. It takes a minute or two.$\r$\n$\r$\nClick Install to start."
!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeShow
!define MUI_FINISHPAGE_TITLE "Milo is ready"
!define MUI_FINISHPAGE_TEXT "Milo opens in its own window and walks you through a quick setup.$\r$\n$\r$\nNext time, open Milo from your desktop or Start menu."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open Milo now"
!define MUI_FINISHPAGE_RUN_FUNCTION StartMilo
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_HEADER_TEXT "Installing Milo"
!define MUI_PAGE_HEADER_SUBTEXT "Setting Milo up on this computer."
!insertmacro MUI_PAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishShow
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Checkboxes and buttons ignore the dark colors under Windows themes, so they're drawn plain and recolored.
Function WelcomeShow
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Install"
FunctionEnd
Function FinishShow
  System::Call 'UXTHEME::SetWindowTheme(p$mui.FinishPage.Run, w" ", w" ")'
  SetCtlColors $mui.FinishPage.Run "D6F5F1" "04080B"
FunctionEnd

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
  DetailPrint "Getting Milo's engine (about 30 MB)..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\setup-runtime.ps1" -Dir "$INSTDIR\runtime"'
  Pop $0
  StrCmp $0 "0" engine_ok
    MessageBox MB_OK|MB_ICONEXCLAMATION "Milo couldn't download its engine. Check your internet connection and run the installer again."
    Abort
  engine_ok:
  DetailPrint "Getting the Milo app window (about 110 MB)..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\setup-runtime.ps1" -Shell "$INSTDIR\shell" -AppDir "$INSTDIR\app"'
  Pop $0
  StrCmp $0 "0" shell_ok
    DetailPrint "The app window didn't download, so Milo will open in your browser for now. It tries again next time."
  shell_ok:
  CreateShortcut "$DESKTOP\Milo.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\Milo.vbs"' "$INSTDIR\milo.ico" 0
  CreateDirectory "$SMPROGRAMS\Milo"
  CreateShortcut "$SMPROGRAMS\Milo\Milo.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\Milo.vbs"' "$INSTDIR\milo.ico" 0
  CreateShortcut "$SMPROGRAMS\Milo\Uninstall Milo.lnk" "$INSTDIR\Uninstall Milo.exe"
  Delete "$SMPROGRAMS\Milo\Quit Milo.lnk"
  WriteUninstaller "$INSTDIR\Uninstall Milo.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "DisplayName" "Milo"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "DisplayIcon" "$INSTDIR\milo.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo" "URLInfoAbout" "https://milo-sage-eight.vercel.app"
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
  RMDir /r "$INSTDIR\shell"
  Delete "$INSTDIR\Milo.vbs"
  Delete "$INSTDIR\Quit Milo.vbs"
  Delete "$INSTDIR\setup-runtime.ps1"
  Delete "$INSTDIR\milo.ico"
  Delete "$INSTDIR\Uninstall Milo.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo"
  ; Your account, projects list and settings (in %APPDATA%\Milo) and your project folders are kept.
SectionEnd

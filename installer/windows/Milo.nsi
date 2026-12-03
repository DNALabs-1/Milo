; Milo installer for Windows. Installs for the current person only (no admin needed),
; carries Milo's engine (Node.js), gets Milo's app window, adds Milo to the desktop and Start menu, and opens it.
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
  IfFileExists "$INSTDIR\shell\Milo.exe" 0 +3
    Exec '"$INSTDIR\shell\Milo.exe"'
    Return
  Exec '"$INSTDIR\runtime\node.exe" "$INSTDIR\app\server.js" --open'
FunctionEnd

; Stops a running Milo (before updating files, and before uninstalling).
!macro StopMilo
  nsExec::Exec 'taskkill /F /T /FI "IMAGENAME eq Milo.exe"'
  IfFileExists "$APPDATA\Milo\milo.pid" 0 +5
    FileOpen $1 "$APPDATA\Milo\milo.pid" r
    FileRead $1 $2
    FileClose $1
    nsExec::Exec 'taskkill /F /PID $2'
  Sleep 800
!macroend

Section "Milo"
  !insertmacro StopMilo
  DetailPrint "Copying Milo..."
  SetOutPath "$INSTDIR\app"
  File /r "app\*.*"
  DetailPrint "Copying Milo's engine..."
  SetOutPath "$INSTDIR\runtime"
  File /r "runtime\*.*"
  SetOutPath "$INSTDIR"
  File "get-window.cjs"
  File "milo.ico"
  Delete "$INSTDIR\Milo.vbs"
  Delete "$INSTDIR\Quit Milo.vbs"
  Delete "$INSTDIR\setup-runtime.ps1"
  DetailPrint "Getting the Milo app window (about 110 MB)..."
  nsExec::ExecToLog '"$INSTDIR\runtime\node.exe" "$INSTDIR\get-window.cjs" "$INSTDIR\shell" "$INSTDIR\app"'
  Pop $0
  StrCmp $0 "0" shell_ok
    DetailPrint "The app window didn't download. Run this installer again when you're online."
  shell_ok:
  Delete "$DESKTOP\Milo.lnk"
  Delete "$SMPROGRAMS\Milo\Milo.lnk"
  CreateDirectory "$SMPROGRAMS\Milo"
  IfFileExists "$INSTDIR\shell\Milo.exe" 0 browser_links
    CreateShortcut "$DESKTOP\Milo.lnk" "$INSTDIR\shell\Milo.exe" "" "$INSTDIR\milo.ico" 0
    CreateShortcut "$SMPROGRAMS\Milo\Milo.lnk" "$INSTDIR\shell\Milo.exe" "" "$INSTDIR\milo.ico" 0
    Goto links_done
  browser_links:
    CreateShortcut "$DESKTOP\Milo.lnk" "$INSTDIR\runtime\node.exe" '"$INSTDIR\app\server.js" --open' "$INSTDIR\milo.ico" 0
    CreateShortcut "$SMPROGRAMS\Milo\Milo.lnk" "$INSTDIR\runtime\node.exe" '"$INSTDIR\app\server.js" --open' "$INSTDIR\milo.ico" 0
  links_done:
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
  !insertmacro StopMilo
  Delete "$DESKTOP\Milo.lnk"
  RMDir /r "$SMPROGRAMS\Milo"
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\shell"
  Delete "$INSTDIR\get-window.cjs"
  Delete "$INSTDIR\milo.ico"
  Delete "$INSTDIR\Uninstall Milo.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Milo"
  ; Your account, projects list and settings (in %APPDATA%\Milo) and your project folders are kept.
SectionEnd

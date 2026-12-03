' Opens Milo. Milo runs in its own window (Milo.exe), which starts Milo on this computer and keeps it
' running in the tray. If the app window isn't there yet, Milo starts in the background and opens in the browser.
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
dir = fs.GetParentFolderName(WScript.ScriptFullName)
If Not fs.FileExists(dir & "\runtime\node.exe") Then
  sh.Popup "Milo is getting its engine ready (one time, about a minute).", 4, "Milo", 64
  sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & dir & "\setup-runtime.ps1"" -Dir """ & dir & "\runtime""", 0, True
  If Not fs.FileExists(dir & "\runtime\node.exe") Then
    MsgBox "Milo couldn't get its engine. Check your internet connection and open Milo again.", 48, "Milo"
    WScript.Quit 1
  End If
End If
If Not fs.FileExists(dir & "\shell\Milo.exe") Then
  ' try again to get the app window (what happened is saved in %APPDATA%\Milo\window-setup.log)
  sh.Popup "Milo is getting its app window ready (one time, about a minute).", 4, "Milo", 64
  logf = sh.ExpandEnvironmentStrings("%APPDATA%") & "\Milo\window-setup.log"
  If Not fs.FolderExists(fs.GetParentFolderName(logf)) Then fs.CreateFolder fs.GetParentFolderName(logf)
  sh.Run "cmd.exe /c powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & dir & "\setup-runtime.ps1"" -Shell """ & dir & "\shell"" -AppDir """ & dir & "\app"" > """ & logf & """ 2>&1", 0, True
End If
If fs.FileExists(dir & "\shell\Milo.exe") Then
  sh.Run """" & dir & "\shell\Milo.exe""", 1, False
  WScript.Quit 0
End If
sh.Environment("Process")("MILO_LAUNCHER") = "loop"
sh.Environment("Process")("PATH") = dir & "\runtime;" & sh.Environment("Process")("PATH")
sh.CurrentDirectory = dir & "\app"
node = """" & dir & "\runtime\node.exe"""
app = """" & dir & "\app\server.js"""
code = sh.Run(node & " " & app & " --open", 0, True)
' Milo exits with 75 after installing an update: start the new version.
Do While code = 75
  code = sh.Run(node & " " & app, 0, True)
Loop

' Stops Milo (the copy running on this computer) and closes its window.
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
dir = fs.GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -Command ""Get-Process Milo -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '" & dir & "\shell\*' } | Stop-Process -Force""", 0, True
pidFile = sh.ExpandEnvironmentStrings("%APPDATA%") & "\Milo\milo.pid"
If fs.FileExists(pidFile) Then
  Set f = fs.OpenTextFile(pidFile, 1)
  pid = Trim(f.ReadLine)
  f.Close
  If IsNumeric(pid) Then sh.Run "taskkill /PID " & pid & " /F", 0, True
  fs.DeleteFile pidFile
End If

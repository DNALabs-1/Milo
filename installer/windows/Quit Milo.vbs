' Stops Milo (the copy running on this computer).
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
pidFile = sh.ExpandEnvironmentStrings("%APPDATA%") & "\Milo\milo.pid"
If fs.FileExists(pidFile) Then
  Set f = fs.OpenTextFile(pidFile, 1)
  pid = Trim(f.ReadLine)
  f.Close
  If IsNumeric(pid) Then sh.Run "taskkill /PID " & pid & " /F", 0, True
  fs.DeleteFile pidFile
End If

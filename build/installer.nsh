!macro customUnInstall
  ; Kept while updating: the old version is uninstalled first.
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "MEO AI"
  ${endIf}
!macroend

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    Var /GLOBAL aeroCustomUiActive
    Var /GLOBAL aeroDoneFlag
  !endif
!macroend

!macro customInit
  !ifndef BUILD_UNINSTALLER
    StrCpy $aeroCustomUiActive "0"
    StrCpy $aeroDoneFlag ""
    ${IfNot} ${Silent}
      InitPluginsDir
      File "/oname=$PLUGINSDIR\aero-logo-white.png" "${PROJECT_DIR}\assets\aero-logo-white.png"
      File "/oname=$PLUGINSDIR\installer-splash.ps1" "${PROJECT_DIR}\build\installer-splash.ps1"

      StrCpy $R9 "0"
      ${If} ${isUpdated}
        StrCpy $R9 "1"
      ${ElseIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        StrCpy $R9 "1"
      ${EndIf}

      System::Call 'kernel32::GetCurrentProcessId() i .r8'
      StrCpy $aeroDoneFlag "$PLUGINSDIR\aero-done.flag"
      StrCpy $aeroCustomUiActive "1"

      Exec '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Sta -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-splash.ps1" -ParentPid $8 -Version "${VERSION}" -IsUpdate $R9 -LogoPath "$PLUGINSDIR\aero-logo-white.png" -DoneFlag "$aeroDoneFlag"'

      # Hide legacy SpiderBanner/grey progress bar while our OLED Aero window runs
      SetSilent silent
    ${EndIf}
  !endif
!macroend

!macro customInstall
  !ifndef BUILD_UNINSTALLER
    ${If} $aeroCustomUiActive == "1"
      ${If} $aeroDoneFlag != ""
        FileOpen $R8 "$aeroDoneFlag" w
        ${IfNot} ${Errors}
          FileWrite $R8 "done"
          FileClose $R8
        ${EndIf}
      ${EndIf}
      Sleep 450
      # In silent mode installSection.nsh only auto-starts on isForceRun (auto-update).
      # Start Aero manually once for interactive double-click installs.
      ${IfNot} ${isForceRun}
        ${if} ${isUpdated}
          ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "--updated"
        ${else}
          ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
        ${endif}
      ${EndIf}
    ${EndIf}
  !endif
!macroend

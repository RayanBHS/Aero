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

      # Launch PowerShell WPF splash with CREATE_NO_WINDOW (0x08000000 = 134217728)
      # so no console/Windows Terminal window ever flashes during install or update.
      Push $0
      Push $1
      Push $2
      Push $3
      Push $4
      Push $5
      StrCpy $0 '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Sta -ExecutionPolicy Bypass -File "$PLUGINSDIR\installer-splash.ps1" -ParentPid $8 -Version "${VERSION}" -IsUpdate $R9 -LogoPath "$PLUGINSDIR\aero-logo-white.png" -DoneFlag "$aeroDoneFlag"'
      System::Call '*(i 68, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0) p .r1'
      System::Call '*(p 0, p 0, i 0, i 0) p .r2'
      System::Call 'kernel32::CreateProcessW(p 0, w r0, p 0, p 0, i 0, i 134217728, p 0, p 0, p r1, p r2) i .r3'
      ${If} $3 != 0
        System::Call '*$2(p .r4, p .r5)'
        System::Call 'kernel32::CloseHandle(p r4)'
        System::Call 'kernel32::CloseHandle(p r5)'
        StrCpy $aeroCustomUiActive "1"
      ${EndIf}
      System::Free $1
      System::Free $2
      Pop $5
      Pop $4
      Pop $3
      Pop $2
      Pop $1
      Pop $0

      ${If} $aeroCustomUiActive == "1"
        # Hide legacy SpiderBanner/grey progress bar while our OLED Aero window runs
        SetSilent silent
      ${EndIf}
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

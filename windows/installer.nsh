!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER

!define INSTALL_PASSWORD "Hexatech@1452001"

Var ActEdit

Function ActPageCreate
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Quit
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "This copy is licensed. Enter the activation password to continue setup:"
  Pop $0

  ${NSD_CreatePassword} 0 30u 100% 14u ""
  Pop $ActEdit
  ${NSD_SetFocus} $ActEdit

  nsDialogs::Show
FunctionEnd

Function ActPageLeave
  ${NSD_GetText} $ActEdit $0
  ${If} $0 != "${INSTALL_PASSWORD}"
    MessageBox MB_ICONSTOP|MB_OK "Wrong password."
    Abort
  ${EndIf}
FunctionEnd

; The password page is the first page of the setup wizard (it replaces the welcome page).
!macro customWelcomePage
  Page custom ActPageCreate ActPageLeave
!macroend

!endif

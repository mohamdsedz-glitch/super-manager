!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!define INSTALL_PASSWORD "Hexatech@1452001"

!macro customInit
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "This copy is licensed. Enter the activation password to continue setup:"
  Pop $1

  ${NSD_CreatePassword} 0 30u 100% 14u ""
  Pop $2
  ${NSD_SetFocus} $2

  nsDialogs::Show

  ${NSD_GetText} $2 $3
  ${If} $3 != "${INSTALL_PASSWORD}"
    MessageBox MB_ICONSTOP|MB_OK "Wrong password. Setup will now close."
    Abort
  ${EndIf}
!macroend

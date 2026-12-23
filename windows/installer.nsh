!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!define INSTALL_PASSWORD "Hexatech@1452001"

Var HexaPwDialog
Var HexaPwLabel
Var HexaPwInput

!macro customInit
  nsDialogs::Create 1018
  Pop $HexaPwDialog
  ${If} $HexaPwDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "This copy is licensed. Enter the activation password to continue setup:"
  Pop $HexaPwLabel

  ${NSD_CreatePassword} 0 30u 100% 14u ""
  Pop $HexaPwInput
  ${NSD_SetFocus} $HexaPwInput

  nsDialogs::Show

  ${NSD_GetText} $HexaPwInput $0
  ${If} $0 != "${INSTALL_PASSWORD}"
    MessageBox MB_ICONSTOP|MB_OK "Wrong password. Setup will now close."
    Abort
  ${EndIf}
!macroend

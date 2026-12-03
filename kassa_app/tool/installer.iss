; Merko Kassa — Windows o'rnatuvchisi (Inno Setup). CI'da kompilyatsiya qilinadi.
#ifndef AppVer
  #define AppVer "1.0.0"
#endif

[Setup]
AppId={{6B0E7C1A-3D4F-4C52-9A1E-4D3B2A7E9F10}
AppName=Merko Kassa
AppVersion={#AppVer}
AppPublisher=Merko
AppPublisherURL=https://merko.uz
DefaultDirName={autopf}\Merko Kassa
DefaultGroupName=Merko Kassa
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputBaseFilename=MerkoKassa-Setup
SetupIconFile=..\windows\runner\resources\app_icon.ico
UninstallDisplayIcon={app}\merko_kassa.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"

[Tasks]
Name: "desktopicon"; Description: "Ish stolida yorliq yaratish"; Flags: checkedonce

[Files]
Source: "..\build\windows\x64\runner\Release\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Merko Kassa"; Filename: "{app}\merko_kassa.exe"
Name: "{autodesktop}\Merko Kassa"; Filename: "{app}\merko_kassa.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\merko_kassa.exe"; Description: "Merko Kassa'ni ishga tushirish"; Flags: nowait postinstall skipifsilent

// Set the icon and version info on the Windows executable without using Wine/rcedit
// (rcedit-ia32.exe under wine32 crashes unpredictably in this build environment:
// "free(): invalid pointer" / segfault). Uses the same pure-JS "resedit" library
// electron-builder itself already uses for the asar-integrity step.
const fs = require('fs');
const { NtExecutable, NtExecutableResource, Resource, Data } = require('resedit');

const exePath = process.argv[2];
const icoPath = process.argv[3];

const exeBuf = fs.readFileSync(exePath);
const executable = NtExecutable.from(exeBuf);
const resource = NtExecutableResource.from(executable);

// --- icon ---
const icoBuf = fs.readFileSync(icoPath);
const iconFile = Data.IconFile.from(icoBuf);
Resource.IconGroupEntry.replaceIconsForResource(
  resource.entries,
  1, // icon group ID 1 (what electron's default app icon uses)
  1033, // en-US
  iconFile.icons.map((i) => i.data)
);

// --- version info ---
const versionInfoList = Resource.VersionInfo.fromEntries(resource.entries);
if (versionInfoList.length !== 1) {
  throw new Error('expected exactly one VersionInfo block, found ' + versionInfoList.length);
}
const versionInfo = versionInfoList[0];
const langs = versionInfo.getAllLanguagesForStringValues();
const lang = langs[0] || { lang: 1033, codepage: 1200 };

versionInfo.setStringValues(lang, {
  FileDescription: 'Hexa tech - Cashier and Hall for Windows',
  ProductName: 'Hexa tech',
  LegalCopyright: 'Copyright (c) 2026 Hexa tech',
  InternalName: 'Hexa tech',
  CompanyName: 'Hexa tech',
  OriginalFilename: '',
});
versionInfo.setFileVersion('1.0.0.0', lang.lang);
versionInfo.setProductVersion('1.0.0.0', lang.lang);
versionInfo.outputToResourceEntries(resource.entries);

resource.outputResource(executable);
fs.writeFileSync(exePath, Buffer.from(executable.generate()));
console.log('PATCH_OK');

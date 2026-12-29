---
name: installation-deployment
description: Configure .addin manifests and install/uninstall Inventor Add-Ins safely for per-user or all-user deployment.
license: Apache-2.0
---

# Installation and Deployment

Prefer Autodesk's registry-free .addin mechanism.

## Manifest

Example:

~~~xml
<Addin Type="Standard">
  <ClassId>{YOUR-GUID}</ClassId>
  <ClientId>{YOUR-GUID}</ClientId>
  <DisplayName>Product</DisplayName>
  <Description>Product Inventor Add-In</Description>
  <Assembly>Product.Addin.dll</Assembly>
  <OSType>Win64</OSType>
  <LoadAutomatically>1</LoadAutomatically>
  <UserUnloadable>1</UserUnloadable>
  <Hidden>0</Hidden>
  <DataVersion>1</DataVersion>
  <LoadBehavior>0</LoadBehavior>
  <UserInterfaceVersion>1</UserInterfaceVersion>
</Addin>
~~~

Rules:
- ClassId must match the Guid attribute on the Add-In server class.
- Keep ClientId stable for a product because Inventor associates UI and other owned objects with it.
- Prefer a relative Assembly path and keep the DLL beside the manifest.
- Use Win64.
- Change UserInterfaceVersion when you intentionally need Inventor to rebuild persistent UI.

## Supported locations

Registry-free manifests can be placed in Autodesk-supported Add-In locations, including:

- all users, version independent:
  %ALLUSERSPROFILE%\Autodesk\Inventor Addins\
- all users, version dependent for Inventor 2024+:
  %PROGRAMFILES%\Autodesk\Inventor 20xx\Bin\Addins\
- per user, version dependent:
  %APPDATA%\Autodesk\Inventor 20xx\Addins\
- per user, version independent:
  %APPDATA%\Autodesk\ApplicationPlugins

For development and simple deployment, a per-user version-dependent folder is easy to reason about:

~~~text
%APPDATA%\Autodesk\Inventor 2026\Addins\Product\
  Product.addin
  Product.Addin.dll
  Product.Core.dll
~~~

## Install script pattern

~~~powershell
param(
    [string]$InventorVersion = "2026"
)

# Run only after the per-user install is requested and Inventor is closed.
$source = Join-Path $PSScriptRoot "bin"
$target = Join-Path $env:APPDATA "Autodesk\Inventor $InventorVersion\Addins\Product"
if (!(Test-Path -LiteralPath (Join-Path $source "Product.addin")) -or
    !(Test-Path -LiteralPath (Join-Path $source "Product.Addin.dll"))) {
    throw "Validated package is missing its manifest or DLL."
}
if (Test-Path -LiteralPath $target) {
    throw "Product is already installed; use an authorized update workflow."
}
New-Item -ItemType Directory -Path $target -ErrorAction Stop | Out-Null
Get-ChildItem -LiteralPath $source | Copy-Item -Destination $target -Recurse -ErrorAction Stop
Write-Host "Installed to $target"
~~~

## PowerShell interpolation trap

This is invalid or ambiguous when a colon immediately follows a variable:

~~~powershell
throw "Deployment validation failed for Inventor $version: $required"
~~~

Use braces:

~~~powershell
throw "Deployment validation failed for Inventor ${version}: $required"
~~~

This exact pattern is easy to miss in install.ps1 validation messages.

## Automatic loading and blocking

Inventor can block an Add-In on first load according to its Add-In load rules. Do not work around this with random registry edits.

For enterprise deployment:
- package the manifest and DLLs consistently;
- keep GUID and assembly path stable;
- use an IT-controlled installer/script;
- handle AddInLoadRules.xml only as part of an intentional administrator deployment policy;
- test clean-machine first launch.

## Validation checklist

After install (validate clean-machine load and dependencies, not just file presence):
1. manifest exists in a scanned Add-In location;
2. Assembly resolves relative to the manifest;
3. DLL and dependencies exist;
4. architecture is x64;
5. GUID matches;
6. target runtime matches Inventor;
7. Add-In appears in Add-In Manager;
8. loading does not immediately throw;
9. Ribbon UI is present after restart if expected.

## Uninstall

Remove only the product's own folder/files. Do not delete the parent Autodesk Addins directory.

## Acceptance check and references

Use a scratch document or copy; do not claim a live Inventor pass without running the target release. On a test workstation verify the exact manifest/assembly identity, load, restart and uninstall only the product folder; do not bypass blocked trust policy.

Autodesk API reference (2026; verify the installed release): [CreatingAnAddIn.Overview](https://help.autodesk.com/cloudhelp/2026/ENU/Inventor-API/files/CreatingAnAddIn_Overview.htm), [ApplicationAddIn](https://help.autodesk.com/cloudhelp/2026/ENU/Inventor-API/files/ApplicationAddIn.htm). Related skill in the [full collection](https://github.com/zly258/inventor-dev-skills): [addin-lifecycle](../addin-lifecycle/SKILL.md).

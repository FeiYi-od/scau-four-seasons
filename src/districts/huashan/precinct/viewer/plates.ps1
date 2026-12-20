# SPDX-License-Identifier: GPL-3.0-only
param([Parameter(Mandatory=$true)][string]$OutputFolder)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$codec = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$params = [Drawing.Imaging.EncoderParameters]::new(1)
$params.Param[0] = [Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality, [long]91)
foreach($file in Get-ChildItem -LiteralPath (Join-Path $OutputFolder 'views') -Filter '*.png'){
    $bitmap = [Drawing.Bitmap]::FromFile($file.FullName)
    try { $bitmap.Save([IO.Path]::ChangeExtension($file.FullName, 'jpg'), $codec, $params) }
    finally { $bitmap.Dispose() }
}
$params.Dispose()

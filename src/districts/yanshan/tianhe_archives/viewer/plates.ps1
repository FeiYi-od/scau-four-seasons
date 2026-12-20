$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$out=Join-Path $PSScriptRoot '../views'
$plates=@{}
foreach($file in Get-ChildItem $out -Filter *.png){
 $im=[System.Drawing.Image]::FromFile($file.FullName)
 $ms=[System.IO.MemoryStream]::new()
 $codec=[System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object {$_.MimeType -eq 'image/jpeg'}
 $params=[System.Drawing.Imaging.EncoderParameters]::new(1)
 $params.Param[0]=[System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality,[long]90)
 $im.Save($ms,$codec,$params)
 $plates[$file.BaseName]=[Convert]::ToBase64String($ms.ToArray())
 $im.Dispose();$ms.Dispose()
}
$plates|ConvertTo-Json -Compress|Set-Content (Join-Path $PSScriptRoot 'plates.json') -Encoding UTF8

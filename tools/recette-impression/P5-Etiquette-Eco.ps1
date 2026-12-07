param([string]$Fichier, [switch]$Simuler)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Application]::EnableVisualStyles()
$titre = 'BARAFOR / QR Shop - Etiquette P5'
$exe = Join-Path $HOME 'Bee-Printer-QA-8e7e8d\TiMini-Print-Command-Line-Windows-x86_64.exe'
$sha = 'b586b3857347a07b7703d6a2e2d6bf9244a55dea3e0191631e9a584210244834'
$source=$null; $image=$null; $form=$null; $mutex=$null; $lock=$false
try {
  if (-not $Fichier) {
    if ($Simuler) { throw 'Indique le PNG de test.' }
    $picker = New-Object Windows.Forms.OpenFileDialog
    try {
      $picker.Title = 'Choisir le PNG de lʼétiquette exporté par QR Shop'
      $picker.Filter = 'Étiquette PNG (*.png)|*.png'
      $picker.CheckFileExists = $true
      $picker.InitialDirectory = Join-Path $HOME 'Downloads'
      if ($picker.ShowDialog() -ne 'OK') { return }
      $Fichier = $picker.FileName
    } finally { $picker.Dispose() }
  }
  $f = Get-Item -LiteralPath $Fichier
  if ($f -isnot [IO.FileInfo] -or $f.Extension -ine '.png' -or $f.Length -gt 2MB) { throw 'Choisis une étiquette au format PNG (2 Mo maximum).' }
  $source = [IO.File]::Open($f.FullName, 'Open', 'Read', 'Read')
  $image = [Drawing.Image]::FromStream($source, $false, $true)
  if ($image.RawFormat.Guid -ne [Drawing.Imaging.ImageFormat]::Png.Guid -or $image.Width -ne 400 -or $image.Height -ne 240) { throw 'Format non validé pour ce rouleau. Exporte une étiquette de 50 × 30 mm dans QR Shop, pas un ticket.' }
  $ink=$false
  for ($y=0; $y -lt $image.Height -and -not $ink; $y++) {
    for ($x=0; $x -lt $image.Width; $x++) {
      $c=$image.GetPixel($x,$y)
      if ($c.A -ge 128 -and $c.GetBrightness() -lt 0.45) { $ink=$true; break }
    }
  }
  if (-not $ink) { throw 'Image vide : aucune étiquette envoyée.' }
  if ((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ine $sha) { throw 'Lʼoutil dʼimpression ne correspond plus à la version vérifiée.' }
  $argsPrint = @('--bluetooth','P5_3087','--printer-model','toprint_hprt_esc_zl1','--paper','tag_384r','--force-image-mode','--image-mode','threshold','--no-trim-side-margins','--no-trim-top-bottom-margins',$f.FullName)
  $form = New-Object Windows.Forms.Form
  $form.Text = $titre
  $form.StartPosition = 'CenterScreen'
  $form.ClientSize = New-Object Drawing.Size(450,372)
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $label = New-Object Windows.Forms.Label
  $label.Text = "Vérifie lʼaperçu et le rouleau dʼétiquettes séparées.$([Environment]::NewLine)Une seule étiquette, sans avance manuelle."
  $label.SetBounds(20,14,410,46)
  $pic = New-Object Windows.Forms.PictureBox
  $pic.Image = $image
  $pic.SizeMode = 'Zoom'
  $pic.BackColor = [Drawing.Color]::White
  $pic.BorderStyle = 'FixedSingle'
  $pic.SetBounds(24,65,402,242)
  $cancel = New-Object Windows.Forms.Button
  $cancel.Text = 'Annuler'
  $cancel.DialogResult = 'Cancel'
  $cancel.SetBounds(194,321,92,33)
  $ok = New-Object Windows.Forms.Button
  $ok.Text = 'Imprimer 1 étiquette'
  $ok.DialogResult = 'OK'
  $ok.SetBounds(295,321,135,33)
  $form.Controls.AddRange(@($label,$pic,$cancel,$ok))
  $form.CancelButton = $cancel
  $form.Add_Shown({$cancel.Focus()})
  if ($Simuler) { 'Simulation OK : 400 x 240, 1 etiquette, tag_384r. Aucun envoi.'; return }
  if ($form.ShowDialog() -ne 'OK') { return }
  $mutex = New-Object Threading.Mutex($false, 'Local\BaraforP5Etiquettes')
  try { $lock = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $lock = $true }
  if (-not $lock) { throw 'Un envoi est déjà en cours. Vérifie la sortie de lʼimprimante.' }
  $id=(Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
  $memo=Join-Path $PSScriptRoot 'derniers-envois.json'
  $now=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  $recent=@{}
  if (Test-Path -LiteralPath $memo) {
    (Get-Content -LiteralPath $memo -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object {
      if ($now - [long]$_.Value -lt 45) { $recent[$_.Name]=[long]$_.Value }
    }
  }
  if ($recent.ContainsKey($id)) { throw 'Cette image vient déjà dʼêtre envoyée. Vérifie lʼimprimante avant de réessayer (45 secondes).' }
  $recent[$id]=$now
  $recent | ConvertTo-Json -Compress | Set-Content -LiteralPath $memo -Encoding UTF8
  $env:TIMINIPRINT_NO_UPDATE_CHECK='1'
  $ErrorActionPreference='Continue'
  $null = & $exe @argsPrint 2>&1
  $code=$LASTEXITCODE
  $ErrorActionPreference='Stop'
  if ($code -ne 0) { throw 'Envoi non confirmé. Vérifie le rouleau et lʼimprimante avant de réessayer. Aucun renvoi automatique.' }
  [void][Windows.Forms.MessageBox]::Show('Une étiquette envoyée. Vérifie la sortie de lʼimprimante.', $titre, 'OK','Information')
} catch {
  if ($Simuler) { throw }
  [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, $titre, 'OK','Warning')
} finally {
  if ($lock) { $mutex.ReleaseMutex() }
  if ($mutex) { $mutex.Dispose() }
  if ($form) { $form.Dispose() }
  if ($image) { $image.Dispose() }
  if ($source) { $source.Dispose() }
}

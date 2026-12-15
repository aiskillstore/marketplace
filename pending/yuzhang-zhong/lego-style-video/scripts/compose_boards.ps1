param(
  [string]$ManifestPath
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$jsonText = [System.IO.File]::ReadAllText($ManifestPath, [System.Text.Encoding]::UTF8)
$manifest = $jsonText | ConvertFrom-Json
$rawDir = $manifest.rawDir
$rootDir = $manifest.rootDir

function New-Color([int]$r, [int]$g, [int]$b, [int]$a = 255) {
  return [System.Drawing.Color]::FromArgb($a, $r, $g, $b)
}

function Add-RoundedRectPath($path, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
}

function Fill-RoundedRect($g, $brush, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-RoundedRectPath $p $x $y $w $h $r
  $g.FillPath($brush, $p)
  $p.Dispose()
}

function Draw-RoundedRect($g, $pen, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-RoundedRectPath $p $x $y $w $h $r
  $g.DrawPath($pen, $p)
  $p.Dispose()
}

$fLabelZh = New-Object System.Drawing.Font("Microsoft YaHei UI", 12, [System.Drawing.FontStyle]::Bold)
$fLabelEn = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$fBubbleEn = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)

$bBg = New-Object System.Drawing.SolidBrush((New-Color 245 244 238))
$bCard = New-Object System.Drawing.SolidBrush((New-Color 255 255 255))
$bDarkText = New-Object System.Drawing.SolidBrush((New-Color 24 24 27))
$bWhite = New-Object System.Drawing.SolidBrush((New-Color 255 255 255))
$pCardBorder = New-Object System.Drawing.Pen((New-Color 228 225 214), 1.5)
$bBubbleFill = New-Object System.Drawing.SolidBrush((New-Color 255 251 235 248))
$pBubbleBorder = New-Object System.Drawing.Pen((New-Color 217 119 6), 2.0)

function Draw-BrickComicBubble($g, [float]$cx, [float]$topY, [string]$text, $font) {
  if (-not $text) { return }
  $sz = $g.MeasureString($text, $font)
  $bw = [Math]::Max(70, [Math]::Ceiling($sz.Width) + 22)
  $bh = 28
  $bx = $cx - ($bw / 2)
  $by = $topY

  $bShadow = New-Object System.Drawing.SolidBrush((New-Color 15 23 42 52))
  Fill-RoundedRect $g $bShadow ($bx + 2) ($by + 3) $bw $bh 10
  $bShadow.Dispose()

  Fill-RoundedRect $g $bBubbleFill $bx $by $bw $bh 10
  Draw-RoundedRect $g $pBubbleBorder $bx $by $bw $bh 10

  $pts = @(
    (New-Object System.Drawing.PointF(($cx - 5), ($by + $bh - 1))),
    (New-Object System.Drawing.PointF(($cx + 5), ($by + $bh - 1))),
    (New-Object System.Drawing.PointF($cx, ($by + $bh + 7)))
  )
  $g.FillPolygon($bBubbleFill, $pts)
  $tx = $bx + ($bw - $sz.Width) / 2
  $g.DrawString($text, $font, $bDarkText, $tx, ($by + 4))
}

# 1. Clean 3-View Turnaround Sheet (.zh.png and .en.png)
$tInfo = $manifest.turnaround
if ($tInfo -and $tInfo.views -and (Test-Path (Join-Path $rawDir $tInfo.views[0].file))) {
  foreach ($lang in @("zh", "en")) {
    $bmp = New-Object System.Drawing.Bitmap(1344, 596)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $g.FillRectangle($bBg, 0, 0, 1344, 596)

    $font = if ($lang -eq "zh") { $fLabelZh } else { $fLabelEn }
    for ($i = 0; $i -lt 3; $i++) {
      $v = $tInfo.views[$i]
      $vx = 24 + $i * 436
      $vy = 20
      Fill-RoundedRect $g $bCard $vx $vy 424 556 14
      Draw-RoundedRect $g $pCardBorder $vx $vy 424 556 14

      $img = [System.Drawing.Image]::FromFile((Join-Path $rawDir $v.file))
      $g.DrawImage($img, ($vx + 6), ($vy + 6), 412, 502)
      $img.Dispose()

      $label = if ($lang -eq "zh") { $v.labelZh } else { $v.labelEn }
      $lsz = $g.MeasureString($label, $font)
      $g.DrawString($label, $font, $bDarkText, ($vx + (424 - $lsz.Width) / 2), ($vy + 518))
    }

    $outFile = if ($lang -eq "zh") { $tInfo.outZh } else { $tInfo.outEn }
    $bmp.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $tInfo.outDefault) {
      foreach ($defPath in $tInfo.outDefault) {
        $bmp.Save($defPath, [System.Drawing.Imaging.ImageFormat]::Png)
      }
    }
    $g.Dispose()
    $bmp.Dispose()
  }
}

# 1b. Cast Acting Reference Sheet (.zh.png and .en.png)
if ($manifest.castActingSheet -and $manifest.castActingSheet.panels.Count -gt 0 -and (Test-Path (Join-Path $rawDir $manifest.castActingSheet.panels[0].file))) {
  $ca = $manifest.castActingSheet
  $pCount = $ca.panels.Count
  $cols = [Math]::Min(4, [Math]::Max(1, $pCount))
  $rows = [Math]::Ceiling($pCount / [double]$cols)
  $sheetW = 24 + $cols * 412
  $sheetH = 20 + $rows * 564
  $fSubZh = New-Object System.Drawing.Font("Microsoft YaHei UI", 9.0, [System.Drawing.FontStyle]::Regular)
  $fSubEn = New-Object System.Drawing.Font("Segoe UI", 9.0, [System.Drawing.FontStyle]::Regular)
  $bSubText = New-Object System.Drawing.SolidBrush((New-Color 82 82 91))
  $sfCenter = New-Object System.Drawing.StringFormat
  $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center
  $sfCenter.LineAlignment = [System.Drawing.StringAlignment]::Near

  foreach ($lang in @("zh", "en")) {
    $bmp = New-Object System.Drawing.Bitmap([int]$sheetW, [int]$sheetH)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $g.FillRectangle($bBg, 0, 0, [int]$sheetW, [int]$sheetH)

    $fontTitle = if ($lang -eq "zh") { $fLabelZh } else { $fLabelEn }
    $fontSub = if ($lang -eq "zh") { $fSubZh } else { $fSubEn }

    for ($i = 0; $i -lt $pCount; $i++) {
      $pn = $ca.panels[$i]
      $cIdx = $i % $cols
      $rIdx = [Math]::Floor($i / [double]$cols)
      $px = 20 + $cIdx * 412
      $py = 18 + $rIdx * 548
      Fill-RoundedRect $g $bCard $px $py 396 534 14
      Draw-RoundedRect $g $pCardBorder $px $py 396 534 14

      $img = [System.Drawing.Image]::FromFile((Join-Path $rawDir $pn.file))
      $g.DrawImage($img, ($px + 8), ($py + 8), 380, 460)
      $img.Dispose()

      $tStr = if ($lang -eq "zh") { $pn.titleZh } else { $pn.titleEn }
      $mStr = if ($lang -eq "zh") { $pn.momentZh } else { $pn.momentEn }
      $tsz = $g.MeasureString($tStr, $fontTitle)
      $g.DrawString($tStr, $fontTitle, $bDarkText, ($px + (396 - $tsz.Width) / 2), ($py + 471))
      $subRect = New-Object System.Drawing.RectangleF(($px + 14), ($py + 495), 368, 36)
      $g.DrawString($mStr, $fontSub, $bSubText, $subRect, $sfCenter)
    }

    $outPath = if ($lang -eq "zh") { $ca.outZh } else { $ca.outEn }
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $ca.outDefault) {
      $bmp.Save($ca.outDefault, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $g.Dispose()
    $bmp.Dispose()
  }
  $sfCenter.Dispose()
  $fSubZh.Dispose()
  $fSubEn.Dispose()
  $bSubText.Dispose()
}

# 2. 4-Way Anti-Drift Comparison (.zh.png and .en.png)
$dInfo = $manifest.drift
if ($dInfo -and $dInfo.panels -and (Test-Path (Join-Path $rawDir $dInfo.panels[0].file))) {
  foreach ($lang in @("zh", "en")) {
    $bmp = New-Object System.Drawing.Bitmap(1384, 500)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $g.FillRectangle($bBg, 0, 0, 1384, 500)

    $font = if ($lang -eq "zh") { $fLabelZh } else { $fLabelEn }
    for ($i = 0; $i -lt 4; $i++) {
      $p = $dInfo.panels[$i]
      $px = 20 + $i * 340
      $py = 18
      Fill-RoundedRect $g $bCard $px $py 324 464 14
      $pCol = New-Color $p.r $p.g $p.b
      $pen = New-Object System.Drawing.Pen($pCol, 2)
      Draw-RoundedRect $g $pen $px $py 324 464 14
      $pen.Dispose()

      $img = [System.Drawing.Image]::FromFile((Join-Path $rawDir $p.file))
      $g.DrawImage($img, ($px + 6), ($py + 6), 312, 408)
      $img.Dispose()

      $label = if ($lang -eq "zh") { $p.labelZh } else { $p.labelEn }
      $bBadge = New-Object System.Drawing.SolidBrush($pCol)
      Fill-RoundedRect $g $bBadge ($px + 14) ($py + 422) 296 32 8
      $lsz = $g.MeasureString($label, $font)
      $g.DrawString($label, $font, $bWhite, ($px + 14 + (296 - $lsz.Width) / 2), ($py + 427))
      $bBadge.Dispose()
    }

    $outFile = if ($lang -eq "zh") { $dInfo.outZh } else { $dInfo.outEn }
    $bmp.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $dInfo.outDefault) {
      $bmp.Save($dInfo.outDefault, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $g.Dispose()
    $bmp.Dispose()
  }
}

# 2b. Classic Minifigures Lineup (3x2 grid) & Pad-Printed Face Atlas (4x2 grid)
if ($manifest.classicAssetSheet -and (Test-Path (Join-Path $rawDir $manifest.classicAssetSheet.minifigs[0].file)) -and (Test-Path (Join-Path $rawDir $manifest.classicAssetSheet.faces[0].file))) {
  $cInfo = $manifest.classicAssetSheet
  $libFigDir = Join-Path $rootDir "assets\library\minifigs"
  $libFaceDir = Join-Path $rootDir "assets\library\faces"
  New-Item -ItemType Directory -Force -Path $libFigDir, $libFaceDir | Out-Null

  foreach ($fg in $cInfo.minifigs) {
    $src = Join-Path $rawDir $fg.file
    if (Test-Path $src) { Copy-Item $src (Join-Path $libFigDir $fg.file) -Force }
  }
  foreach ($fc in $cInfo.faces) {
    $src = Join-Path $rawDir $fc.file
    if (Test-Path $src) { Copy-Item $src (Join-Path $libFaceDir $fc.file) -Force }
  }

  foreach ($lang in @("zh", "en")) {
    $font = if ($lang -eq "zh") { $fLabelZh } else { $fLabelEn }

    $bmpA = New-Object System.Drawing.Bitmap(1384, 836)
    $gA = [System.Drawing.Graphics]::FromImage($bmpA)
    $gA.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $gA.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $gA.FillRectangle($bBg, 0, 0, 1384, 836)

    for ($i = 0; $i -lt $cInfo.minifigs.Count; $i++) {
      $fg = $cInfo.minifigs[$i]
      $col = $i % 3
      $row = [Math]::Floor($i / 3)
      $ax = 24 + $col * 452
      $ay = 18 + $row * 404
      Fill-RoundedRect $gA $bCard $ax $ay 432 388 14
      Draw-RoundedRect $gA $pCardBorder $ax $ay 432 388 14

      $img = [System.Drawing.Image]::FromFile((Join-Path $rawDir $fg.file))
      $gA.DrawImage($img, ($ax + 86), ($ay + 8), 260, 332)
      $img.Dispose()

      $label = if ($lang -eq "zh") { $fg.labelZh } else { $fg.labelEn }
      $lsz = $gA.MeasureString($label, $font)
      $gA.DrawString($label, $font, $bDarkText, ($ax + (432 - $lsz.Width) / 2), ($ay + 348))
    }

    $outA = if ($lang -eq "zh") { $cInfo.minifigsOutZh } else { $cInfo.minifigsOutEn }
    $bmpA.Save($outA, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $cInfo.minifigsOutDefault) { $bmpA.Save($cInfo.minifigsOutDefault, [System.Drawing.Imaging.ImageFormat]::Png) }
    $gA.Dispose()
    $bmpA.Dispose()

    $bmpF = New-Object System.Drawing.Bitmap(1384, 564)
    $gF = [System.Drawing.Graphics]::FromImage($bmpF)
    $gF.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $gF.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $gF.FillRectangle($bBg, 0, 0, 1384, 564)

    for ($i = 0; $i -lt $cInfo.faces.Count; $i++) {
      $fc = $cInfo.faces[$i]
      $col = $i % 4
      $row = [Math]::Floor($i / 4)
      $fx = 20 + $col * 340
      $fy = 16 + $row * 268
      Fill-RoundedRect $gF $bCard $fx $fy 324 252 14
      Draw-RoundedRect $gF $pCardBorder $fx $fy 324 252 14

      $img = [System.Drawing.Image]::FromFile((Join-Path $rawDir $fc.file))
      $gF.DrawImage($img, ($fx + 62), ($fy + 8), 200, 200)
      $img.Dispose()

      $label = if ($lang -eq "zh") { $fc.labelZh } else { $fc.labelEn }
      $lsz = $gF.MeasureString($label, $font)
      $gF.DrawString($label, $font, $bDarkText, ($fx + (324 - $lsz.Width) / 2), ($fy + 214))
    }

    $outF = if ($lang -eq "zh") { $cInfo.facesOutZh } else { $cInfo.facesOutEn }
    $bmpF.Save($outF, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $cInfo.facesOutDefault) { $bmpF.Save($cInfo.facesOutDefault, [System.Drawing.Imaging.ImageFormat]::Png) }
    $gF.Dispose()
    $bmpF.Dispose()
  }
}

$fSubEn = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$fSubZh = New-Object System.Drawing.Font("Microsoft YaHei UI", 12, [System.Drawing.FontStyle]::Bold)
$fTitleEn = New-Object System.Drawing.Font("Segoe UI", 18, [System.Drawing.FontStyle]::Bold)
$fTitleZh = New-Object System.Drawing.Font("Microsoft YaHei UI", 18, [System.Drawing.FontStyle]::Bold)
$bDarkSlateBg = New-Object System.Drawing.SolidBrush((New-Color 15 18 24))
$bDarkCard = New-Object System.Drawing.SolidBrush((New-Color 26 31 42))
$pDarkCardBorder = New-Object System.Drawing.Pen((New-Color 51 60 78), 1.5)
$bLightText = New-Object System.Drawing.SolidBrush((New-Color 241 245 249))

function Draw-CinemaSubtitle($g, [float]$imgX, [float]$imgY, [float]$imgW, [float]$imgH, [string]$text, $font, [bool]$isTitle = $false) {
  if (-not $text) { return }
  $sz = $g.MeasureString($text, $font)
  $tx = $imgX + ($imgW - $sz.Width) / 2.0
  $ty = if ($isTitle) { $imgY + $imgH * 0.16 } else { $imgY + $imgH * 0.84 }
  $pillAlpha = if ($isTitle) { 155 } else { 125 }
  $bSh = New-Object System.Drawing.SolidBrush((New-Color 0 0 0 185))
  $bPill = New-Object System.Drawing.SolidBrush((New-Color 15 18 26 $pillAlpha))
  Fill-RoundedRect $g $bPill ($tx - 12) ($ty - 4) ($sz.Width + 24) ($sz.Height + 6) 10
  $g.DrawString($text, $font, $bSh, ($tx + 1.5), ($ty + 1.5))
  $g.DrawString($text, $font, $bWhite, $tx, $ty)
  $bSh.Dispose()
  $bPill.Dispose()
}

# 3. Multi-Shot 9:16 Brickfilm Storyboard Sheets + Stop-Motion GIF & MP4 (stepped 12fps-style cadence inside 24fps H.264)
foreach ($case in $manifest.cases) {
  $shotCount = $case.shots.Count
  if ($shotCount -lt 1) { continue }
  $lastShotIdx = $shotCount - 1
  if (-not (Test-Path (Join-Path $rawDir ($case.prefix + "_shot_" + $lastShotIdx + ".png")))) { continue }

  $cols = if ($shotCount -eq 6) { 3 } else { [Math]::Min(4, $shotCount) }
  $rows = [Math]::Ceiling($shotCount / [double]$cols)
  $boardW = 24 + $cols * 340
  $boardH = 20 + $rows * 628
  $isDark = [bool]$case.darkBoard
  $isCinema = [bool]$case.cinemaMode

  foreach ($lang in @("zh", "en")) {
    if ($lang -eq "zh" -and -not $case.sheetZh) { continue }
    if ($lang -eq "en" -and -not $case.sheetEn) { continue }

    $bmp = New-Object System.Drawing.Bitmap([int]$boardW, [int]$boardH)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $bgBrush = if ($isDark) { $bDarkSlateBg } else { $bBg }
    $cardBrush = if ($isDark) { $bDarkCard } else { $bCard }
    $cardPen = if ($isDark) { $pDarkCardBorder } else { $pCardBorder }
    $g.FillRectangle($bgBrush, 0, 0, [int]$boardW, [int]$boardH)

    $fontLabel = if ($lang -eq "zh") { $fLabelZh } else { $fLabelEn }
    $fontSub = if ($lang -eq "zh") { $fSubZh } else { $fSubEn }
    $fontTit = if ($lang -eq "zh") { $fTitleZh } else { $fTitleEn }
    $textBrush = if ($isDark) { $bLightText } else { $bDarkText }

    for ($s = 0; $s -lt $shotCount; $s++) {
      $sh = $case.shots[$s]
      $cIdx = $s % $cols
      $rIdx = [Math]::Floor($s / $cols)
      $sx = 20 + $cIdx * 340
      $sy = 18 + $rIdx * 626
      Fill-RoundedRect $g $cardBrush $sx $sy 324 612 14
      Draw-RoundedRect $g $cardPen $sx $sy 324 612 14

      $rawShotPath = Join-Path $rawDir ($case.prefix + "_shot_" + $s + ".png")
      $img = [System.Drawing.Image]::FromFile($rawShotPath)
      $chatText = $sh.chatEn
      $subText = if ($lang -eq "zh" -and $sh.subtitleZh) { $sh.subtitleZh } else { $sh.subtitleEn }
      $isTit = [bool]$sh.titleOverlay
      $bx = if ($sh.bubbleX) { [float]$sh.bubbleX } else { 160.0 }
      $by = if ($sh.bubbleY) { [float]$sh.bubbleY } else { 38.0 }

      if ($lang -eq "en" -and $sh.savePath) {
        $shotBmp = New-Object System.Drawing.Bitmap(360, 640)
        $sg = [System.Drawing.Graphics]::FromImage($shotBmp)
        $sg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $sg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
        $sg.DrawImage($img, 0, 0, 360, 640)
        if ($isCinema -and $subText) {
          $fEnUse = if ($isTit) { $fTitleEn } else { $fSubEn }
          Draw-CinemaSubtitle $sg 0 0 360 640 $subText $fEnUse $isTit
        } elseif ($chatText) {
          Draw-BrickComicBubble $sg ($bx * 1.1) ($by * 1.1) $chatText $fBubbleEn
        }
        $shotBmp.Save($sh.savePath, [System.Drawing.Imaging.ImageFormat]::Png)
        $sg.Dispose()
        $shotBmp.Dispose()
      }

      $g.DrawImage($img, ($sx + 6), ($sy + 6), 312, 554)
      $img.Dispose()

      if ($isCinema -and $subText) {
        $fBoardUse = if ($isTit) { $fontTit } else { $fontSub }
        Draw-CinemaSubtitle $g ($sx + 6) ($sy + 6) 312 554 $subText $fBoardUse $isTit
      } elseif ($chatText) {
        Draw-BrickComicBubble $g ($sx + $bx) ($sy + $by) $chatText $fBubbleEn
      }

      $label = if ($lang -eq "zh") { $sh.labelZh } else { $sh.labelEn }
      $lsz = $g.MeasureString($label, $fontLabel)
      $g.DrawString($label, $fontLabel, $textBrush, ($sx + (324 - $lsz.Width) / 2), ($sy + 570))
    }

    $outSheet = if ($lang -eq "zh") { $case.sheetZh } else { $case.sheetEn }
    $bmp.Save($outSheet, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $case.sheetDefault) {
      $bmp.Save($case.sheetDefault, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $g.Dispose()
    $bmp.Dispose()
  }

  $framesPerShot = if ($case.framesPerShot) { [int]$case.framesPerShot } else { 8 }
  $padWidth = if ($case.framePadWidth) { [int]$case.framePadWidth } else { 2 }
  $padFmt = "0" * $padWidth
  $totalFrames = if ($case.totalFrames) { [int]$case.totalFrames } else { $shotCount * $framesPerShot }
  $lastAnimName = $case.prefix + "_anim_" + ($totalFrames - 1).ToString($padFmt) + ".png"

  if (Test-Path (Join-Path $rawDir $lastAnimName)) {
    $hudDir = Join-Path $rawDir ("hud_" + $case.prefix)
    New-Item -ItemType Directory -Force -Path $hudDir | Out-Null

    $shotIndexByFrame = New-Object int[] $totalFrames
    $cursorF = 0
    for ($si = 0; $si -lt $shotCount; $si++) {
      $fc = if ($case.shots[$si].frameCount) { [int]$case.shots[$si].frameCount } else { $framesPerShot }
      for ($k = 0; $k -lt $fc -and $cursorF -lt $totalFrames; $k++) {
        $shotIndexByFrame[$cursorF] = $si
        $cursorF++
      }
    }
    while ($cursorF -lt $totalFrames) {
      $shotIndexByFrame[$cursorF] = $shotCount - 1
      $cursorF++
    }

    for ($f = 0; $f -lt $totalFrames; $f++) {
      $sIdx = $shotIndexByFrame[$f]
      $sh = $case.shots[$sIdx]
      $bx = if ($sh.bubbleX) { [float]$sh.bubbleX } else { 160.0 }
      $by = if ($sh.bubbleY) { [float]$sh.bubbleY } else { 38.0 }
      $fname = $case.prefix + "_anim_" + $f.ToString($padFmt) + ".png"
      $srcImg = [System.Drawing.Image]::FromFile((Join-Path $rawDir $fname))
      $fw = $srcImg.Width
      $fh = $srcImg.Height
      $centerPx = $srcImg.GetPixel([int]($fw / 2), [int]($fh / 2))
      $isBlackBeat = ($centerPx.R -lt 14 -and $centerPx.G -lt 14 -and $centerPx.B -lt 18)
      $scaleX = $fw / 324.0
      $scaleY = $fh / 576.0
      $frameBmp = New-Object System.Drawing.Bitmap($fw, $fh)
      $fg = [System.Drawing.Graphics]::FromImage($frameBmp)
      $fg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $fg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
      $fg.DrawImage($srcImg, 0, 0, $fw, $fh)
      $srcImg.Dispose()

      if (-not $isBlackBeat) {
        if ($isCinema -and $sh.subtitleEn) {
          $isTit = [bool]$sh.titleOverlay
          $fAnimUse = if ($isTit) { $fTitleEn } else { $fSubEn }
          Draw-CinemaSubtitle $fg 0 0 $fw $fh $sh.subtitleEn $fAnimUse $isTit
        } elseif ($sh.chatEn) {
          Draw-BrickComicBubble $fg ($bx * $scaleX) ($by * $scaleY) $sh.chatEn $fBubbleEn
        }
      }

      $outFrame = Join-Path $hudDir ("frame_" + $f.ToString($padFmt) + ".png")
      $frameBmp.Save($outFrame, [System.Drawing.Imaging.ImageFormat]::Png)
      $fg.Dispose()
      $frameBmp.Dispose()
    }

    $inFps = if ($case.inFps) { [string]$case.inFps } else { "8" }
    $inPattern = Join-Path $hudDir ("frame_%0" + $padWidth + "d.png")
    $palPath = Join-Path $hudDir "palette.png"
    & ffmpeg -y -loglevel error -framerate $inFps -i $inPattern -vf "scale=270:480:flags=lanczos,palettegen=max_colors=160" $palPath
    & ffmpeg -y -loglevel error -framerate $inFps -i $inPattern -i $palPath -lavfi "scale=270:480:flags=lanczos[s];[s][1:v]paletteuse=dither=floyd_steinberg" $case.gifPath
    if ($case.wavPath -and (Test-Path $case.wavPath)) {
      & ffmpeg -y -loglevel error -framerate $inFps -i $inPattern -i $case.wavPath -c:v libx264 -crf 18 -pix_fmt yuv420p -vf "scale=540:960:flags=lanczos,fps=24" -c:a aac -b:a 128k -shortest $case.mp4Path
    } else {
      $durSec = [Math]::Max(4, [Math]::Round($totalFrames / [double]$inFps))
      & ffmpeg -y -loglevel error -framerate $inFps -i $inPattern -f lavfi -i ("sine=frequency=520:beep_factor=4:duration=" + $durSec) -c:v libx264 -crf 18 -pix_fmt yuv420p -vf "scale=540:960:flags=lanczos,fps=24" -c:a aac -b:a 96k -shortest $case.mp4Path
    }
  }
}

# 4. Optional A/B Side-by-Side Comparison Board
if ($manifest.abComparison -and (Test-Path $manifest.abComparison.leftShot) -and (Test-Path $manifest.abComparison.rightShot)) {
  $ab = $manifest.abComparison
  foreach ($lang in @("zh", "en")) {
    $bmp = New-Object System.Drawing.Bitmap(1360, 680)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $g.FillRectangle($bBg, 0, 0, 1360, 680)
    $font = if ($lang -eq "zh") { $fLabelZh } else { $fLabelEn }

    $sides = @(
      @{ x = 24; img = $ab.leftShot; title = if ($lang -eq "zh") { $ab.leftLabelZh } else { $ab.leftLabelEn }; r = 180; g = 83; b = 9 },
      @{ x = 696; img = $ab.rightShot; title = if ($lang -eq "zh") { $ab.rightLabelZh } else { $ab.rightLabelEn }; r = 5; g = 150; b = 105 }
    )
    foreach ($sd in $sides) {
      Fill-RoundedRect $g $bCard $sd.x 20 640 640 16
      $col = New-Color $sd.r $sd.g $sd.b
      $pen = New-Object System.Drawing.Pen($col, 2.5)
      Draw-RoundedRect $g $pen $sd.x 20 640 640 16
      $pen.Dispose()

      $im = [System.Drawing.Image]::FromFile($sd.img)
      $g.DrawImage($im, ($sd.x + 150), 32, 340, 560)
      $im.Dispose()

      $bBadge = New-Object System.Drawing.SolidBrush($col)
      Fill-RoundedRect $g $bBadge ($sd.x + 28) 606 584 38 10
      $tsz = $g.MeasureString($sd.title, $font)
      $g.DrawString($sd.title, $font, $bWhite, ($sd.x + 28 + (584 - $tsz.Width) / 2), 614)
      $bBadge.Dispose()
    }

    $outPath = if ($lang -eq "zh") { $ab.outZh } else { $ab.outEn }
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($lang -eq "en" -and $ab.outDefault) {
      $bmp.Save($ab.outDefault, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $g.Dispose()
    $bmp.Dispose()
  }
}

Write-Output "All bilingual brickfilm boards, keyframes, GIFs, and MP4s generated!"

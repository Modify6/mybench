# ============================================================
# make-icons.ps1 — 生成 PWA 所需的 PNG 图标（无外部依赖）
# 用法: powershell -ExecutionPolicy Bypass -File tools/make-icons.ps1
# ============================================================

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'app\icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-MyBenchIcon {
    param(
        [int]$Size,
        [string]$Path,
        [double]$Scale = 1.0
    )

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

    # 背景
    $rect = New-Object System.Drawing.Rectangle(0, 0, $Size, $Size)
    $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(255, 12, 20, 36),
        [System.Drawing.Color]::FromArgb(255, 4, 6, 12),
        45.0)
    $g.FillRectangle($bg, $rect)

    # 中心缩放到安全区
    $g.TranslateTransform([float]($Size / 2), [float]($Size / 2))
    $g.ScaleTransform([float]$Scale, [float]$Scale)
    $g.TranslateTransform([float](-$Size / 2), [float](-$Size / 2))

    $k = $Size / 512.0

    # 光晕
    $haloPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $haloPath.AddEllipse([float](56 * $k), [float](-60 * $k), [float](400 * $k), [float](400 * $k))
    $halo = New-Object System.Drawing.Drawing2D.PathGradientBrush($haloPath)
    $halo.CenterColor = [System.Drawing.Color]::FromArgb(70, 75, 116, 255)
    $halo.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 75, 116, 255))
    $g.FillPath($halo, $haloPath)

    # 棱镜主体
    $tri = New-Object System.Drawing.Drawing2D.GraphicsPath
    $pts = [System.Drawing.PointF[]]@(
        (New-Object System.Drawing.PointF([float](256 * $k), [float](118 * $k))),
        (New-Object System.Drawing.PointF([float](396 * $k), [float](374 * $k))),
        (New-Object System.Drawing.PointF([float](116 * $k), [float](374 * $k)))
    )
    $tri.AddPolygon($pts)

    $fillBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(24, 140, 170, 255))
    $g.FillPath($fillBrush, $tri)

    $gradPen = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(255, 78, 224, 255),
        [System.Drawing.Color]::FromArgb(255, 255, 110, 199),
        35.0)
    $pen = New-Object System.Drawing.Pen($gradPen, [float](13 * $k))
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $g.DrawPath($pen, $tri)

    # 入射白光
    $whitepen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(215, 215, 228, 255), [float](10 * $k))
    $whitepen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $whitepen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($whitepen, [float](58 * $k), [float](266 * $k), [float](232 * $k), [float](266 * $k))

    # 三条色散光线
    $rays = @(
        @(272, 276, 444, 188, 78, 224, 255),
        @(272, 290, 444, 290, 143, 123, 255),
        @(272, 304, 444, 392, 255, 110, 199)
    )
    foreach ($r in $rays) {
        $p = New-Object System.Drawing.Pen(
            [System.Drawing.Color]::FromArgb(255, $r[4], $r[5], $r[6]),
            [float](11 * $k))
        $p.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
        $p.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
        $g.DrawLine($p, [float]($r[0] * $k), [float]($r[1] * $k), [float]($r[2] * $k), [float]($r[3] * $k))
        $p.Dispose()
    }

    # 出射点（复用白笔的画刷，避免额外的 GDI 对象）
    $g.FillEllipse($whitepen.Brush, [float](247 * $k), [float](275 * $k), [float](18 * $k), [float](18 * $k))

    $g.Dispose()
    $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host ("  created {0} ({1}x{1})" -f (Split-Path -Leaf $Path), $Size)
}

Write-Host 'Generating MyBench icons...'
New-MyBenchIcon -Size 180 -Path (Join-Path $outDir 'icon-180.png')
New-MyBenchIcon -Size 192 -Path (Join-Path $outDir 'icon-192.png')
New-MyBenchIcon -Size 512 -Path (Join-Path $outDir 'icon-512.png')
New-MyBenchIcon -Size 512 -Path (Join-Path $outDir 'icon-maskable-512.png') -Scale 0.78
Write-Host 'Done.'

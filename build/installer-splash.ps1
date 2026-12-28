param(
  [int]$ParentPid = 0,
  [string]$Version = '',
  [int]$IsUpdate = 0,
  [string]$LogoPath = '',
  [string]$DoneFlag = ''
)

$ErrorActionPreference = 'SilentlyContinue'

try {
  Add-Type -AssemblyName PresentationFramework
  Add-Type -AssemblyName PresentationCore
  Add-Type -AssemblyName WindowsBase
} catch {
  exit 0
}

$aGrave = [char]0x00E0
$eAcute = [char]0x00E9
$eCirc = [char]0x00EA
$ellipsis = [char]0x2026
$middot = [char]0x00B7
$apos = [char]0x2019

$titleText = 'Aero Browser'
$subText = if ($IsUpdate -eq 1) {
  if ($Version) { "Mise $aGrave jour vers la version $Version$ellipsis" } else { "Mise $aGrave jour en cours$ellipsis" }
} else {
  if ($Version) { "Installation de la version $Version$ellipsis" } else { "Installation en cours$ellipsis" }
}
$verPill = if ($Version) { "v$Version" } else { '' }

$safeTitle = [System.Security.SecurityElement]::Escape($titleText)
$safeSub = [System.Security.SecurityElement]::Escape($subText)
$safeVer = [System.Security.SecurityElement]::Escape($verPill)

$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="$safeTitle"
        Width="440"
        Height="252"
        WindowStartupLocation="CenterScreen"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        ResizeMode="NoResize"
        Topmost="True"
        ShowInTaskbar="False">
  <Grid Margin="18">
    <Border x:Name="Card"
            Background="#0A0A0D"
            BorderBrush="#22FFFFFF"
            BorderThickness="1"
            CornerRadius="21">
      <Border.Effect>
        <DropShadowEffect BlurRadius="28" ShadowDepth="8" Direction="270" Color="#000000" Opacity="0.62"/>
      </Border.Effect>
      <Grid Margin="26,21,26,24">
        <Grid.RowDefinitions>
          <RowDefinition Height="Auto"/>
          <RowDefinition Height="*"/>
          <RowDefinition Height="Auto"/>
        </Grid.RowDefinitions>

        <!-- Version pill top-right -->
        <Grid Grid.Row="0">
          <Border HorizontalAlignment="Right"
                  VerticalAlignment="Center"
                  Background="Transparent"
                  Padding="0"
                  x:Name="VerBadge">
            <TextBlock Text="$safeVer"
                       FontFamily="Segoe UI Variable Display, Segoe UI"
                       FontSize="11"
                       FontWeight="SemiBold"
                       Foreground="#88FFFFFF"/>
          </Border>
        </Grid>

        <!-- Centered Aero brand + status -->
        <StackPanel Grid.Row="1" VerticalAlignment="Center" HorizontalAlignment="Center" Margin="0,-6,0,0">
          <Image x:Name="LogoImage"
                 Width="46"
                 Height="46"
                 Stretch="Uniform"
                 HorizontalAlignment="Center"
                 RenderOptions.BitmapScalingMode="HighQuality"
                 Margin="0,0,0,13"/>
          <TextBlock Text="$safeTitle"
                     FontFamily="Segoe UI Variable Display, Segoe UI"
                     FontSize="20"
                     FontWeight="SemiBold"
                     Foreground="#FFFFFF"
                     HorizontalAlignment="Center"/>
          <TextBlock x:Name="SubtitleText"
                     Text="$safeSub"
                     FontFamily="Segoe UI Variable Display, Segoe UI"
                     FontSize="12.5"
                     Foreground="#99FFFFFF"
                     HorizontalAlignment="Center"
                     Margin="0,5,0,0"/>
        </StackPanel>

        <!-- Progress bar + step caption -->
        <StackPanel Grid.Row="2">
          <Grid Margin="0,0,0,8">
            <TextBlock x:Name="StepText"
                       Text="Pr&#233;paration&#8230;"
                       FontFamily="Segoe UI Variable Display, Segoe UI"
                       FontSize="11.5"
                       Foreground="#88FFFFFF"
                       HorizontalAlignment="Left"/>
            <TextBlock x:Name="PctText"
                       Text="0%"
                       FontFamily="Segoe UI Variable Display, Segoe UI"
                       FontSize="11.5"
                       FontWeight="SemiBold"
                       Foreground="#CCFFFFFF"
                       HorizontalAlignment="Right"/>
          </Grid>
          <Grid Height="4">
            <Border Background="#1B1B22" CornerRadius="2"/>
            <Border x:Name="ProgressFill"
                    Background="#FFFFFF"
                    CornerRadius="2"
                    HorizontalAlignment="Left"
                    Width="0"/>
          </Grid>
        </StackPanel>
      </Grid>
    </Border>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader ([xml]$xaml)
$window = [Windows.Markup.XamlReader]::Load($reader)

$card = $window.FindName('Card')
$logoImg = $window.FindName('LogoImage')
$verBadge = $window.FindName('VerBadge')
$stepText = $window.FindName('StepText')
$pctText = $window.FindName('PctText')
$fill = $window.FindName('ProgressFill')

if (-not $verPill -and $verBadge) {
  $verBadge.Visibility = 'Collapsed'
}

if ($LogoPath -and (Test-Path -LiteralPath $LogoPath)) {
  try {
    $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
    $bmp.BeginInit()
    $bmp.UriSource = New-Object System.Uri($LogoPath, [System.UriKind]::Absolute)
    $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
    $bmp.EndInit()
    $bmp.Freeze()
    $logoImg.Source = $bmp
    $window.Icon = $bmp
  } catch {}
}

$card.Add_MouseLeftButtonDown({
  try { $window.DragMove() } catch {}
})

$trackWidth = 352.0
$progress = 4.0
$finishing = $false
$finishTicks = 0
$elapsedMs = 0

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(120)
$timer.Add_Tick({
  $script:elapsedMs += 120

  # Safety: close automatically if parent NSIS installer exited
  if ($ParentPid -gt 0) {
    $proc = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
    if (-not $proc) {
      $timer.Stop()
      $window.Close()
      return
    }
  }

  $doneExists = $false
  if ($DoneFlag) {
    $doneExists = Test-Path -LiteralPath $DoneFlag
  }

  if (-not $script:finishing -and $doneExists) {
    $script:finishing = $true
    $script:progress = 100.0
    $stepText.Text = "Pr$eCirc" + "t $middot Lancement d$apos" + "Aero$ellipsis"
    $pctText.Text = '100%'
    $fill.Width = $trackWidth
    $script:finishTicks = 0
    return
  }

  if ($script:finishing) {
    $script:finishTicks++
    if ($script:finishTicks -ge 3) {
      $nextOp = [Math]::Max(0.0, $window.Opacity - 0.18)
      $window.Opacity = $nextOp
      if ($nextOp -le 0.02) {
        $timer.Stop()
        $window.Close()
      }
    }
    return
  }

  # Asymptotic smooth progress up to 92% while NSIS extracts & installs
  $remaining = 92.0 - $script:progress
  $script:progress = [Math]::Min(92.0, $script:progress + [Math]::Max(0.35, $remaining * 0.045))
  $shownPct = [int][Math]::Round($script:progress)
  $fill.Width = [Math]::Max(6.0, ($trackWidth * $script:progress / 100.0))
  $pctText.Text = "$shownPct%"

  if ($script:progress -lt 20) {
    $stepText.Text = "Pr$eAcute" + "paration$ellipsis"
  } elseif ($script:progress -lt 74) {
    $stepText.Text = "Installation des composants$ellipsis"
  } else {
    $stepText.Text = "Finalisation$ellipsis"
  }
})

$window.Add_Loaded({
  $fill.Width = [Math]::Max(6.0, ($trackWidth * $script:progress / 100.0))
  $pctText.Text = '4%'
  $timer.Start()
})

$null = $window.ShowDialog()

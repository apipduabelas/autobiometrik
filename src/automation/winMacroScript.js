// Embedded PowerShell + .NET Win32 & UIAutomation macro script.
// Written to a temporary .ps1 file at runtime and cleaned up immediately.

const WIN_MACRO_PS1 = String.raw`
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential)]
public struct WIN_RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
}

public static class WinMacroNative {
    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();

    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool BlockInput(bool fBlockIt);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out WIN_RECT lpRect);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    public static string GetTitle(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return "";
        StringBuilder sb = new StringBuilder(256);
        GetWindowText(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);

    [DllImport("user32.dll")]
    public static extern bool AllowSetForegroundWindow(int dwProcessId);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern IntPtr SetFocus(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);

    private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
    private static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_SHOWWINDOW = 0x0040;
    private const byte VK_MENU = 0x12; // ALT key
    private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
    private const uint KEYEVENTF_KEYUP = 0x0002;

    public static void LeftClick(int x, int y) {
        SetCursorPos(x, y);
        System.Threading.Thread.Sleep(50);
        mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); // MOUSEEVENTF_LEFTDOWN
        System.Threading.Thread.Sleep(40);
        mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero); // MOUSEEVENTF_LEFTUP
    }

    public static bool ForceForeground(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return false;

        // Matikan batas waktu kunci fokus Windows sementara (SPI_SETFOREGROUNDLOCKTIMEOUT = 0x2001)
        SystemParametersInfo(0x2001, 0, IntPtr.Zero, 0);
        AllowSetForegroundWindow(-1); // ASFW_ANY

        if (IsIconic(hWnd)) {
            ShowWindow(hWnd, 9); // SW_RESTORE
        } else {
            ShowWindow(hWnd, 5); // SW_SHOW
        }

        // Set sebagai HWND_TOPMOST agar secara visual WAJIB tampil di atas browser (Chrome/Edge)
        SetWindowPos(hWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);

        if (GetForegroundWindow() == hWnd) return true;

        // Simulasi tekan-lepas ALT agar Windows mengizinkan proses background mengambil alih Foreground Lock dari Chrome
        keybd_event(VK_MENU, 0, KEYEVENTF_EXTENDEDKEY, UIntPtr.Zero);
        keybd_event(VK_MENU, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, UIntPtr.Zero);

        IntPtr fgWnd = GetForegroundWindow();
        uint currentThread = GetCurrentThreadId();
        uint dummyPid1 = 0;
        uint dummyPid2 = 0;
        uint fgThread = fgWnd != IntPtr.Zero ? GetWindowThreadProcessId(fgWnd, out dummyPid1) : 0;
        uint targetThread = GetWindowThreadProcessId(hWnd, out dummyPid2);

        bool attachedFg = false;
        bool attachedTarget = false;
        try {
            if (fgThread != 0 && fgThread != currentThread) {
                attachedFg = AttachThreadInput(currentThread, fgThread, true);
            }
            if (targetThread != 0 && targetThread != currentThread && targetThread != fgThread) {
                attachedTarget = AttachThreadInput(currentThread, targetThread, true);
            }

            BringWindowToTop(hWnd);
            ShowWindow(hWnd, 5);
            SetForegroundWindow(hWnd);
            SetFocus(hWnd);
        } finally {
            if (attachedTarget) AttachThreadInput(currentThread, targetThread, false);
            if (attachedFg) AttachThreadInput(currentThread, fgThread, false);
        }

        // Jika Chrome masih menahan fokus input, gunakan trik Minimize -> Restore + SwitchToThisWindow
        if (GetForegroundWindow() != hWnd) {
            ShowWindow(hWnd, 6); // SW_MINIMIZE
            System.Threading.Thread.Sleep(60);
            ShowWindow(hWnd, 9); // SW_RESTORE
            System.Threading.Thread.Sleep(60);
            SwitchToThisWindow(hWnd, true);
            SetForegroundWindow(hWnd);
        }

        // Biarkan tetap HWND_TOPMOST selama makro berjalan agar Chrome tidak bisa menutupinya saat merender respons HTTP
        SetWindowPos(hWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);

        return GetForegroundWindow() == hWnd;
    }

    public static void ReleaseTopMostKeepFront(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
        // Lepas status always-on-top di akhir makro setelah fokus dikunci penuh pada aplikasi biometrik
        SetWindowPos(hWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        SetWindowPos(hWnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
    }
}
"@

function Activate-TargetWindow {
    param([IntPtr]$Handle)
    if ($Handle -eq [IntPtr]::Zero -or -not [WinMacroNative]::IsWindow($Handle)) {
        return $false
    }
    $winPid = [uint32]0
    [WinMacroNative]::GetWindowThreadProcessId($Handle, [ref]$winPid) | Out-Null
    if ($winPid -gt 0) {
        try {
            $wshell = New-Object -ComObject WScript.Shell
            [void]$wshell.AppActivate([int]$winPid)
        } catch {}
        try {
            [Microsoft.VisualBasic.Interaction]::AppActivate([int]$winPid)
        } catch {}
    }
    return [WinMacroNative]::ForceForeground($Handle)
}

function Escape-SendKeys {
    param([string]$Text)
    if ([string]::IsNullOrEmpty($Text)) { return '' }
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $Text.ToCharArray()) {
        switch ($ch) {
            '+' { [void]$sb.Append('{+}') }
            '^' { [void]$sb.Append('{^}') }
            '%' { [void]$sb.Append('{%}') }
            '~' { [void]$sb.Append('{~}') }
            '(' { [void]$sb.Append('{(}') }
            ')' { [void]$sb.Append('{)}') }
            '{' { [void]$sb.Append('{{}') }
            '}' { [void]$sb.Append('{}}') }
            '[' { [void]$sb.Append('{[}') }
            ']' { [void]$sb.Append('{]}') }
            default { [void]$sb.Append($ch) }
        }
    }
    return $sb.ToString()
}

function Find-TargetWindow {
    param(
        [int]$TargetPid,
        [string]$ProcessName,
        [string]$TitlePattern,
        [int]$TimeoutMs
    )
    $ignoredFallbackProcs = '^(?i)(chrome|msedge|firefox|brave|opera|vivaldi|iexplore|autobiometrik|electron|code|antigravity.*|powershell|pwsh|cmd|windowsterminal|explorer)$'
    $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
    while ((Get-Date) -lt $deadline) {
        if (-not [string]::IsNullOrWhiteSpace($ProcessName)) {
            $procs = Get-Process -Name $ProcessName -ErrorAction SilentlyContinue
            foreach ($p in $procs) {
                if ($p.MainWindowHandle -ne [IntPtr]::Zero -and [WinMacroNative]::IsWindowVisible($p.MainWindowHandle)) {
                    return $p.MainWindowHandle
                }
            }
        }

        if ($TargetPid -gt 0) {
            try {
                $p = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
                if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero -and [WinMacroNative]::IsWindowVisible($p.MainWindowHandle)) {
                    return $p.MainWindowHandle
                }
            } catch {}
        }

        # Hanya gunakan fallback TitlePattern jika proses target (ProcessName/TargetPid) sudah tidak ditemukan
        # (misalnya exe launcher yang melahirkan proses anak dengan nama berbeda), dan selalu abaikan browser/IDE.
        $targetProcStillAlive = $false
        if (-not [string]::IsNullOrWhiteSpace($ProcessName)) {
            if (Get-Process -Name $ProcessName -ErrorAction SilentlyContinue) {
                $targetProcStillAlive = $true
            }
        }
        if (-not $targetProcStillAlive -and $TargetPid -gt 0) {
            if (Get-Process -Id $TargetPid -ErrorAction SilentlyContinue) {
                $targetProcStillAlive = $true
            }
        }

        if (-not $targetProcStillAlive -and -not [string]::IsNullOrWhiteSpace($TitlePattern)) {
            $byTitle = Get-Process -ErrorAction SilentlyContinue | Where-Object {
                $_.ProcessName -notmatch $ignoredFallbackProcs -and
                $_.MainWindowHandle -ne [IntPtr]::Zero -and
                $_.MainWindowTitle -match $TitlePattern -and
                [WinMacroNative]::IsWindowVisible($_.MainWindowHandle)
            }
            if ($byTitle) {
                return (@($byTitle)[0]).MainWindowHandle
            }
        }

        Start-Sleep -Milliseconds 200
    }
    return [IntPtr]::Zero
}

function Get-EditText {
    param($Element)
    try {
        $vp = $null
        if ($Element.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
            return [string]$vp.Current.Value
        }
    } catch {}
    return ''
}

function Get-VisibleEdits {
    param([IntPtr]$Handle)
    $list = @()
    if ($Handle -eq [IntPtr]::Zero -or -not [WinMacroNative]::IsWindow($Handle)) {
        return $list
    }
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($Handle)
        if (-not $root) { return $list }

        $condEdit = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Edit
        )
        $condEnabled = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::IsEnabledProperty,
            $true
        )
        $cond = New-Object System.Windows.Automation.AndCondition($condEdit, $condEnabled)
        $found = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)

        for ($i = 0; $i -lt $found.Count; $i++) {
            $el = $found.Item($i)
            try {
                $rect = $el.Current.BoundingRectangle
                if (-not $el.Current.IsOffscreen -and $rect.Width -gt 10 -and $rect.Height -gt 5) {
                    $list += [PSCustomObject]@{
                        Element = $el
                        Top = [double]$rect.Top
                        Bottom = [double]$rect.Bottom
                        Left = [double]$rect.Left
                        CenterX = [int]($rect.Left + ($rect.Width / 2))
                        CenterY = [int]($rect.Top + ($rect.Height / 2))
                        Name = [string]$el.Current.Name
                        AutomationId = [string]$el.Current.AutomationId
                    }
                }
            } catch {}
        }
    } catch {}

    return @($list | Sort-Object Top, Left)
}

function Get-VisibleButtons {
    param([IntPtr]$Handle)
    $list = @()
    if ($Handle -eq [IntPtr]::Zero -or -not [WinMacroNative]::IsWindow($Handle)) {
        return $list
    }
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($Handle)
        if (-not $root) { return $list }

        $condBtn = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Button
        )
        $condEnabled = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::IsEnabledProperty,
            $true
        )
        $cond = New-Object System.Windows.Automation.AndCondition($condBtn, $condEnabled)
        $found = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)

        for ($i = 0; $i -lt $found.Count; $i++) {
            $btn = $found.Item($i)
            try {
                $rect = $btn.Current.BoundingRectangle
                if (-not $btn.Current.IsOffscreen -and $rect.Width -gt 15 -and $rect.Height -gt 10) {
                    $list += [PSCustomObject]@{
                        Element = $btn
                        Top = [double]$rect.Top
                        Left = [double]$rect.Left
                        Width = [double]$rect.Width
                        Height = [double]$rect.Height
                        CenterX = [int]($rect.Left + ($rect.Width / 2))
                        CenterY = [int]($rect.Top + ($rect.Height / 2))
                        Name = [string]$btn.Current.Name
                        AutomationId = [string]$btn.Current.AutomationId
                    }
                }
            } catch {}
        }
    } catch {}

    return @($list | Sort-Object Top, Left)
}

function Set-EditValue {
    param(
        [IntPtr]$WindowHandle,
        $EditInfo,
        [string]$Text,
        [int]$IntervalMs
    )
    if ($WindowHandle -ne [IntPtr]::Zero) {
        [WinMacroNative]::ForceForeground($WindowHandle) | Out-Null
    }
    $el = $EditInfo.Element
    $usedValuePattern = $false

    try {
        $vp = $null
        if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
            if (-not $vp.Current.IsReadOnly) {
                $vp.SetValue($Text)
                Start-Sleep -Milliseconds ([Math]::Max($IntervalMs, 80))
                $usedValuePattern = $true
            }
        }
    } catch {
        $usedValuePattern = $false
    }

    if (-not $usedValuePattern) {
        try { $el.SetFocus() } catch {}
        [WinMacroNative]::LeftClick($EditInfo.CenterX, $EditInfo.CenterY)
        Start-Sleep -Milliseconds ([Math]::Max($IntervalMs, 80))
        [System.Windows.Forms.SendKeys]::SendWait('^a{BACKSPACE}')
        Start-Sleep -Milliseconds 60
        $escaped = Escape-SendKeys -Text $Text
        if (-not [string]::IsNullOrEmpty($escaped)) {
            [System.Windows.Forms.SendKeys]::SendWait($escaped)
        }
        Start-Sleep -Milliseconds ([Math]::Max($IntervalMs, 80))
    }

    return $usedValuePattern
}

function Click-LoginButton {
    param(
        [IntPtr]$Handle,
        [double]$PasswordBottomY,
        $DetailsList
    )
    $buttons = @(Get-VisibleButtons -Handle $Handle)
    $btnNames = @($buttons | ForEach-Object { if ($_.Name) { $_.Name } else { $_.AutomationId } })
    if ($btnNames.Count -gt 0) {
        $DetailsList.Add("buttons=[$($btnNames -join '|')]")
    }

    # Abaikan tombol kontrol jendela (Minimize/Maximize/Close/Batal/Exit)
    $candidates = @($buttons | Where-Object {
        $n = ($_.Name + ' ' + $_.AutomationId)
        $n -notmatch '(?i)(minimize|maximize|restore|close|tutup|batal|cancel|keluar|exit|system)'
    })

    # Prioritas 1: tombol dengan nama/id cocok Login/Masuk/Sign/Submit/OK
    $targetBtn = $candidates | Where-Object {
        ($_.Name -match '(?i)(login|masuk|sign\s*in|submit|verif|ok)') -or
        ($_.AutomationId -match '(?i)(login|masuk|submit|btnlogin|btnmasuk)')
    } | Select-Object -First 1

    # Prioritas 2: tombol pertama di bawah kolom password
    if (-not $targetBtn -and $PasswordBottomY -gt 0) {
        $targetBtn = $candidates | Where-Object { $_.Top -ge ($PasswordBottomY - 5) } | Select-Object -First 1
    }

    # Prioritas 3: tombol terakhir yang bukan tombol jendela
    if (-not $targetBtn -and $candidates.Count -gt 0) {
        $targetBtn = $candidates[$candidates.Count - 1]
    }

    if ($targetBtn) {
        [WinMacroNative]::ForceForeground($Handle) | Out-Null
        Start-Sleep -Milliseconds 100
        # Klik fisik di titik tengah tombol (paling andal untuk PyQt5/Frista & WinForms/After.exe)
        [WinMacroNative]::LeftClick($targetBtn.CenterX, $targetBtn.CenterY)
        $DetailsList.Add("login_btn_clicked=$($targetBtn.Name)")
        return $true
    }

    return $false
}

$warnings = New-Object System.Collections.Generic.List[string]
$details = New-Object System.Collections.Generic.List[string]
$inputBlocked = $false

try {
    [WinMacroNative]::SetProcessDPIAware() | Out-Null
    $payloadB64 = $env:AUTOBIOMETRIK_PAYLOAD_B64
    if ([string]::IsNullOrWhiteSpace($payloadB64)) {
        throw "Payload makro kosong (AUTOBIOMETRIK_PAYLOAD_B64 tidak diset)."
    }

    $jsonText = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($payloadB64))
    $payload = $jsonText | ConvertFrom-Json

    $targetPid = if ($payload.pid) { [int]$payload.pid } else { 0 }
    $processName = if ($payload.processName) { [string]$payload.processName } else { '' }
    $titlePattern = if ($payload.titlePattern) { [string]$payload.titlePattern } else { '' }
    $waitWindowMs = if ($payload.waitWindowMs) { [int]$payload.waitWindowMs } else { 10000 }
    $shouldBlock = [bool]$payload.blockInput
    $intervalMs = if ($payload.keyIntervalMs) { [int]$payload.keyIntervalMs } else { 150 }

    $hwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs $waitWindowMs
    if ($hwnd -eq [IntPtr]::Zero) {
        $warnings.Add("Jendela aplikasi ($processName) belum terdeteksi dalam $waitWindowMs ms, mencoba melanjutkan ke jendela aktif.")
    } else {
        $fgOk = Activate-TargetWindow -Handle $hwnd
        $details.Add("window_detected")
        $details.Add("fg=$fgOk")
    }

    foreach ($step in $payload.steps) {
        $action = [string]$step.action
        switch ($action) {
            'wait' {
                $ms = if ($step.ms) { [int]$step.ms } else { 200 }
                if ($ms -gt 0) { Start-Sleep -Milliseconds $ms }
            }
            'focus' {
                $freshHwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs 3000
                if ($freshHwnd -ne [IntPtr]::Zero) {
                    $hwnd = $freshHwnd
                }
                if ($hwnd -ne [IntPtr]::Zero) {
                    Activate-TargetWindow -Handle $hwnd | Out-Null
                }
            }
            'smartLogin' {
                $freshHwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs 5000
                if ($freshHwnd -ne [IntPtr]::Zero) { $hwnd = $freshHwnd }
                if ($hwnd -ne [IntPtr]::Zero) {
                    Activate-TargetWindow -Handle $hwnd | Out-Null
                    Start-Sleep -Milliseconds 250
                }

                if ($shouldBlock -and -not $inputBlocked) {
                    if ([WinMacroNative]::BlockInput($true)) {
                        $inputBlocked = $true
                    } else {
                        $warnings.Add("BlockInput tidak aktif (butuh hak akses Administrator). Makro tetap berjalan tanpa blokir input.")
                    }
                }

                try {
                    $u = [string]$step.username
                    $p = [string]$step.password
                    $edits = @(Get-VisibleEdits -Handle $hwnd)

                    # Untuk aplikasi WPF/WinForms (seperti After.exe) yang sedang merender kontrol login,
                    # tunggu sebentar (maks ~2 detik) bila kontrol Edit belum siap saat jendela baru muncul.
                    if ($edits.Count -lt 2 -and -not ($step.loginClickRatioX -and [double]$step.loginClickRatioX -gt 0)) {
                        $editDeadline = (Get-Date).AddMilliseconds(2500)
                        while ((Get-Date) -lt $editDeadline -and $edits.Count -lt 2) {
                            Start-Sleep -Milliseconds 250
                            $freshHwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs 500
                            if ($freshHwnd -ne [IntPtr]::Zero -and $freshHwnd -ne $hwnd) {
                                $hwnd = $freshHwnd
                                [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                            }
                            $edits = @(Get-VisibleEdits -Handle $hwnd)
                        }
                    }

                    if ($edits.Count -ge 2) {
                        $details.Add("login_uia_edits=$($edits.Count)")
                        if (-not [string]::IsNullOrEmpty($u)) {
                            Set-EditValue -WindowHandle $hwnd -EditInfo $edits[0] -Text $u -IntervalMs $intervalMs | Out-Null
                        }
                        if (-not [string]::IsNullOrEmpty($p)) {
                            Set-EditValue -WindowHandle $hwnd -EditInfo $edits[1] -Text $p -IntervalMs $intervalMs | Out-Null
                        }
                        Start-Sleep -Milliseconds ([Math]::Max($intervalMs, 150))

                        # Klik tombol Login secara fisik berdasarkan posisi UIA
                        $clicked = Click-LoginButton -Handle $hwnd -PasswordBottomY $edits[1].Bottom -DetailsList $details
                        if (-not $clicked) {
                            # Fallback: klik kolom password -> ENTER -> lalu TAB + SPACE/ENTER (untuk Frista PyQt5)
                            [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                            [WinMacroNative]::LeftClick($edits[1].CenterX, $edits[1].CenterY)
                            Start-Sleep -Milliseconds 100
                            [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                            Start-Sleep -Milliseconds 250
                            [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
                            Start-Sleep -Milliseconds 120
                            [System.Windows.Forms.SendKeys]::SendWait(' ')
                            Start-Sleep -Milliseconds 80
                            [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                            $details.Add("login_tab_enter_fallback")
                        }
                    } else {
                        $details.Add("login_keyboard_fallback_edits=$($edits.Count)")
                        if ($hwnd -ne [IntPtr]::Zero) {
                            [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                            Start-Sleep -Milliseconds 120
                        }
                        if ($edits.Count -eq 1) {
                            [WinMacroNative]::LeftClick($edits[0].CenterX, $edits[0].CenterY)
                            Start-Sleep -Milliseconds 100
                        }
                        if (-not [string]::IsNullOrEmpty($u)) {
                            [System.Windows.Forms.SendKeys]::SendWait('^a{BACKSPACE}')
                            Start-Sleep -Milliseconds $intervalMs
                            [System.Windows.Forms.SendKeys]::SendWait((Escape-SendKeys -Text $u))
                            Start-Sleep -Milliseconds $intervalMs
                            [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
                            Start-Sleep -Milliseconds $intervalMs
                        }
                        if (-not [string]::IsNullOrEmpty($p)) {
                            [System.Windows.Forms.SendKeys]::SendWait('^a{BACKSPACE}')
                            Start-Sleep -Milliseconds $intervalMs
                            [System.Windows.Forms.SendKeys]::SendWait((Escape-SendKeys -Text $p))
                            Start-Sleep -Milliseconds $intervalMs
                        }

                        # Coba klik tombol Login via UIA terlebih dahulu jika ada
                        $clicked = Click-LoginButton -Handle $hwnd -PasswordBottomY 0 -DetailsList $details
                        if (-not $clicked) {
                            # Jika ada koordinat relatif tombol Login (misal Frista 3.0.2: X=0.50, Y=0.755), klik langsung tombolnya
                            $ratioX = if ($step.loginClickRatioX) { [double]$step.loginClickRatioX } else { 0.0 }
                            $ratioY = if ($step.loginClickRatioY) { [double]$step.loginClickRatioY } else { 0.0 }
                            $rect = New-Object WIN_RECT
                            if ($ratioX -gt 0 -and $ratioY -gt 0 -and $hwnd -ne [IntPtr]::Zero -and [WinMacroNative]::GetWindowRect($hwnd, [ref]$rect)) {
                                $w = $rect.Right - $rect.Left
                                $h = $rect.Bottom - $rect.Top
                                $cx = [int]($rect.Left + ($w * $ratioX))
                                $cy = [int]($rect.Top + ($h * $ratioY))
                                [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                                Start-Sleep -Milliseconds 100
                                [WinMacroNative]::LeftClick($cx, $cy)
                                $details.Add("login_rect_click=($cx,$cy)")
                            } else {
                                [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
                                Start-Sleep -Milliseconds 150
                                [System.Windows.Forms.SendKeys]::SendWait(' ')
                                Start-Sleep -Milliseconds 120
                                [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                                $details.Add("login_kb_tab_space_enter")
                            }
                        }
                    }
                } finally {
                    if ($inputBlocked) {
                        [WinMacroNative]::BlockInput($false) | Out-Null
                        $inputBlocked = $false
                    }
                }
            }
            'smartFillNoka' {
                $noka = [string]$step.noPeserta
                $loginUser = if ($step.loginUsername) { [string]$step.loginUsername } else { '' }
                $waitAfterLoginMs = if ($step.waitMs) { [int]$step.waitMs } else { 4000 }

                # Tunggu sampai halaman login berpindah ke halaman utama (polling tiap 300ms)
                $deadline = (Get-Date).AddMilliseconds([Math]::Max($waitAfterLoginMs, 1500))
                $readyForNoka = $false
                $edits = @()

                while ((Get-Date) -lt $deadline) {
                    $freshHwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs 1000
                    if ($freshHwnd -ne [IntPtr]::Zero) { $hwnd = $freshHwnd }
                    $winTitle = [WinMacroNative]::GetTitle($hwnd)
                    if ($winTitle -match '(?i)login\s+frista') {
                        Start-Sleep -Milliseconds 300
                        continue
                    }
                    $edits = @(Get-VisibleEdits -Handle $hwnd)

                    if ($edits.Count -ge 1) {
                        $firstVal = Get-EditText -Element $edits[0].Element
                        # Jika masih di layar login (2 kolom edit & kolom pertama masih berisi username), tunggu
                        if (-not [string]::IsNullOrEmpty($loginUser) -and $edits.Count -ge 2 -and $firstVal -eq $loginUser) {
                            Start-Sleep -Milliseconds 300
                            continue
                        }
                        $readyForNoka = $true
                        break
                    }
                    Start-Sleep -Milliseconds 300
                }

                # Cek ulang judul jendela agar tidak mengetik NOKA jika masih di jendela Login Frista
                $finalTitle = [WinMacroNative]::GetTitle($hwnd)
                if ($finalTitle -match '(?i)login\s+frista') {
                    $warnings.Add("Masih berada di jendela Login Frista setelah $waitAfterLoginMs ms (cek username/password atau koneksi BPJS). Pengisian NOKA dibatalkan.")
                    $details.Add("noka_skipped_login_title")
                    continue
                }

                # Cek ulang sekali lagi agar tidak menimpa username bila login gagal
                if (-not $readyForNoka -and -not [string]::IsNullOrEmpty($loginUser) -and $edits.Count -ge 2) {
                    $firstVal = Get-EditText -Element $edits[0].Element
                    if ($firstVal -eq $loginUser) {
                        $warnings.Add("Masih berada di halaman login setelah $waitAfterLoginMs ms. Pengisian NOKA dibatalkan agar tidak menghapus username.")
                        $details.Add("noka_skipped_still_on_login")
                        continue
                    }
                }

                if ($hwnd -ne [IntPtr]::Zero) {
                    Activate-TargetWindow -Handle $hwnd | Out-Null
                    Start-Sleep -Milliseconds 200
                }

                if ($shouldBlock -and -not $inputBlocked) {
                    if ([WinMacroNative]::BlockInput($true)) {
                        $inputBlocked = $true
                    }
                }

                try {
                    if ($edits.Count -ge 1) {
                        $targetEdit = $edits | Where-Object {
                            ($_.Name -match '(?i)(kartu|peserta|noka|bpjs|nik|nomor)') -or
                            ($_.AutomationId -match '(?i)(kartu|peserta|noka|bpjs|nik|nomor)')
                        } | Select-Object -First 1

                        if (-not $targetEdit) {
                            $targetEdit = $edits[0]
                        }

                        $details.Add("noka_uia_edits=$($edits.Count)")
                        Set-EditValue -WindowHandle $hwnd -EditInfo $targetEdit -Text $noka -IntervalMs $intervalMs | Out-Null
                        Start-Sleep -Milliseconds $intervalMs
                        [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                        [WinMacroNative]::LeftClick($targetEdit.CenterX, $targetEdit.CenterY)
                        Start-Sleep -Milliseconds 80
                        [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                    } else {
                        $details.Add("noka_keyboard_fallback")
                        if ($hwnd -ne [IntPtr]::Zero) {
                            Activate-TargetWindow -Handle $hwnd | Out-Null
                            Start-Sleep -Milliseconds 120
                        }
                        [System.Windows.Forms.SendKeys]::SendWait('^a{BACKSPACE}')
                        Start-Sleep -Milliseconds $intervalMs
                        [System.Windows.Forms.SendKeys]::SendWait((Escape-SendKeys -Text $noka))
                        Start-Sleep -Milliseconds $intervalMs
                        [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                    }
                } finally {
                    if ($inputBlocked) {
                        [WinMacroNative]::BlockInput($false) | Out-Null
                        $inputBlocked = $false
                    }
                }
            }
            'type' {
                $text = [string]$step.text
                if (-not [string]::IsNullOrEmpty($text)) {
                    [System.Windows.Forms.SendKeys]::SendWait((Escape-SendKeys -Text $text))
                }
            }
            'keys' {
                $keys = [string]$step.keys
                if (-not [string]::IsNullOrEmpty($keys)) {
                    [System.Windows.Forms.SendKeys]::SendWait($keys)
                }
            }
            default {
                $warnings.Add("Langkah tidak dikenal dilewati: $action")
            }
        }
    }

    if ($hwnd -ne [IntPtr]::Zero) {
        Activate-TargetWindow -Handle $hwnd | Out-Null
        # Tunggu sebentar agar setelah response HTTP kembali ke browser, aplikasi tetap di atas browser
        Start-Sleep -Milliseconds 150
    }

    $result = @{
        ok = $true
        windowFound = ($hwnd -ne [IntPtr]::Zero)
        inputBlocked = $shouldBlock
        details = @($details)
        warnings = @($warnings)
    }
    Write-Output ($result | ConvertTo-Json -Compress)
}
catch {
    $errResult = @{
        ok = $false
        error = $_.Exception.Message
        details = @($details)
        warnings = @($warnings)
    }
    Write-Output ($errResult | ConvertTo-Json -Compress)
    exit 1
}
finally {
    if ($inputBlocked) {
        [WinMacroNative]::BlockInput($false) | Out-Null
    }
}
`;

module.exports = { WIN_MACRO_PS1 };

// Embedded PowerShell + .NET Win32 & UIAutomation macro script.
// Passed via stdin to powershell.exe so it never depends on an external .ps1 file on disk.

const WIN_MACRO_PS1 = String.raw`
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class WinMacroNative {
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
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, IntPtr lpdwProcessId);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

    public static void LeftClick(int x, int y) {
        SetCursorPos(x, y);
        mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); // MOUSEEVENTF_LEFTDOWN
        mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero); // MOUSEEVENTF_LEFTUP
    }

    public static bool ForceForeground(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return false;

        if (IsIconic(hWnd)) {
            ShowWindow(hWnd, 9); // SW_RESTORE
        } else {
            ShowWindow(hWnd, 5); // SW_SHOW
        }

        IntPtr fgWnd = GetForegroundWindow();
        if (fgWnd == hWnd) return true;

        uint currentThread = GetCurrentThreadId();
        uint fgThread = fgWnd != IntPtr.Zero ? GetWindowThreadProcessId(fgWnd, IntPtr.Zero) : 0;
        uint targetThread = GetWindowThreadProcessId(hWnd, IntPtr.Zero);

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
            return SetForegroundWindow(hWnd);
        } finally {
            if (attachedTarget) AttachThreadInput(currentThread, targetThread, false);
            if (attachedFg) AttachThreadInput(currentThread, fgThread, false);
        }
    }
}
"@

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
    $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
    while ((Get-Date) -lt $deadline) {
        # 1. Cek semua proses dengan ProcessName yang cocok (penting untuk PyInstaller/multi-process seperti Frista)
        if (-not [string]::IsNullOrWhiteSpace($ProcessName)) {
            $procs = Get-Process -Name $ProcessName -ErrorAction SilentlyContinue
            foreach ($p in $procs) {
                if ($p.MainWindowHandle -ne [IntPtr]::Zero -and [WinMacroNative]::IsWindowVisible($p.MainWindowHandle)) {
                    return $p.MainWindowHandle
                }
            }
        }

        # 2. Cek berdasarkan PID awal
        if ($TargetPid -gt 0) {
            try {
                $p = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
                if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero -and [WinMacroNative]::IsWindowVisible($p.MainWindowHandle)) {
                    return $p.MainWindowHandle
                }
            } catch {}
        }

        # 3. Fallback berdasarkan judul jendela (jika nama proses child berbeda)
        if (-not [string]::IsNullOrWhiteSpace($TitlePattern)) {
            $byTitle = Get-Process -ErrorAction SilentlyContinue | Where-Object {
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

function Set-EditValue {
    param(
        $EditInfo,
        [string]$Text,
        [int]$IntervalMs
    )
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

function Invoke-LoginButton {
    param([IntPtr]$Handle)
    if ($Handle -eq [IntPtr]::Zero -or -not [WinMacroNative]::IsWindow($Handle)) {
        return $false
    }
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($Handle)
        if (-not $root) { return $false }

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
            $btnName = [string]$btn.Current.Name
            if ($btnName -match '(?i)(login|masuk|sign\s*in|submit|ok)') {
                $ip = $null
                if ($btn.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$ip)) {
                    $ip.Invoke()
                    return $true
                }
                $rect = $btn.Current.BoundingRectangle
                if ($rect.Width -gt 5 -and $rect.Height -gt 5) {
                    [WinMacroNative]::LeftClick([int]($rect.Left + $rect.Width / 2), [int]($rect.Top + $rect.Height / 2))
                    return $true
                }
            }
        }
    } catch {}
    return $false
}

$warnings = New-Object System.Collections.Generic.List[string]
$details = New-Object System.Collections.Generic.List[string]
$inputBlocked = $false

try {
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
        [WinMacroNative]::ForceForeground($hwnd) | Out-Null
        $details.Add("window_detected")
    }

    if ($shouldBlock) {
        $okBlock = [WinMacroNative]::BlockInput($true)
        if ($okBlock) {
            $inputBlocked = $true
        } else {
            $warnings.Add("BlockInput tidak aktif (butuh hak akses Administrator). Makro tetap berjalan tanpa blokir input.")
        }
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
                    [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                }
            }
            'smartLogin' {
                $freshHwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs 5000
                if ($freshHwnd -ne [IntPtr]::Zero) { $hwnd = $freshHwnd }
                if ($hwnd -ne [IntPtr]::Zero) {
                    [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                    Start-Sleep -Milliseconds 250
                }

                $u = [string]$step.username
                $p = [string]$step.password
                $edits = @(Get-VisibleEdits -Handle $hwnd)

                if ($edits.Count -ge 2) {
                    $details.Add("login_uia_edits=$($edits.Count)")
                    if (-not [string]::IsNullOrEmpty($u)) {
                        Set-EditValue -EditInfo $edits[0] -Text $u -IntervalMs $intervalMs | Out-Null
                    }
                    if (-not [string]::IsNullOrEmpty($p)) {
                        Set-EditValue -EditInfo $edits[1] -Text $p -IntervalMs $intervalMs | Out-Null
                    }
                    Start-Sleep -Milliseconds $intervalMs
                    $clicked = Invoke-LoginButton -Handle $hwnd
                    if ($clicked) {
                        $details.Add("login_button_invoked")
                    } else {
                        [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                        $details.Add("login_enter_sent")
                    }
                } else {
                    $details.Add("login_keyboard_fallback_edits=$($edits.Count)")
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
                    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                }
            }
            'smartFillNoka' {
                $freshHwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TitlePattern $titlePattern -TimeoutMs 6000
                if ($freshHwnd -ne [IntPtr]::Zero) { $hwnd = $freshHwnd }
                if ($hwnd -ne [IntPtr]::Zero) {
                    [WinMacroNative]::ForceForeground($hwnd) | Out-Null
                    Start-Sleep -Milliseconds 250
                }

                $noka = [string]$step.noPeserta
                $edits = @(Get-VisibleEdits -Handle $hwnd)

                if ($edits.Count -ge 1) {
                    $targetEdit = $edits | Where-Object {
                        ($_.Name -match '(?i)(kartu|peserta|noka|bpjs|nik|nomor)') -or
                        ($_.AutomationId -match '(?i)(kartu|peserta|noka|bpjs|nik|nomor)')
                    } | Select-Object -First 1

                    if (-not $targetEdit) {
                        $targetEdit = $edits[0]
                    }

                    $details.Add("noka_uia_edits=$($edits.Count)")
                    Set-EditValue -EditInfo $targetEdit -Text $noka -IntervalMs $intervalMs | Out-Null
                    Start-Sleep -Milliseconds $intervalMs
                    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
                } else {
                    $details.Add("noka_keyboard_fallback")
                    [System.Windows.Forms.SendKeys]::SendWait('^a{BACKSPACE}')
                    Start-Sleep -Milliseconds $intervalMs
                    [System.Windows.Forms.SendKeys]::SendWait((Escape-SendKeys -Text $noka))
                    Start-Sleep -Milliseconds $intervalMs
                    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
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

    $result = @{
        ok = $true
        windowFound = ($hwnd -ne [IntPtr]::Zero)
        inputBlocked = $inputBlocked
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

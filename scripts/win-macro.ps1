param(
    [Parameter(Mandatory = $true)]
    [string]$PayloadBase64
)

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class WinMacroNative {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool BlockInput(bool fBlockIt);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);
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
        [int]$TimeoutMs
    )
    $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
    while ((Get-Date) -lt $deadline) {
        if ($TargetPid -gt 0) {
            try {
                $p = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
                if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
                    return $p.MainWindowHandle
                }
            } catch {}
        }

        if (-not [string]::IsNullOrWhiteSpace($ProcessName)) {
            $procs = Get-Process -Name $ProcessName -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero }
            if ($procs) {
                $first = @($procs)[0]
                return $first.MainWindowHandle
            }
        }

        Start-Sleep -Milliseconds 200
    }
    return [IntPtr]::Zero
}

function Focus-Window {
    param([IntPtr]$Handle)
    if ($Handle -eq [IntPtr]::Zero) { return $false }
    if ([WinMacroNative]::IsIconic($Handle)) {
        [WinMacroNative]::ShowWindow($Handle, 9) | Out-Null
    } else {
        [WinMacroNative]::ShowWindow($Handle, 5) | Out-Null
    }
    return [WinMacroNative]::SetForegroundWindow($Handle)
}

$warnings = New-Object System.Collections.Generic.List[string]
$inputBlocked = $false

try {
    $jsonText = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($PayloadBase64))
    $payload = $jsonText | ConvertFrom-Json

    $targetPid = if ($payload.pid) { [int]$payload.pid } else { 0 }
    $processName = if ($payload.processName) { [string]$payload.processName } else { '' }
    $waitWindowMs = if ($payload.waitWindowMs) { [int]$payload.waitWindowMs } else { 8000 }
    $shouldBlock = [bool]$payload.blockInput

    $hwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TimeoutMs $waitWindowMs
    if ($hwnd -eq [IntPtr]::Zero) {
        $warnings.Add("Jendela aplikasi ($processName) belum terdeteksi dalam ${waitWindowMs}ms, melanjutkan pengiriman input ke jendela aktif.")
    } else {
        Focus-Window -Handle $hwnd | Out-Null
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
                if ($hwnd -eq [IntPtr]::Zero) {
                    $hwnd = Find-TargetWindow -TargetPid $targetPid -ProcessName $processName -TimeoutMs 2000
                }
                if ($hwnd -ne [IntPtr]::Zero) {
                    Focus-Window -Handle $hwnd | Out-Null
                }
            }
            'type' {
                $text = [string]$step.text
                if (-not [string]::IsNullOrEmpty($text)) {
                    $escaped = Escape-SendKeys -Text $text
                    [System.Windows.Forms.SendKeys]::SendWait($escaped)
                }
            }
            'paste' {
                $text = [string]$step.text
                if (-not [string]::IsNullOrEmpty($text)) {
                    [System.Windows.Forms.Clipboard]::SetText($text)
                    Start-Sleep -Milliseconds 60
                    [System.Windows.Forms.SendKeys]::SendWait('^v')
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
        warnings = @($warnings)
    }
    Write-Output ($result | ConvertTo-Json -Compress)
}
catch {
    $errResult = @{
        ok = $false
        error = $_.Exception.Message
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

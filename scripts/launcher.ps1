#requires -Version 7
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if(Test-Path .runtime/auction.sqlite){throw 'Use a fresh release copy for the launcher check'}
function Invoke-AuctionLab([string]$route,[hashtable]$payload){
    Invoke-RestMethod "http://127.0.0.1:8751/$route" -Method Post -Headers @{'X-Auction'='local'} -ContentType 'application/json' -Body ($payload|ConvertTo-Json -Depth 7 -Compress)
}
foreach ($phase in 'save','read'){
    $shell=Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c run.bat' -WindowStyle Hidden -PassThru -RedirectStandardOutput ".runtime/$phase.out" -RedirectStandardError ".runtime/$phase.log"
    $child=$null
    try {
        $until=[datetime]::UtcNow.AddSeconds(90)
        do {
            Start-Sleep -Milliseconds 400
            if ($shell.HasExited -or [datetime]::UtcNow -gt $until){throw 'Launcher unavailable. Check port 8751.'}
            $child=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($shell.Id) AND Name='node.exe'" |
                Where-Object {$_.ExecutablePath -eq (Resolve-Path '.tools/node-v24.22.3-win-x64/node.exe').Path -and $_.CommandLine.Contains('src/main.ts')}
        } until ($child -and (Select-String -Path ".runtime/$phase.out" -SimpleMatch 'Auction lab' -Quiet))
        if ($phase -eq 'save'){
            Invoke-AuctionLab action @{request='create-lot';action=@{kind='open';mode=1;reserve=10}}|Out-Null
            Invoke-AuctionLab action @{request='sealed-bid';action=@{kind='commit';actor=1;lot=1;amount=42}}|Out-Null
        }
        $state=Invoke-AuctionLab state @{}
        if ($state.balance -ne 100 -or $state.lots[0].entries[0] -ne 'Committed' -or $state.lots[0].price -ne 0){throw 'Bad commitment state'}
        if ($phase -eq 'read'){
            Invoke-AuctionLab action @{request='advance-time';action=@{kind='advance';seconds=120}}|Out-Null
            Invoke-AuctionLab action @{request='reveal-bid';action=@{kind='reveal';actor=1;lot=1}}|Out-Null
            $after=Invoke-AuctionLab state @{}
            if ($after.lots[0].price -ne 42 -or $after.credits[1] -ne 58){throw 'Reveal after restart failed'}
        }
        Write-Output "PASS run.bat $phase with persistent sealed auction"
    } finally {
        if ($child -and !$shell.HasExited) {
            $running=Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ProcessId)"
            if ($running.ParentProcessId -eq $shell.Id -and $running.CreationDate -eq $child.CreationDate){
                Stop-Process -Id $child.ProcessId
            }
        }
        if (!$shell.WaitForExit(5000)){Stop-Process -Id $shell.Id}
    }
}

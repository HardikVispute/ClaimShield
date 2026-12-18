param(
    [string]$Region = "ap-south-1",
    [string]$InstanceType = "t3.micro",
    [string]$KeyName = "claimshield-ec2-key",
    [string]$SecurityGroupName = "claimshield-sg",
    [string]$InstanceName = "ClaimShield-Prod"
)

$ErrorActionPreference = "Stop"

function Resolve-AwsCli {
    $cmd = Get-Command aws -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @(
        "C:\Program Files\Amazon\AWSCLIV2\aws.exe",
        (Join-Path $env:LOCALAPPDATA "Programs\Amazon\AWSCLIV2\aws.exe")
    )
    foreach ($p in $candidates) {
        if ($p -and (Test-Path $p)) { return $p }
    }
    throw "AWS CLI v2 not found. Restart your terminal or install via: winget install -e --id Amazon.AWSCLI"
}

function ConvertFrom-SecureStringPlain([Security.SecureString]$sec) {
    if (-not $sec) { return "" }
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

$Aws = Resolve-AwsCli
Write-Host "==> Using AWS CLI: $Aws" -ForegroundColor Cyan

# Verify AWS credentials
Write-Host "==> Checking AWS credentials..." -ForegroundColor Cyan
$identityRaw = & $Aws sts get-caller-identity --output json 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host $identityRaw -ForegroundColor Red
    throw "AWS credentials are not configured yet. Run '$Aws configure' in your terminal first."
}
$identity = $identityRaw | ConvertFrom-Json
Write-Host "    Account: $($identity.Account) | ARN: $($identity.Arn)" -ForegroundColor Green

# Resolve paths
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$SshDir = Join-Path $env:USERPROFILE ".ssh"
$PemPath = Join-Path $SshDir "$KeyName.pem"
if (-not (Test-Path $SshDir)) { New-Item -ItemType Directory -Path $SshDir -Force | Out-Null }

# Create or reuse key pair
Write-Host "==> Checking EC2 Key Pair '$KeyName'..." -ForegroundColor Cyan
& $Aws ec2 describe-key-pairs --region $Region --key-names $KeyName --output json 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "    Creating new key pair and saving to $PemPath..." -ForegroundColor Yellow
    $keyMaterial = & $Aws ec2 create-key-pair --region $Region --key-name $KeyName --query "KeyMaterial" --output text
    if ($LASTEXITCODE -ne 0 -or -not $keyMaterial) { throw "Failed to create EC2 key pair." }
    [System.IO.File]::WriteAllText($PemPath, $keyMaterial, [System.Text.UTF8Encoding]::new($false))
    icacls $PemPath /inheritance:r | Out-Null
    icacls $PemPath /grant:r "${env:USERNAME}:(R)" | Out-Null
} elseif (-not (Test-Path $PemPath)) {
    throw "Key pair '$KeyName' exists in AWS ($Region), but local file '$PemPath' is missing. Pass a different -KeyName or restore the .pem file."
}

# Detect caller public IP for restricted SSH ingress
Write-Host "==> Detecting your public IP for SSH firewall rule..." -ForegroundColor Cyan
$MyIp = (Invoke-RestMethod -Uri "https://checkip.amazonaws.com" -TimeoutSec 10).Trim()
$MyCidr = "$MyIp/32"
Write-Host "    Restricting SSH (port 22) to $MyCidr" -ForegroundColor Green

# Create or retrieve Security Group
$SgId = & $Aws ec2 describe-security-groups --region $Region --filters "Name=group-name,Values=$SecurityGroupName" --query "SecurityGroups[0].GroupId" --output text 2>$null
if (-not $SgId -or $SgId -eq "None") {
    Write-Host "==> Creating Security Group '$SecurityGroupName'..." -ForegroundColor Cyan
    $VpcId = & $Aws ec2 describe-vpcs --region $Region --filters "Name=isDefault,Values=true" --query "Vpcs[0].VpcId" --output text
    $SgId = & $Aws ec2 create-security-group --region $Region --group-name $SecurityGroupName --description "ClaimShield hardened web SG (SSH restricted, HTTP/HTTPS public)" --vpc-id $VpcId --query "GroupId" --output text
    if ($LASTEXITCODE -ne 0 -or -not $SgId) { throw "Failed to create security group." }
}
# Ensure required rules exist (ignore duplicate rule errors)
& $Aws ec2 authorize-security-group-ingress --region $Region --group-id $SgId --protocol tcp --port 22 --cidr $MyCidr 2>$null | Out-Null
& $Aws ec2 authorize-security-group-ingress --region $Region --group-id $SgId --protocol tcp --port 80 --cidr 0.0.0.0/0 2>$null | Out-Null
& $Aws ec2 authorize-security-group-ingress --region $Region --group-id $SgId --protocol tcp --port 443 --cidr 0.0.0.0/0 2>$null | Out-Null

# Reuse existing running instance tagged ClaimShield-Prod or launch a fresh Free-Tier Ubuntu 24.04 instance
$InstanceId = & $Aws ec2 describe-instances `
    --region $Region `
    --filters "Name=tag:Name,Values=$InstanceName" "Name=instance-state-name,Values=pending,running" `
    --query "Reservations[0].Instances[0].InstanceId" `
    --output text 2>$null

if (-not $InstanceId -or $InstanceId -eq "None") {
    Write-Host "==> Looking up latest Ubuntu 24.04 LTS AMI in $Region..." -ForegroundColor Cyan
    $AmiId = & $Aws ssm get-parameter `
        --region $Region `
        --name "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id" `
        --query "Parameter.Value" `
        --output text
    if ($LASTEXITCODE -ne 0 -or -not $AmiId) { throw "Failed to resolve Ubuntu 24.04 AMI ID." }

    Write-Host "==> Launching EC2 $InstanceType ($AmiId)..." -ForegroundColor Cyan
    $InstanceId = & $Aws ec2 run-instances `
        --region $Region `
        --image-id $AmiId `
        --instance-type $InstanceType `
        --key-name $KeyName `
        --security-group-ids $SgId `
        --block-device-mappings "[{\"DeviceName\":\"/dev/sda1\",\"Ebs\":{\"VolumeSize\":20,\"VolumeType\":\"gp3\",\"Encrypted\":true}}]" `
        --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$InstanceName}]" `
        --query "Instances[0].InstanceId" `
        --output text
    if ($LASTEXITCODE -ne 0 -or -not $InstanceId) { throw "Failed to launch EC2 instance." }
} else {
    Write-Host "==> Reusing running instance $InstanceId ($InstanceName)" -ForegroundColor Green
}

Write-Host "==> Waiting for instance $InstanceId to enter running state..." -ForegroundColor Cyan
& $Aws ec2 wait instance-running --region $Region --instance-ids $InstanceId

$PublicIp = & $Aws ec2 describe-instances `
    --region $Region `
    --instance-ids $InstanceId `
    --query "Reservations[0].Instances[0].PublicIpAddress" `
    --output text
if (-not $PublicIp -or $PublicIp -eq "None") { throw "Instance has no public IP address." }

$PublicDomain = "$($PublicIp -replace '\.', '-').nip.io"
Write-Host "    Public IP: $PublicIp | HTTPS Domain: https://$PublicDomain" -ForegroundColor Green

# Wait for SSH port readiness
Write-Host "==> Waiting for SSH readiness on $PublicIp..." -ForegroundColor Cyan
$SshOpts = @("-i", $PemPath, "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=10", "-o", "BatchMode=yes")
$SshReady = $false
for ($i = 0; $i -lt 24; $i++) {
    & ssh @SshOpts "ubuntu@$PublicIp" "echo ok" 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $SshReady = $true; break }
    Start-Sleep -Seconds 5
}
if (-not $SshReady) { throw "Timed out waiting for SSH access on $PublicIp." }

# Securely prompt user for production secrets (never hardcoded or logged)
Write-Host ""
$GeminiSec = Read-Host "Enter GEMINI_API_KEY (press Enter to skip / keep existing on server)" -AsSecureString
$GeminiKey = ConvertFrom-SecureStringPlain $GeminiSec
$AdminEmails = Read-Host "Enter ADMIN_EMAILS (comma-separated, optional, press Enter to skip)"

# Package clean archive excluding secrets, virtualenvs, node_modules, and local DBs
$ArchivePath = Join-Path $env:TEMP "claimshield-deploy.tar.gz"
if (Test-Path $ArchivePath) { Remove-Item $ArchivePath -Force }
Write-Host "==> Packaging ClaimShield archive (excluding .env, data, vault, node_modules, .next, .venv)..." -ForegroundColor Cyan
& tar.exe -czf $ArchivePath `
    -C $ProjectDir `
    --exclude="backend/.env" `
    --exclude="backend/.env.*" `
    --exclude="backend/.venv" `
    --exclude="backend/data" `
    --exclude="backend/vault" `
    --exclude="backend/artifacts" `
    --exclude="backend/__pycache__" `
    --exclude="backend/services/__pycache__" `
    --exclude="frontend/node_modules" `
    --exclude="frontend/.next" `
    --exclude="frontend/.env" `
    --exclude="frontend/.env.*" `
    --exclude="frontend/out" `
    backend frontend deploy
if ($LASTEXITCODE -ne 0) { throw "Failed to create deployment archive." }

# Upload archive & unpack cleanly on server
Write-Host "==> Uploading package to ubuntu@${PublicIp}..." -ForegroundColor Cyan
& scp @SshOpts $ArchivePath "ubuntu@${PublicIp}:/tmp/claimshield-deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "SCP upload failed." }
Remove-Item $ArchivePath -Force -ErrorAction SilentlyContinue

& ssh @SshOpts "ubuntu@$PublicIp" "sudo mkdir -p /opt/claimshield && sudo chown ubuntu:ubuntu /opt/claimshield && tar -xzf /tmp/claimshield-deploy.tar.gz -C /opt/claimshield && rm -f /tmp/claimshield-deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "Remote extract failed." }

# Write hardened backend/.env on server (chmod 600)
$TempEnvPath = Join-Path $env:TEMP "claimshield-prod.env"
$EnvLines = @(
    "APP_ENV=production",
    "ENABLE_DEV_DOCS=false",
    "TRUST_PROXY=true",
    "ALLOW_PREVIEW_UPGRADES=true",
    "CORS_ORIGINS=https://$PublicDomain",
    "TINYFISH_API_KEY=",
    "TINYFISH_ENDPOINT=https://agent.tinyfish.ai/v1/automation/run-sse",
    "AWS_S3_BUCKET=",
    "AWS_REGION=$Region",
    "ADMIN_EMAILS=$($AdminEmails.Trim())"
)
if ($GeminiKey) {
    $EnvLines += "GEMINI_API_KEY=$GeminiKey"
}
[System.IO.File]::WriteAllLines($TempEnvPath, $EnvLines, [System.Text.UTF8Encoding]::new($false))
& scp @SshOpts $TempEnvPath "ubuntu@${PublicIp}:/tmp/claimshield-prod.env"
Remove-Item $TempEnvPath -Force -ErrorAction SilentlyContinue

# If user skipped Gemini key on re-deploy, preserve existing GEMINI_API_KEY from server .env
$MergeCmd = @'
if [ ! -f /opt/claimshield/backend/.env ] || grep -q '^GEMINI_API_KEY=' /tmp/claimshield-prod.env; then
  mv /tmp/claimshield-prod.env /opt/claimshield/backend/.env
else
  OLD_KEY=$(grep '^GEMINI_API_KEY=' /opt/claimshield/backend/.env || true)
  mv /tmp/claimshield-prod.env /opt/claimshield/backend/.env
  if [ -n "$OLD_KEY" ]; then
    echo "$OLD_KEY" >> /opt/claimshield/backend/.env
  fi
fi
chmod 600 /opt/claimshield/backend/.env
'@
& ssh @SshOpts "ubuntu@$PublicIp" $MergeCmd
if ($LASTEXITCODE -ne 0) { throw "Failed to write server .env securely." }

# Run idempotent Ubuntu setup (Node 20, Python venv, Next.js build, systemd, Caddy HTTPS)
Write-Host "==> Running server-setup.sh on $PublicIp (this takes ~2-3 minutes on first run)..." -ForegroundColor Cyan
& ssh @SshOpts "ubuntu@$PublicIp" "sudo bash /opt/claimshield/deploy/aws/server-setup.sh '$PublicDomain'"
if ($LASTEXITCODE -ne 0) { throw "Server setup failed. Check logs above." }

# Verify public HTTPS endpoint
Write-Host "==> Probing https://$PublicDomain/api/health ..." -ForegroundColor Cyan
Start-Sleep -Seconds 3
try {
    $health = Invoke-RestMethod -Uri "https://$PublicDomain/api/health" -TimeoutSec 20
    Write-Host "    Health OK: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
} catch {
    Write-Host "    Note: TLS certificate may still be issuing for a few more seconds. Visit the URL below in your browser." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host " ClaimShield is LIVE on AWS EC2!" -ForegroundColor Green
Write-Host " Live URL:    https://$PublicDomain" -ForegroundColor Green
Write-Host " Instance ID: $InstanceId ($Region)" -ForegroundColor Green
Write-Host " Public IP:   $PublicIp" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "To stop billing after your demo:" -ForegroundColor Yellow
Write-Host "  aws ec2 terminate-instances --region $Region --instance-ids $InstanceId" -ForegroundColor Yellow

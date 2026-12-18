# Deploying ClaimShield to AWS EC2 (Free Tier + Automatic HTTPS)

This guide deploys both the **Next.js frontend** and **FastAPI backend** (with persistent SQLite DB, medical vault files, firewall, systemd, and automatic Let's Encrypt HTTPS via Caddy) onto a single **AWS EC2 Free-Tier Ubuntu 24.04** instance in **Mumbai (`ap-south-1`)**.

---

## 1. Create a Free-Tier AWS Account
1. Open [aws.amazon.com/free](https://aws.amazon.com/free/) and sign up.
2. Add a Visa/Mastercard/RuPay card for verification (AWS India runs a refundable ₹2 verification check; `t3.micro` with a 20 GB gp3 volume stays within Free Tier for eligible accounts).
3. Wait for account activation (usually a few minutes).

---

## 2. Create an IAM User (Never Use Root Keys)
1. In the AWS Console, open **IAM → Users → Create user**.
2. Name it `claimshield-deployer`.
3. Attach permissions for deployment (e.g., `AmazonEC2FullAccess` and `AmazonSSMReadOnlyAccess` — you can remove the user after the hackathon).
4. Open the user → **Security credentials → Create access key → Command Line Interface (CLI)**.
5. Keep the Access Key ID and Secret Access Key safe (never paste them into chat).

---

## 3. Configure AWS CLI Locally
Open a **new** PowerShell window (so PATH includes AWS CLI v2) and run:

```powershell
aws --version
aws configure
```

Enter:
- **AWS Access Key ID:** *(your IAM key)*
- **AWS Secret Access Key:** *(your IAM secret)*
- **Default region name:** `ap-south-1`
- **Default output format:** `json`

Verify login:
```powershell
aws sts get-caller-identity
```

---

## 4. Deploy ClaimShield in One Command
From the workspace root (`c:\PC\T0RI\Hackathons\indore hackathon`), run:

```powershell
.\claimshield\deploy\aws\deploy-ec2.ps1
```

What this script does automatically:
- Creates/reuses an EC2 SSH key pair saved to `$HOME\.ssh\claimshield-ec2-key.pem` (permissions locked to your Windows user).
- Creates a hardened Security Group allowing **SSH (22) only from your current IP**, and **HTTP (80) / HTTPS (443)** publicly.
- Launches an encrypted 20 GB Ubuntu 24.04 LTS `t3.micro` EC2 instance (or reuses the existing `ClaimShield-Prod` instance on re-deploys).
- Packages your app **excluding** `.env`, `.venv`, `node_modules`, `.next`, `data/`, `vault/`, and `artifacts/`.
- Prompts you privately for `GEMINI_API_KEY` (use a newly rotated key!) and optional `ADMIN_EMAILS`, writes `backend/.env` with `chmod 600`.
- Runs `server-setup.sh` to configure UFW, Python venv, Next.js production build, systemd services (bound to `127.0.0.1` only), and **Caddy automatic HTTPS** using `https://<dashed-ip>.nip.io`.

At the end, it prints your live HTTPS link:
```
https://<your-ip-dashed>.nip.io
```

---

## 5. Clean Up After Hackathon (Stay at ₹0)
Terminate the instance and remove the temporary key/security group when you're done:

```powershell
aws ec2 terminate-instances --region ap-south-1 --instance-ids <INSTANCE_ID>
```

---

## Zero-Card Free Alternatives (If You Don't Want to Use AWS Right Now)
- **Instant Live Demo Link (no account, no card):** Cloudflare Quick Tunnel (`cloudflared tunnel --url http://localhost:3000`) gives a temporary public HTTPS link straight from your laptop.
- **Persistent Free Hosting (no AWS card):** Deploy `claimshield/frontend` to **Vercel** (free hobby tier) and `claimshield/backend` to **Hugging Face Spaces (Docker, free CPU)** or **Render** (note: free SQLite containers sleep/reset unless backed by a persistent volume or Postgres).

# AWS Deployment Metadata (Non-Sensitive — for GitHub Actions CD)

> **Security notice:** This file contains **zero secrets, private keys, or passwords**. All credentials belong in GitHub Repository → **Settings → Secrets and variables → Actions**.

## 1. Target AWS Infrastructure
- **AWS Service**: EC2 (single-instance Docker Compose + Caddy reverse proxy)
- **AWS Account ID**: `415039713803`
- **Region**: `us-east-2` (Ohio)
- **Instance ID**: `i-010a79bfccf6cef7f`
- **Instance Name / Tag**: `pager-kg-platform` (`Project=PagerWebService`)
- **Instance Type**: `t3.small` (2 vCPU / 2 GiB RAM + 2 GiB swap, Ubuntu 24.04 LTS x86_64)
- **Public IP**: `18.227.46.70`
- **HTTPS Domain (Caddy + Let's Encrypt)**: `https://18-227-46-70.nip.io`
- **Security Group**: `pager-kg-sg` (ports `80`, `443` open; port `22` restricted to owner's `/32` IP)

## 2. On-Instance Layout & Deploy Commands
- **OS User**: `ubuntu`
- **App Directory**: `/opt/pager/PagerWebService`
- **Persistent Data Directory** (mounted into container `/app/data`, NOT in git): `/opt/pager/PagerWebService/data` (`pager_kg.db` + `v7/`)
- **Container Port Binding**: `127.0.0.1:8000:8000` (never exposed publicly; Caddy proxies `:80` / `:443` → `127.0.0.1:8000`)
- **Health Check Endpoint**: `http://127.0.0.1:8000/api/health` (returns `{"status":"ok","db_ready":true,"version":"1.0.0"}`)
- **Redeploy Command on EC2**:
  ```bash
  cd /opt/pager/PagerWebService
  git pull origin main
  sudo docker compose up --build -d
  ```

## 3. GitHub Actions CD Setup (AWS SSM — No Port 22 Needed)
- Keeps port `22` strictly locked to owner's IP.
- Requires attaching an IAM Instance Profile with `AmazonSSMManagedInstanceCore` to `i-010a79bfccf6cef7f`, and configuring GitHub OIDC (`AWS_ROLE_TO_ASSUME`) or a least-privilege IAM deploy user (`AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`) with `ssm:SendCommand` & `ssm:GetCommandInvocation` scoped to `i-010a79bfccf6cef7f`.
- **GitHub Secrets / Variables**:
  - Secret `AWS_ROLE_TO_ASSUME` (recommended OIDC) **or** `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`
  - Optional Variables (defaults pre-filled in `cd.yml`): `AWS_REGION` (`us-east-2`), `EC2_INSTANCE_ID` (`i-010a79bfccf6cef7f`)

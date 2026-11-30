#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' '=== POS AU | CyberPanel VPS read-only preflight ==='
printf '\nOperating system:\n'; cat /etc/os-release | grep -E '^(PRETTY_NAME|ID|VERSION_ID)=' || true
printf '\nArchitecture:\n'; uname -m
printf '\nMemory:\n'; free -h || true
printf '\nDisk:\n'; df -h / || true
printf '\nDocker service:\n'; systemctl is-active docker || true
printf '\nDocker Compose:\n'; docker compose version || true
printf '\nLocal listeners (80, 443, 3100, 5050):\n'; ss -lnt | grep -E '(:80 |:443 |:3100 |:5050 )' || true
printf '\nDNS for pos.example.com:\n'; getent ahostsv4 pos.example.com | head -4 || true
printf '\nCyberPanel/OpenLiteSpeed check (if installed):\n'; systemctl is-active lsws || true
printf '\nPASS: preflight completed. This script made no changes.\n'

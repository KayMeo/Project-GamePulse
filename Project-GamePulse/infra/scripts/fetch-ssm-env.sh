#!/usr/bin/env bash
# Fetch all /gamepulse/prod/* parameters from SSM Parameter Store into .env.prod (chmod 600).
# Requires EC2 instance role with ssm:GetParametersByPath on /gamepulse/prod/*.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/Project-GamePulse/Project-GamePulse}"
AWS_REGION="${AWS_REGION:-ap-southeast-2}"
SSM_PREFIX="${SSM_PREFIX:-/gamepulse/prod}"
OUT_FILE="${APP_DIR}/.env.prod"
TMP_FILE="$(mktemp)"
trap 'rm -f "$TMP_FILE"' EXIT

aws ssm get-parameters-by-path \
  --region "$AWS_REGION" \
  --path "$SSM_PREFIX" \
  --recursive \
  --with-decryption \
  --query 'Parameters[].[Name,Value]' \
  --output text | while IFS=$'\t' read -r name value; do
    key="${name##*/}"
    printf '%s=%s\n' "$key" "$value" >> "$TMP_FILE"
  done

if [ ! -s "$TMP_FILE" ]; then
  echo "ERROR: No parameters found under ${SSM_PREFIX} in ${AWS_REGION}" >&2
  exit 1
fi

install -m 600 "$TMP_FILE" "$OUT_FILE"
echo "Wrote $(wc -l < "$OUT_FILE") keys to ${OUT_FILE}"

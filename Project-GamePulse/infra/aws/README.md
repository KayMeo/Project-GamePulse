# AWS Setup Guide (CloudShell / Admin IAM)

Run these commands once in **AWS CloudShell** (region `ap-southeast-2`, account `740637886000`). All referenced policy/config files live in `Project-GamePulse/infra/aws/`.

## 1. Secure CI/CD (GitHub OIDC + SSM)

1. Attach `AmazonSSMManagedInstanceCore` and update the inline policy on `gamepulse-ec2-role`:
   ```bash
   aws iam attach-role-policy \
     --role-name gamepulse-ec2-role \
     --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore

   aws iam put-role-policy \
     --role-name gamepulse-ec2-role \
     --policy-name gamepulse-ec2-least-privilege \
     --policy-document file://iam-ec2-s3-policy.json
   ```
2. Create the GitHub OIDC provider (skip if it already exists) and deploy role:
   ```bash
   aws iam create-open-id-connect-provider \
     --url https://token.actions.githubusercontent.com \
     --client-id-list sts.amazonaws.com \
     --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1

   aws iam create-role \
     --role-name gamepulse-github-deploy-role \
     --assume-role-policy-document file://iam-github-oidc-trust.json

   aws iam put-role-policy \
     --role-name gamepulse-github-deploy-role \
     --policy-name gamepulse-ssm-deploy \
     --policy-document file://iam-github-deploy-policy.json
   ```
3. Store secrets in **SSM Parameter Store** (`SecureString`) under `/gamepulse/prod/` (keys matching `.env.prod.example`), e.g.:
   ```bash
   aws ssm put-parameter --region ap-southeast-2 --type SecureString \
     --name /gamepulse/prod/DATABASE_URL_CATALOG --value "postgres://..."
   ```
4. Add 2 GitHub Actions secrets (replaces `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`):
   - `AWS_DEPLOY_ROLE_ARN` = `arn:aws:iam::740637886000:role/gamepulse-github-deploy-role`
   - `EC2_INSTANCE_ID` = `i-06cc4f512934ed308`

## 2. Centralized Logging (CloudWatch Logs)

```bash
aws logs create-log-group --region ap-southeast-2 --log-group-name /gamepulse/prod || true
aws logs put-retention-policy --region ap-southeast-2 --log-group-name /gamepulse/prod --retention-in-days 14
```
`docker-compose.prod.yml` uses the `awslogs` driver writing to `/gamepulse/prod` with stream prefixes `gateway`, `catalog`, `admin`, `analytics`, and `pipeline`.

## 3. Automated Data Pipeline (EventBridge Scheduler + SSM)

```bash
aws iam create-role \
  --role-name gamepulse-scheduler-ssm-role \
  --assume-role-policy-document file://iam-eventbridge-scheduler-trust.json

aws iam put-role-policy \
  --role-name gamepulse-scheduler-ssm-role \
  --policy-name gamepulse-scheduler-ssm-send \
  --policy-document file://iam-github-deploy-policy.json

ROLE_ARN=arn:aws:iam::740637886000:role/gamepulse-scheduler-ssm-role
INSTANCE_ID=i-06cc4f512934ed308

for spec in \
  "gamepulse-players-hourly|cron(5 * * * ? *)|players" \
  "gamepulse-transform-hourly|cron(20 * * * ? *)|hourly" \
  "gamepulse-daily-pipeline|cron(0 1 * * ? *)|daily"
do
  IFS='|' read -r NAME EXPR JOB <<< "$spec"
  aws scheduler create-schedule --region ap-southeast-2 \
    --name "$NAME" \
    --schedule-expression "$EXPR" \
    --schedule-expression-timezone UTC \
    --flexible-time-window Mode=OFF \
    --target "{\"Arn\":\"arn:aws:scheduler:::aws-sdk:ssm:sendCommand\",\"RoleArn\":\"$ROLE_ARN\",\"Input\":\"{\\\"DocumentName\\\":\\\"AWS-RunShellScript\\\",\\\"InstanceIds\\\":[\\\"$INSTANCE_ID\\\"],\\\"Parameters\\\":{\\\"commands\\\":[\\\"sudo -u ubuntu bash ~/Project-GamePulse/Project-GamePulse/infra/scripts/run-pipeline-job.sh $JOB\\\"]}}\"}"
done
```

## 4. Serverless Data Analytics (S3 + AWS Glue + Amazon Athena)

```bash
aws s3api put-bucket-lifecycle-configuration \
  --bucket gamepulse-data-prod \
  --lifecycle-configuration file://s3-lifecycle.json
```
Open **Amazon Athena** (`ap-southeast-2`), set query result location to `s3://gamepulse-data-prod/athena-results/`, and run `athena-glue-setup.sql`.

# GamePulse — Integration & Deployment Handoff

## 1. Integration status

Application integration is complete on the `integration` branch.

Integrated components:

- Catalog API
- Analytics API
- Admin API and dashboard
- Public frontend
- Data Pipeline and dbt transformations
- Caddy Gateway
- Production Docker Compose
- GitHub Actions CI/CD

Local regression tests, application builds, Docker builds and limited real-data integration checks have passed.

AWS production deployment has not yet been validated.

## 2. Production architecture

| Service | Port | Responsibility |
|---|---:|---|
| Gateway | 80/443 | HTTPS, routing, static frontends |
| Catalog | 3001 | Discovery, Game Detail, Compare |
| Analytics | 3002 | Aggregated analytics and data sources |
| Admin | 3003 | Administration and operations |
| Pipeline | None | Collection, transformation and scheduled jobs |
| PostgreSQL / RDS | 5432 | Persistent database |

Only the Gateway should expose public application ports.

## 3. Data team responsibilities

- Provide the initial PostgreSQL dump separately from Git.
- Document PostgreSQL version, dump format, included schemas and data coverage.
- Ensure the raw source data required by dbt is available.
- Coordinate database restoration with DevOps.
- Confirm API quotas and collection limits before enabling scheduled collection.

Do not perform a full initial collection automatically during deployment.

## 4. DevOps responsibilities

- Provision EC2, RDS, networking and security groups.
- Configure IAM, S3 and required permissions.
- Configure domain, DNS and HTTPS.
- Configure GitHub deployment secrets and GHCR access.
- Prepare production environment variables using `.env.prod.example`.
- Create database roles and apply required schema migrations.
- Restore the initial database dump.
- Verify database ownership and service permissions.
- Provision the initial Admin account.
- Execute production deployment and acceptance checks.
- Establish database backups and deployment rollback procedures.

Production credentials, API keys and database dumps must not be committed to Git.

## 5. Deployment sequence

1. Merge the validated integration branch into main.
2. Prepare AWS infrastructure and production configuration.
3. Restore and validate the initial database.
4. Trigger the manual deployment workflow.
5. Verify Gateway, Catalog, Analytics and Admin.
6. Verify public frontend and Admin dashboard.
7. Enable Pipeline only after Data and DevOps approve collection readiness.

The Pipeline service uses the optional Compose profile `collection`. It is intentionally excluded from default startup.

After database and API quota verification, start it explicitly:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d pipeline
```

Stop any existing Pipeline instance before restoring or replacing the database.

Only one scheduler instance should run.

## 6. CI/CD policy

CI performs automated tests, linting, builds, dependency audits and dbt parsing.

CD builds and publishes five container images:

- gamepulse-gateway
- gamepulse-catalog
- gamepulse-analytics
- gamepulse-admin
- gamepulse-pipeline

CI/CD must not trigger live bulk data collection or consume production API quotas.

Production deployment is manually triggered.

## 7. Production acceptance checklist

- [ ] Database restored successfully.
- [ ] Required schemas, roles and permissions verified.
- [ ] HTTPS and domain routing operational.
- [ ] All three API health endpoints operational.
- [ ] Home, Discovery, Game Detail and Compare operational.
- [ ] Analytics and Data Sources operational.
- [ ] Admin authentication and dashboard operational.
- [ ] S3 and IAM permissions verified.
- [ ] Pipeline scheduler explicitly enabled.
- [ ] Scheduled collection and dbt transformation verified.
- [ ] Backup and recovery procedures verified.

## 8. Known limitations

- Integration testing used a limited real-data dataset rather than the complete production dataset.
- Full-scale collection and long-running scheduler operation require production validation.
- Database dump creation was tested locally; production restoration remains pending.
- Some database integrity constraints are enforced through dbt tests rather than physical foreign keys.
- Data quality attribution by source is approximate.
- IGDB and SteamSpy collection are not part of the currently validated pipeline.
- Production gateway routing, RDS connectivity, IAM and S3 integration require AWS validation.
- GHCR authentication, SSH host verification, deployment version pinning and rollback require DevOps review.
- The local fixture database's `source_status` relation was changed to a view during integration testing.

Application integration is complete. Remaining work concerns data delivery, production infrastructure, deployment and operational acceptance.
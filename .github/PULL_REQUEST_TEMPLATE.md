## Summary

<!-- Describe what this change does and why. -->

## Related Issue / Phase

<!-- e.g., Closes #123 or Phase 14 Task 3 -->

## Type of Change

- [ ] Bug fix (`fix:`)
- [ ] Feature / enhancement (`feat:`)
- [ ] Security hardening
- [ ] Documentation (`docs:`)
- [ ] Infrastructure / CI / Helm / Terraform

## Validation & Tests Performed

### Application
- [ ] `npm run lint` passed (`0` errors, `0` warnings)
- [ ] `npm run test:backend` passed (all unit + DB integration specs)
- [ ] `npm run test:frontend` passed
- [ ] `npm run build:frontend` succeeded

### Containers, Kubernetes & Helm (if applicable)
- [ ] `docker compose config -q` passed
- [ ] `helm lint ./helm/nexops` passed
- [ ] `helm template nexops ./helm/nexops --namespace nexops > /dev/null` passed
- [ ] `kubectl kustomize k8s/base > /dev/null` passed
- [ ] `bash -n scripts/*.sh` passed
- [ ] Docker image builds (`nexops-backend` from repo root, `nexops-frontend` from `./frontend`) verified

### Terraform & Security (if applicable)
- [ ] `terraform fmt -check -recursive terraform/` passed
- [ ] `terraform -chdir=terraform/environments/dev validate` and `localstack validate` passed (`apply`/`destroy`/`import` NOT executed)
- [ ] `trivy fs` / `trivy config` / `trivy image` clean for `HIGH,CRITICAL` findings
- [ ] `npm --prefix backend audit --omit=dev` and `npm --prefix frontend audit --omit=dev` reviewed

## Security & Secret-Handling Review

- [ ] No `.env`, tokens, passwords, private keys, `.tfstate`, or `.tfvars` files added or exposed
- [ ] Existing `NetworkPolicy`, `PodSecurity: restricted`, non-root, and `METRICS_INTERNAL_ONLY` controls preserved
- [ ] External links, user inputs, and proxy headers validated cleanly
- [ ] `git diff --check` passed

## Documentation & UI Screenshots

- [ ] Relevant docs updated (`README.md`, `docs/*.md`, `SECURITY.md`, `CONTRIBUTING.md`)
- [ ] Genuine screenshots attached or updated in `docs/images/` (if UI changed, with no secrets visible)

## Deployment Impact & Rollback Notes

<!-- Note whether this PR affects Helm chart/values, database migrations, container images, or requires rollout restart (e.g., `kubectl -n nexops rollout restart deployment/nexops-backend deployment/nexops-frontend` while preserving `nexops-postgres-pvc` and `nexops-db-secret`). -->

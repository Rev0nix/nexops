# CloudOps — End-to-End DevOps Automation Platform

A production-oriented DevOps, SRE, and Cloud Engineering portfolio project demonstrating an end-to-end software delivery lifecycle from local development to Kubernetes, Helm, observability, Terraform/AWS, and GitOps with Argo CD.

> **Current Status:** Phase 1 complete (Environment inspection, repository structure, and implementation plan).

## Repository Layout

```text
cloudops-platform/
├── .github/workflows/   # GitHub Actions CI & Docker/Trivy pipelines
├── argocd/              # Argo CD Application and GitOps manifests
├── backend/             # Node.js + Express REST API, PostgreSQL migrations, /metrics
├── docs/                # Architecture, guides, runbooks, and implementation plan
├── frontend/            # React + Vite DevOps/SRE dashboard
├── helm/cloudops/       # Reusable Helm chart
├── k8s/                 # Kubernetes manifests (base + local kind overlay)
├── monitoring/          # Prometheus & Grafana configuration and dashboards
├── scripts/             # Local automation, verification, and cluster setup scripts
└── terraform/           # Optional AWS infrastructure modules and environment configs
```

See [docs/implementation-plan.md](docs/implementation-plan.md) for the full architecture and 11-phase execution plan.

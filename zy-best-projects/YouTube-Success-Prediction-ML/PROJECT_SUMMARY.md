# YouTube Success Prediction ML — Project Summary

Last reviewed: November 1, 2026.

This repository is a portfolio-grade platform that predicts YouTube channel outcomes, groups channels into archetypes, and serves those results through a typed API and a Next.js dashboard. Training, lineage, drift checks, and multi-cloud delivery are part of the same codebase.

The product question is: given a channel’s upload count, category, country, and age, what subscribers, yearly earnings, and 30-day growth should we expect, and which strategic archetype does that profile resemble?

| Subsystem | Location | Role |
| --- | --- | --- |
| Data and feature engineering | `data/`, `src/youtube_success_ml/data/` | Load, clean, and derive model-ready columns |
| Analysis | `analysis/` | Notebooks and repeatable EDA/export scripts |
| Modeling | `src/youtube_success_ml/models/` | Supervised regression and unsupervised clustering |
| Training CLI | `src/youtube_success_ml/train.py` | One command that trains, reports, and registers a run |
| Inference services | `src/youtube_success_ml/services/` | Prediction, simulation, recommendations, drift |
| API | `src/youtube_success_ml/api/`, `api/main.py` | FastAPI (primary) and Flask (portable twin) |
| Frontend | `frontend/` | Next.js 14 dashboard, charts, intelligence lab, wiki |
| MLOps | `src/youtube_success_ml/mlops/`, `dvc.yaml`, `feature_store/`, `orchestration/` | Lineage, quality, drift, optional tracking/HPO/features/retraining |
| Infrastructure | `docker/`, `infra/`, `Jenkinsfile`, `.github/workflows/` | Containers, Kubernetes, GitOps, Terraform, CI |
| Tests | `tests/` | Loader, training, maps, and API contract checks |

Deeper design lives in [`README.md`](README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`API_REFERENCE.md`](API_REFERENCE.md), [`FRONTEND.md`](FRONTEND.md), [`MLOPS.md`](MLOPS.md), and [`DEPLOYMENT.md`](DEPLOYMENT.md).

## How a request moves through the system

```text
Kaggle CSV
  -> loader (schema, imputation, age, growth_target)
  -> train.py
       -> 3 Random Forest regressors
       -> KMeans + DBSCAN
       -> map HTML + quality / baseline / manifest / registry
  -> FastAPI IntelligenceService
  -> Next.js dashboard
```

Local defaults: FastAPI on port 8000, Flask on port 5000, frontend via `frontend/` with `NEXT_PUBLIC_API_BASE_URL`. A UI demo is published at [youtube-success.vercel.app](https://youtube-success.vercel.app); predictions require a running API and trained artifacts.

## Data

Source file: `data/Global YouTube Statistics.csv` ([Kaggle Global YouTube Statistics 2023](https://www.kaggle.com/datasets/nelgiriyewithana/global-youtube-statistics-2023)). Encoding is `latin-1`. The table has 995 rows and 28 raw columns. The processed file `data/global_youtube_statistics_processed.csv` keeps the same rows and adds engineered `age` and `growth_target` (30 columns).

Columns fall into five groups:

- Identity and taxonomy: rank, creator, title, channel type, category, country.
- Performance: uploads, subscribers, views, 30-day views.
- Earnings: monthly and yearly low/high estimates.
- Lifecycle: created date parts, plus engineered age and growth target.
- Context: latitude, longitude, population, urban population, unemployment, tertiary education enrollment.

The model contract is narrower than the full table. Inference features are `uploads`, `category`, `country`, and `age`. Targets are `subscribers`, `highest_yearly_earnings`, and `growth_target` (copied from `subscribers_for_last_30_days`).

Cleaning in `src/youtube_success_ml/data/loader.py`:

- Snake-case headers and numeric coercion (`errors="coerce"`).
- Categorical nulls filled with `Unknown` (abbreviation with `UN`).
- `age = current_year - created_year`, clipped at zero, median-filled, stored as an integer.
- Key numeric fields clipped to non-negative values.
- Missing uploads, subscribers, earnings, and 30-day subscriber change filled with zero.

## Machine learning skills used

The modeling stack is classical scikit-learn. There is no deep learning, gradient boosting, or neural ranking model in the training path. The skills that are actually implemented are listed below.

### Supervised multi-target regression

`src/youtube_success_ml/models/supervised.py` trains three independent models, one per target, so each outcome has its own metrics and feature importances.

| Piece | Technique |
| --- | --- |
| Algorithm | `RandomForestRegressor` (bagged decision trees, nonlinear interactions, mixed feature types) |
| Split | `train_test_split` with a fixed `random_state` and configurable `test_size` |
| Numeric prep | Median imputation for `uploads` and `age` |
| Categorical prep | Most-frequent imputation, then one-hot encoding with `handle_unknown="ignore"` so unseen categories do not fail at inference |
| Target transform | `TransformedTargetRegressor` with `log1p` / `expm1` to stabilize heavy-tailed subscriber, earnings, and growth values |
| Deployment fit | Metrics are computed on the holdout, then the model is refit on all rows before it is saved |
| Output guard | Predictions clipped at zero |
| Metrics | MAE, RMSE, R² |
| Explainability | Gini `feature_importances_` on the expanded one-hot feature names, exposed as top-N via `GET /predict/feature-importance` |
| Persistence | `joblib` bundle at `artifacts/models/supervised_bundle.joblib` |

Default forest size and leaf size come from `TrainingConfig` and can be overridden with `YTS_N_ESTIMATORS` and `YTS_MIN_SAMPLES_LEAF`.

### Unsupervised segmentation

`src/youtube_success_ml/models/clustering.py` clusters channels on `uploads`, `subscribers`, `highest_yearly_earnings`, and `growth_target`.

| Piece | Technique |
| --- | --- |
| Scaling | `StandardScaler` inside a sklearn `Pipeline` so distance-based methods see comparable units |
| Partitioning | `KMeans` (`n_clusters` from config, `n_init="auto"`) |
| Density clustering | `DBSCAN` (`eps`, `min_samples` from config) for noise-aware segments; KMeans is the one projected at recommendation time |
| Profiling | Per-cluster size, means, and modal category |
| Naming | Rule labels from cluster means: highest growth → Viral entertainers; highest earnings per upload → High earning low upload; high upload rank minus growth rank → High upload low growth; remaining clusters → Consistent educators |

The labeled table is written to `artifacts/models/clustered_channels.csv`.

### Decision support on top of the models

`IntelligenceService` is product logic, not a second learner:

- What-if simulation sweeps an upload range and reports the upload count that maximizes predicted growth and the one that maximizes predicted earnings.
- Recommendations project the prediction into KMeans space, then apply threshold rules on uploads, growth, earnings, and channel age. Risk is `high` / `medium` / `low` from predicted 30-day growth bands (under 20k, under 120k, otherwise low).

### Data science and evaluation practice

- Holdout evaluation before the production refit.
- Data-quality report: row counts, duplicate counts, missingness, numeric describe stats, category and country cardinality.
- Training baseline for drift: numeric mean, standard deviation, and p95; categorical frequency distributions.
- Request-level drift scoring: absolute z-score against the training mean/std (default threshold 3.0) and rare-category frequency (default 1%). Severity is high when a record has two or more warnings.
- Optional hyperparameter search with Optuna TPE on the subscriber model. The search space is `n_estimators` (80–420), `min_samples_leaf` (1–10), and `max_depth` (6–24). The objective is holdout RMSE. Best params are written to `artifacts/reports/optuna_study.json` and fed back into that training run.

### Geospatial analytics

`src/youtube_success_ml/visualization/maps.py` builds country influence, earnings choropleth, and category-dominance maps with Plotly, and Folium when it is available. Training exports HTML under `artifacts/maps/`. The API serves those files for iframe embeds.

### What this skill set is aimed at

The dataset is small (about a thousand channels) and mixed numeric/categorical, with skewed positive targets. Random forests with a log target, separate models per outcome, and simple cluster archetypes match that shape. Feature-store, experiment-tracking, and HPO pieces show how the same pipeline would be operated, and they stay off unless an operator turns them on.

## Analysis workspace

`analysis/` is the investigation layer. Scripts are the repeatable path; notebooks are for reading results.

| Asset | Purpose |
| --- | --- |
| `scripts/run_eda.py` | Exploratory summaries into `artifacts/reports/eda` |
| `scripts/export_processed_dataset.py` | Writes the processed CSV and metadata JSON |
| `notebooks/01_data_exploration.ipynb` | Raw versus processed view |
| `notebooks/03_data_quality_and_cleaning_audit.ipynb` | Transformation audit |
| `notebooks/04_feature_engineering_audit.ipynb` | Feature coverage |
| `notebooks/02_modeling_readiness.ipynb` | Contract and readiness |
| `notebooks/05_supervised_model_baseline.ipynb` | Baseline metrics and importance |
| `notebooks/06_clustering_insights.ipynb` | KMeans and DBSCAN profiles |
| `notebooks/07_global_intelligence_maps.ipynb` | Country metrics and map assets |

DVC stage `preprocess_data` calls the export script. Stage `train_models` calls the training CLI.

## Backend

Python package: `src/youtube_success_ml` (Python 3.10+, installed from `pyproject.toml`).

Runtime dependencies: pandas, NumPy, scikit-learn, SciPy, joblib, Pydantic, FastAPI, Uvicorn, Flask, Plotly, Folium, python-dotenv.

Two HTTP apps share the same services and schemas:

- FastAPI in `api/fastapi_app.py` plus routers for health, predictions, analytics, and MLOps. This app also exposes Prometheus-style `GET /metrics` and an `X-Process-Time-Seconds` header.
- Flask in `api/flask_app.py` mirrors the functional routes for framework portability. `api/main.py` is a thin entry.

`/ready` returns 503 until required model and report files exist, so a load balancer can keep a new pod out of rotation.

| Domain | Endpoints |
| --- | --- |
| Health | `GET /health`, `GET /ready` |
| Prediction | `POST /predict`, `/predict/batch`, `/predict/simulate`, `/predict/recommendation`, `GET /predict/feature-importance` |
| Analytics | `GET /clusters/summary`, `/maps/country-metrics`, map HTML routes, `/analytics/category-performance`, `/analytics/upload-growth-buckets`, raw and processed samples |
| MLOps | `GET /mlops/manifest`, `/mlops/registry`, `/mlops/capabilities`, `POST /mlops/drift-check`, `GET /metrics` |

Request bodies are Pydantic models in `schemas.py`. Sample endpoints cap how many rows they return.

## Frontend

App-router Next.js 14.2 application in `frontend/` (React 18, TypeScript 5, Recharts). API access is centralized in `frontend/lib/api.ts`; payload types live in `frontend/lib/types.ts`.

| Route | What it shows |
| --- | --- |
| `/` | Prediction form, cluster table, country intelligence, and six overview cards (market momentum, archetype share, revenue efficiency, category pressure, market share balance, monetization lift) |
| `/visualizations/charts` | Backend map iframes, category and upload-growth charts, cluster strategy matrix, raw versus processed samples |
| `/intelligence/lab` | Upload simulation, recommendations, feature importance, batch workbench, drift snapshot, and four lab cards (growth elasticity, explainability concentration, earnings response, drift severity) |
| `/wiki` | Embedded project wiki; `/wiki/index.html` is the static build |

Shell behavior: a top-left icon collapses the sticky nav. SEO assets are `layout.tsx`, `robots.ts`, `sitemap.ts`, and `manifest.ts`. Charts are computed in the page clients from API JSON. Maps are HTML documents from the API, not redrawn in the browser.

Deployment options: `npm run dev` locally, the frontend Docker image, the Kubernetes `yts-frontend` workload, or Vercel with the project root set to `frontend/`.

## MLOps

Always-on pieces ship with a normal `python -m youtube_success_ml.train --run-all`. Optional pieces need `pip install -e '.[mlops]'` and an explicit flag. GitHub Actions uses the always-on path so CI does not depend on MLflow, Optuna, or Prefect.

### Always on

| Control | Where it lands |
| --- | --- |
| Model binaries | `artifacts/models/supervised_bundle.joblib`, `clustering_bundle.joblib`, `clustered_channels.csv` |
| Metrics and quality | `artifacts/reports/training_metrics.json`, `data_quality_report.json` |
| Drift baseline | `artifacts/reports/training_baseline.json` |
| Run evidence | `artifacts/mlops/training_manifest.json` (run id, UTC time, Python/platform, dataset path, SHA-256, hyperparameters, metrics, artifact hashes) |
| Promotion pointer | `artifacts/mlops/model_registry.json` (`active_run_id` plus run history) |
| Readiness | `/ready` fails closed if artifacts are missing |
| Capability probe | `GET /mlops/capabilities` reports which optional packages and files are present |

Rollback is a registry pointer change plus an API restart. The registry is files on disk, which keeps local and CI runs self-contained.

### Opt-in

| Capability | How it turns on | Implementation |
| --- | --- | --- |
| MLflow | `YTS_ENABLE_MLFLOW=true` | `mlops/experiments.py` logs params, metrics, and report artifacts |
| Weights & Biases | `YTS_ENABLE_WANDB=true` | Same tracker; `YTS_EXPERIMENT_TRACKING_STRICT` fails the run if the package is missing |
| Optuna | `--optuna-trials N` | `mlops/hpo.py`, TPE sampler, subscriber RMSE |
| DVC | `dvc repro` | `dvc.yaml` and `params.yaml`: preprocess, then train |
| Feast | `feast apply` under `feature_store/feast` | Entity `channel_id`, file source from `feature_store_snapshot.csv`, feature view with a 30-day TTL and `online=True` declared |
| Snapshot export | `scripts/mlops/export_feature_store_snapshot.py` | Writes `artifacts/reports/feature_store_snapshot.csv` |
| Prefect | `make prefect-retrain` | `orchestration/prefect/retraining_flow.py` retrains, retries the task, and checks artifact paths |
| Prometheus + Grafana | `make mlops-monitoring-up` or `kubectl apply -k infra/k8s/monitoring` | Scrapes `GET /metrics`; dashboard JSON and alert rules are in `infra/monitoring` |

Drift response in the runbook: if any record is high severity, flag retraining, train a new run, and move `active_run_id`.

## Infrastructure and delivery

### Local runtime

- Dockerfiles: `docker/Dockerfile.api`, `docker/Dockerfile.frontend`.
- Full stack: `docker-compose.yml`. Monitoring profile: `docker-compose.monitoring.yml`.
- Dev container: `.devcontainer/devcontainer.json`.
- Operator shortcuts live in the `Makefile` (`train`, `test`, `serve-fastapi`, `frontend-dev`, `prefect-retrain`, format targets).

### Kubernetes

Base manifests in `infra/k8s/base` for namespace `yts-prod`:

- Deployments and Services for API and frontend.
- Ingress hosts `youtube-success.example.com` and `api.youtube-success.example.com`.
- Horizontal pod autoscalers, pod disruption budgets, network policy, service account.
- ConfigMap and an example Secret.
- Persistent volume claim for model artifacts.

Kustomize overlays change the controller, not the application code:

| Overlay | Behavior |
| --- | --- |
| `rolling` | Native Kubernetes rolling update |
| `canary` | Argo Rollouts weighted steps plus an API health analysis |
| `bluegreen` | Preview service and a manual promotion gate |

### GitOps and CI

- Argo CD project and apps in `infra/argocd`. `bootstrap.sh` applies the project and the rolling app. `switch-strategy.sh` selects rolling, canary, or blue/green.
- GitHub Actions (`.github/workflows/ci.yml`): train, pytest, frontend lint and build, then publish API and frontend images to GHCR on push (pull requests skip publish).
- Jenkins (`Jenkinsfile`): the same quality gates, cloud registry login, image push, overlay tag update, optional Terraform plan/apply, Argo sync, and a manual blue/green promotion step. Cloud choice is `aws`, `gcp`, `azure`, or `oci`.

### Multi-cloud Terraform

Each environment root under `infra/terraform/environments/{aws,gcp,azure,oci}` composes shared tags plus a provider module that provisions managed Kubernetes, a container registry, and artifact object storage.

| Cloud | Compute | Registry | Artifacts |
| --- | --- | --- | --- |
| AWS | EKS | ECR (`yts-api`, `yts-frontend`) | S3 |
| GCP | GKE | Artifact Registry | GCS |
| Azure | AKS | ACR | Blob |
| OCI | OKE | OCIR | Object Storage |

Backend blocks in those roots are placeholders. Credentials are expected from CI secrets, not from the repo.

Cluster add-ons called out for production rollouts: an ingress controller, Argo CD, Argo Rollouts, and metrics-server for the HPAs.

## Tests and quality gates

`tests/` covers dataset loading, path resolution, supervised and clustering training contracts, map outputs, and API prediction, readiness, and MLOps contracts (`pytest`, HTTPX). Python formatting is Ruff (`pyproject.toml`). Frontend lint is ESLint via `next lint`; Prettier covers non-Python formatting.

A release checklist used in the docs: training succeeds, `/ready` is healthy, pytest is green, the frontend production build succeeds, manifest and registry updated, smoke script `scripts/smoke_api.sh` passes.

## Scope boundaries

The repository is built to run locally and to show a production control plane. A few boundaries are explicit in the architecture:

- No multi-tenant auth or RBAC. Input safety is Pydantic validation and bounded sample sizes.
- The model registry, drift baseline, and feature snapshot are files. Feast is defined against that snapshot; there is no separate online feature-serving deployment in the Kubernetes base.
- Prefect, MLflow, W&B, and Optuna are present and wired, and they stay out of the default CI job.
- Terraform describes four clouds. Applying a pack still needs a real backend, credentials, and a chosen environment.
- Recommendations are threshold rules on model outputs, not a learned policy.

Those boundaries are why the same training command works in GitHub Actions and on a laptop, while the Kubernetes, Argo, and Terraform trees show how the artifacts would be promoted.

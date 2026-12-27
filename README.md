# Contest

Contest is a teaching platform for programming assignments. Teachers assemble assignments from a shared bank of C++ tasks and quizzes. Students open an assignment, answer questions and submit solutions.

React, Gravity UI and Monaco use the same FastAPI and PostgreSQL records as external teacher agents. Start with [Docker Compose](#docker-compose) and provision teacher and student accounts using the administrator API. Open [Contest](http://localhost:8080). The profile menu offers appearance settings, sign-out and «Ключи API» for teachers.

The browser keeps the session in a persistent HttpOnly cookie for up to 30 days after login and the theme in `localStorage`. Old local academic records are left untouched. Student code runs only on a [dedicated judge](#dedicated-linux-judge-host). Without it, jobs stay queued.

## Frontend development

Use Node.js 22.12 or later in the 22.x line and npm. If you use nvm, run `nvm install` from the repository root to select the version in [.nvmrc](.nvmrc). Then start the development server from the same directory.

```sh
git submodule update --init --recursive
npm ci
npm run dev
```

Open the URL printed next to `Local`, usually [localhost:5173](http://localhost:5173). Vite and its preview server proxy `/api` to the loopback API on port 8000. Sign in with an account created through the administrator API. Use separate browser contexts to verify each role.

## Verify a change

```sh
npm test
npm run build
```

The tests use the Node.js test runner. Vite writes the production build to `dist/`. Run `npm run preview` and open the URL printed in the terminal to try that build.

## Documentation

| I want to… | Start here |
| --- | --- |
| Pick up a task, brief an AI assistant or prepare a change for review | [Contributing](CONTRIBUTING.md) |
| Check a product rule, acceptance scenario or open question | [Product requirements (Russian specification)](docs/requirements.md) |
| Find a UI component, verify a screen or import YAML | [Frontend development guide](docs/development.md) |
| Set up an AI assistant for this repository | [Agent instructions](AGENTS.md) |

## Docker Compose

See the [teacher REST API for agents](docs/agent-api.md) for delegated credentials, OpenAPI, examples and workflow coverage.

From the repository root with Docker Compose installed, generate a URL-safe database password once and keep it for the life of the database volume. Keep the environment file private. The following commands assume a fresh checkout without an existing `.env`.

```sh
(umask 077; set -C; echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env)
docker compose up --build --wait
docker compose exec api python -m backend.bootstrap administrator
curl -f http://localhost:8080/api/v1/health/ready
```

The bootstrap command prompts for a password of 8–256 characters and works only before the first administrator exists. Compose starts PostgreSQL, applies Alembic migrations, then starts the API, deadline service and Nginx web server. The web image builds React using Node 22. Nginx proxies requests under `/api` to the API service. External clients can still reach the API at `http://localhost:8000`. Use `docker compose logs migrate api expiry` to investigate startup failures. Use `docker compose run --rm migrate` to apply migrations separately after rebuilding. Back up the volume before upgrading. Migrations are forward-only. `docker compose down` retains data. Database and API ports bind to loopback. Change the database port with `DB_PORT` (default 55432).

For a batch import, export a teacher session token as `CONTEST_TOKEN`. Run `npm run import:yaml -- subjects.yaml tasks.yaml works.yaml`. The CLI sends a single transaction to `$CONTEST_API/imports` (default base URL `http://127.0.0.1:8000/api/v1`). Use UUIDs for existing records and unique aliases for links within a batch. Keep credentials out of files and shell history.

Open [Swagger UI](http://localhost:8000/docs) for request schemas. The API prefix is `/api/v1`. Log in with `POST /auth/login` and enter the returned token in Authorize. Sessions expire after 30 days. Use `POST /auth/logout` to revoke the current session. Use TLS outside local development.

### Account and teaching workflow

For example, set `TOKEN` to an administrator token and send a new account request. Replace the sample password before use.

```sh
api=http://localhost:8000/api/v1
curl -fsS "$api/admin/users" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"login":"teacher1","name":"Example Teacher","role":"teacher","password":"replace-this-example"}'
```

- Create students with role `student`. Search with `GET /admin/users?q=...`. Update profile fields with `PUT /admin/users/{id}`. Use `PUT` on its `/password` or `/status` subresource to reset a password or deactivate an account. Either revokes existing sessions. Roles are fixed at creation. Use `POST /admin/groups` and `PUT /admin/groups/{id}` with a name and a complete list of student UUIDs.
- As a teacher, create a subject with `POST /subjects` using `title`, `academicYear` and `semesterNumber`. Replace its roster via `PUT /subjects/{id}/access` with `students` and `groups` arrays. Delegate with `PUT /subjects/{id}/permissions` using `{"uid":"<teacher UUID>","rights":["review"]}`. An empty list revokes membership. Only a subject owner can give an administrator explicit view or review membership. Administrators can use the corresponding admin routes and transfer ownership. Administrative changes and decisions appear in `GET /admin/audit`.
- Post to `/assignments` or `/assessments` with the shape of one work from [the fixtures](tests/fixtures/imports), replacing aliases with UUIDs. Omit the YAML-only id field. Moscow time applies to dates without offsets. For YAML send `POST /imports` with the file text in `yaml` and existing UUIDs in `links` (for example `cpp` and `arrays`). New aliases resolve within the batch and are returned for reuse. Open an assessment explicitly via `POST /assessments/{id}/open`.
- To edit, POST to the work's `/lock` subresource. Renew with the token every minute. PUT the replacement work with query parameters `revision` and `token`, or DELETE the lock with its token to cancel. Locks expire after two minutes. Use `taskId` and `quizId` for existing bank entries.
- As an enrolled student, confirm with `POST /attempts/start/{work}` and begin or resume with `POST /attempts/{start}/activities/0`. All positions are zero-based. PUT `/attempts/{attempt}/draft` with the returned revision and either `files` or `question` and `selected`. POST to `/runs?attempt=...` with a JSON stdin field for a personal run. POST to `/submissions?attempt=...` to grade the saved version. Poll `GET /submissions/{id}`. Downloads use the same disclosure rules at `/submissions/{id}/log`.
- As a reviewer, fetch `GET /reviews?work=...`. POST to `/reviews/{start}` with the returned generation, a decision (`approve`, `revise` or `comment`), optional comment and private note. Grant a retry via `POST /reviews/{start}/extra/{position}` with an offset-aware deadline.

### Python development and verification

Use Python 3.12. The database user must be able to create temporary test schemas. Tests use a fresh schema and remove it after the run. Use a dedicated test database.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
. ./.env
export DATABASE_URL="postgresql+psycopg://contest:${POSTGRES_PASSWORD}@127.0.0.1:${DB_PORT:-55432}/contest"
docker compose up -d --wait db
alembic upgrade head
python -m pytest backend
```

For development without the application containers run `uvicorn backend.api.main:app` and `python -m backend.worker.expiry` in separate terminals with the same environment.

### Dedicated Linux judge host

Install Docker and [configure and verify gVisor's runsc runtime](https://gvisor.dev/docs/user_guide/quick_start/docker/). Install the Python environment above and configure `DATABASE_URL` using a protected connection to the same database, for example through a private tunnel to the loopback port. The worker needs Docker access. Keep the API, database credentials and Docker socket out of the disposable containers. The API and expiry service have no Docker socket. Run the following on the judge host from a trusted checkout.

```sh
docker build -t contest-clang:14 backend/sandbox
RUN_GVISOR=1 python -m pytest backend/tests/test_judge.py
python -m backend.worker.judge
```

The worker uses two threads by default (`JUDGE_CONCURRENCY`). Configure a prebuilt local image with `JUDGE_IMAGE`. Each stage uses a fresh non-root, read-only container without networking. Compilation and analysis get 30 seconds and 1 GiB, execution gets 3 seconds and 256 MiB per test. Each container has one CPU, 64 processes, a 128 MiB temporary filesystem and 1 MiB of captured diagnostics and output. Compiler artifacts travel separately. No source directory is mounted. The worker retries infrastructure errors after 30 seconds and reclaims abandoned leases after two minutes. Jobs stay queued without a worker. Missing runsc or image prevents execution. Do not enable student use until the dedicated integration profile passes.

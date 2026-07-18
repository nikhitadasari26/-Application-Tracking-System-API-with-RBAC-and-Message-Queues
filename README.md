# Application Tracking System (ATS) API

A comprehensive backend API for a Job Application Tracking System featuring Role-Based Access Control (RBAC), a strict State Machine for application stages, and background job processing with Message Queues.

## Architecture

The system consists of three main decoupled layers:
1. **Synchronous API Layer (Node.js/Express)**: Handles HTTP requests, authentication (JWT), RBAC middleware, and primary business logic including stage transitions via state machine.
2. **Data Persistence Layer (PostgreSQL & Prisma ORM)**: Relational database to persist Users, Companies, Jobs, Applications, and ApplicationHistories with referential integrity and strict transactions.
3. **Asynchronous Processing Layer (Redis & BullMQ worker)**: Offloads heavy communication tasks (like sending emails) to background workers. The API enqueues tasks and a standalone worker process consumes them.

## Setup Instructions (Docker Compose)

1. Ensure Docker and Docker Compose are installed on your machine.
2. Clone the repository.
3. A `.env.example` file is included. Rename it to `.env` or use it directly as the environment variables are mapped in the docker-compose file.
4. Run the following command to start the entire infrastructure:
   ```bash
   docker-compose up --build -d
   ```
5. The API will be available at `http://localhost:3000`.
6. Background workers will listen for queue events and append mock emails to `mock_emails.log` at the root of the project.

*(Note: During initial run, ensure you run Prisma migrations if required for local development outside Docker, but the Dockerfile currently uses Prisma generate and expects a running DB. For production, apply migrations on startup or via CI/CD.)*

## Key Features

- **RBAC Enforcement**: Candidates can only apply and view their own applications. Recruiters manage jobs for their company and update stages.
- **State Machine Integrity**: Stage transitions enforce a strict linear path (`Applied` -> `Screening` -> `Interview` -> `Offer` -> `Hired`). `Rejected` is a terminal state accessible from anywhere.
- **Audit Logging**: Application stages are updated transactionally alongside inserting an `ApplicationHistory` record.
- **Decoupled Notifications**: Email sending is mocked using a persistent BullMQ worker writing to `mock_emails.log` to guarantee non-blocking API performance.

## Tradeoffs

- **Background Worker Same Codebase**: The worker runs from the same codebase as the API. This simplifies deployment in a sandbox, but in large-scale production, background workers might be a separate microservice entirely.
- **Transaction Granularity**: We used Prisma's `$transaction` for the core state machine updates. Prisma is powerful but relies on an internal connection pool which might need fine-tuning under extreme load.
- **Mock Email Delivery**: Since this is a sandbox, we didn't connect a real SMTP. Writing to a shared log file works in a single container local setup but would not scale to multiple worker instances without a centralized logging system (like Elasticsearch or Datadog).



## API Endpoints Overview

### Authentication
- `POST /api/auth/register`: Register a new user (Candidate, Recruiter, Hiring Manager).
- `POST /api/auth/login`: Authenticate and receive a JWT.

### Jobs
- `GET /api/jobs`: List all open jobs (Public/Authenticated).
- `GET /api/jobs/:id`: Get job details.
- `POST /api/jobs`: Create a new job (Recruiters only).
- `PUT /api/jobs/:id`: Update an existing job (Recruiters only).
- `DELETE /api/jobs/:id`: Delete a job (Recruiters only).

### Applications
- `POST /api/jobs/:jobId/applications`: Apply to an open job (Candidates only). Initial stage is set to `Applied` and triggers async notifications.
- `GET /api/applications/me`: View all applications for the authenticated candidate.
- `GET /api/applications/:applicationId`: View a specific application (Candidate owner, or Recruiter/Hiring Manager for the company).
- `GET /api/jobs/:jobId/applications`: List all applications for a specific job (Recruiters/Hiring Managers only). Supports filtering by `?stage=`.
- `PUT /api/applications/:applicationId/stage`: Update the stage of an application (Recruiters/Hiring Managers only). Enforces strict state machine transitions (`Applied -> Screening -> Interview -> Offer -> Hired` or `-> Rejected`).

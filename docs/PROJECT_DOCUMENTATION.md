# Smart Resume Analyzer — technical documentation

## Objective and scope

The application compares resume skills with recognized job requirements, identifies skill gaps and ranks jobs. It assists human review rather than predicting hiring decisions. This is a single shared, sign-in-protected workspace intended for a local project demonstration; authenticated users share the stored jobs, resumes and history.

## Architecture

```mermaid
flowchart TD
    A[React interface] --> B[Java HTTP API]
    B --> C[Document extraction]
    B --> D[Skill extraction and matching]
    B --> E[Login service]
    B --> F[JDBC database manager]
    E --> F
    F --> G[MySQL]
    B --> H[Report manager]
    H --> I[Text reports]
```

| Class/module | Responsibility |
| --- | --- |
| WebMain | HTTP routing, validation, JSON responses and error handling |
| LoginService | Registration, salted PBKDF2 password verification and session tokens |
| DatabaseManager | SQL schema initialization, prepared statements, persistent CRUD inserts/reads and history transactions |
| Resume, Job | Domain models; skill sets are defensively copied |
| SkillExtractor | Case-insensitive matching of dictionary skills with word boundaries |
| Matcher, MatchResult | Set intersection/difference, percentage calculation, ranking and recommendations |
| Reportable, ReportManager | Report interface and UTF-8 text export |
| ResumeFileReader | Bounded PDFBox and DOCX XML extraction |
| document-details.mjs | Conservative name, title and employer suggestions from uploaded text |

## Data design

| Table | Key | Main fields |
| --- | --- | --- |
| users | username | salt, password_hash |
| resumes | id | candidate_name, resume_text |
| jobs | id | title, company, description, required_skills |
| match_history | id | candidate_name, job_id, match_percentage, matched_skills, missing_skills, matched_at |

```mermaid
erDiagram
    JOBS ||--o{ MATCH_HISTORY : has
    USERS {
        string username PK
        binary salt
        binary password_hash
    }
    RESUMES {
        int id PK
        string candidate_name
        text resume_text
    }
    JOBS {
        int id PK
        string title
        string company
        text description
        text required_skills
    }
    MATCH_HISTORY {
        int id PK
        int job_id FK
        string candidate_name
        double match_percentage
        datetime matched_at
    }
```

The history references jobs through a foreign key. It stores a candidate-name snapshot, including unsaved resumes, rather than imposing a resume foreign key. Passwords are not stored in plaintext. Database settings come from environment variables, not committed credentials.

## Matching logic

1. Extract distinct skills from the resume and job description.
2. Matched skills = required skills intersect resume skills.
3. Missing skills = required skills minus matched skills.
4. Score = 100 × matched skill count / recognized required skill count.
5. Return N/A if no job skills are recognized. Rank numeric scores descending, with N/A last.

Example: resume Java and Git, job Java, SQL and Git. Matched: Java and Git; missing: SQL; score: 66.67%.

## API summary

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /register, /login, /logout | Account and session management |
| GET | /session | Current session status |
| GET | /workspace | Saved jobs and resumes |
| POST | /jobs | Save a job |
| POST | /extract?pdf or /extract?docx | Parse document content |
| POST | /match | Compare or rank jobs; optionally save a resume |
| GET | /history | Retrieve newest-first comparison history |
| POST | /report | Export or append a text report |

Workspace routes require authentication; mutation requests also require the app's request header. Errors use 400 for invalid form data, 401 for authentication, 404 for unknown routes, 405 for unsupported methods, 422 for unreadable documents and 500 for unexpected failures.

## Reliability and limitations

- Required-field and length checks run server-side; malformed and duplicate form fields and invalid saved IDs are rejected.
- File extraction limits upload size and PDF page count and blocks external XML entities in DOCX.
- SQL values use prepared statements; ranked history inserts use one transaction.
- Accounts, jobs, resumes and history survive server restarts; sign-in sessions do not. Report exports are files, not database records.
- Matching recognizes a predefined skill dictionary; it does not perform semantic AI analysis or OCR on scanned images.
- A public multi-tenant deployment would need per-user record ownership, HTTPS and additional operational controls.

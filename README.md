# Smart Resume Analyzer

Smart Resume Analyzer compares a resume with one or more job descriptions and shows which required skills match and which are missing.
A full-stack Java and React application that extracts skills from resumes (PDF, DOCX, or plain text), calculates job compatibility scores, highlights missing skills, and exports match reports.

## Features

- Paste resume text or import a text-based PDF or DOCX file in the web app.
- Add job descriptions or required skills, save resumes for reuse, and compare against one job or rank all saved jobs.
- See matched and missing skills, a match percentage, and a timestamped match history.
- The score is `matched skills ÷ recognized required skills × 100`, or `N/A` when no required skills are recognized.
- Register and sign in to the local web workspace, then download a `.txt` report or save it to `reports/`.

## Architecture

| Component | Responsibility |
| --- | --- |
| React frontend (`web/`) | Provides the resume upload, job entry, comparison, and history screens. esbuild bundles the frontend. |
| Java entry point (`src/WebMain.java`) | `WebMain` uses the JDK HTTP server to serve the frontend and handle API requests. |
| Analysis (`ResumeFileReader`, `SkillExtractor`, `Matcher`) | Extracts PDF text with Apache PDFBox and reads DOCX text from its Word XML. Finds skills using a predefined keyword list, then scores and ranks matches. |
| Data and reports (`LoginService`, `DatabaseManager`, `ReportManager`) | Uses MySQL through JDBC to persist accounts, resumes, jobs, and match history. Login sessions expire on restart; exported reports remain on disk. |

## Repository structure

```text
src/                 Java application, JDBC, matching and document parsing
web/                 React frontend, HTML and CSS
web/src/             Editable React source and document-detail detection
lib/                 Bundled PDFBox and MySQL Connector/J dependencies
scripts/             Development, build and automated verification scripts
tests/               Core, frontend and database integration tests
tests/fixtures/      Sample PDF and DOCX inputs
reports/             Generated report files (ignored by Git)
docs/                Architecture, test coverage and development evidence
.github/workflows/   Automated quality checks for GitHub
```

See [project documentation](docs/PROJECT_DOCUMENTATION.md), [testing and results](docs/TESTING.md), and [development history](docs/DEVELOPMENT.md).

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, HTML/CSS, esbuild, Node.js, npm |
| **Backend** | Java (JDK 17 or 21), Java HTTP Server |
| **File Processing** | Apache PDFBox (PDF), Java ZIP/XML utilities (DOCX) |
| **Storage** | In-memory Java Collections (`HashMap`, `ArrayList`, `HashSet`), local file export (`reports/`) |

## Skill Matching Formula

$$\text{Match Score (\%)} = \left( \frac{\text{Matched Required Skills}}{\text{Total Required Skills}} \right) \times 100$$

**Example:**
* **Resume Skills:** `Java, SQL, Git, Python`
* **Job Requirements:** `Java, SQL, Git, JDBC, OOP`
* **Matched:** `Java, SQL, Git` (3) | **Missing:** `JDBC, OOP` (2) | **Score:** `60%`

## Run locally

Requires **JDK 17 or later**, **Node.js 18 or later** with npm, and **MySQL Server 8.0.16 or later**. MySQL Connector/J is included in `lib/`.

```sh
git clone https://github.com/Tejus6309/Smart-Resume-Analyzer.git
cd Smart-Resume-Analyzer
npm ci
```

1. Start MySQL Server. In MySQL Workbench or the MySQL command line, create the database once using an administrative account:

   ```sql
   CREATE DATABASE IF NOT EXISTS resume_matcher
       CHARACTER SET utf8mb4;
   CREATE USER 'resume_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_YOUR_PASSWORD';
   GRANT CREATE, REFERENCES, SELECT, INSERT ON resume_matcher.* TO 'resume_app'@'localhost';
   ```

   Replace the placeholder with your own password. If the database account already exists and works, keep it; do not recreate or reset it.

2. In PowerShell, set the database credentials and run the app:

   ```powershell
   $env:RESUME_DB_USER = 'resume_app'
   $env:RESUME_DB_PASSWORD = Read-Host 'MySQL password' -MaskInput
   npm run dev
   ```

   The defaults are host `127.0.0.1`, port `3306`, database `resume_matcher`, user `root` and an empty password. To override them, set `RESUME_DB_HOST`, `RESUME_DB_PORT`, `RESUME_DB_NAME`, `RESUME_DB_USER` and `RESUME_DB_PASSWORD` as needed. A dedicated MySQL account with CREATE, REFERENCES, SELECT and INSERT privileges on the application schema is recommended for regular use. The database must already exist; the app automatically creates its four tables on startup.

Open [http://127.0.0.1:8080](http://127.0.0.1:8080), register, and add a job before comparing a resume.

## Testing and quality checks

| Command | Purpose | Requirements |
| --- | --- | --- |
| `npm run build` | Compile the React frontend | Node.js |
| `npm run test:unit` | Java and JavaScript regression tests, including document fixtures | JDK, Node.js; no MySQL server |
| `npm run test:integration` | Full HTTP and MySQL persistence verification | Running MySQL and an account that can create/drop test databases |
| `npm test` | Run both test suites | All of the above |

The integration suite creates a randomly named test schema and removes it after testing, without writing to the application's database. Use only a dedicated local test server or CI database administrator for integration testing; the normal application account does not need those extra permissions.

The GitHub workflow runs build, unit and integration verification with an isolated MySQL service on pushes and pull requests.

### Troubleshooting

| Problem | Action |
| --- | --- |
| `Access denied` | Check the MySQL username and password; do not use the app login password. |
| `Unknown database` | Create the configured schema first. |
| Connection refused or timed out | Start MySQL and check the configured host/port. |
| Java not found | Install JDK 17+ and set `JAVA_HOME` or add the JDK executable to PATH. |
| Port 8080 already used | Run `npm run dev -- 8081` and open the new address. |

## MySQL storage

| Table | Contents |
| --- | --- |
| `users` | Usernames, password salts and PBKDF2 password hashes |
| `resumes` | Saved candidate names and resume text |
| `jobs` | Job descriptions, companies and required skills |
| `match_history` | Job-linked match scores, matched/missing skills and UTC timestamps displayed as IST |

JDBC uses parameterized prepared statements and transactions for ranked comparisons. No SQLite database is required.


## Academic & technical highlights

Smart Resume Analyzer demonstrates full-stack Java and React integration without heavy backend frameworks, binary document parsing (PDFBox and OOXML), collection-based skill matching, parameterized JDBC transactions, PBKDF2 credential security, and automated unit and database integration testing.

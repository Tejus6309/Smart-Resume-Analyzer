# Reliability, testing and code quality

## Running tests

```powershell
npm run test:unit
# With a running MySQL test instance and administrative test credentials:
npm run test:integration
```

The core suite compiles all Java production sources with the JDK 17 target, runs Java assertions and executes the Node test runner. It needs no database. Integration verification creates a randomly named MySQL schema and uses an isolated filesystem directory, then removes both. It does not use real workspace data.

## Test coverage

| Area | Representative inputs | Expected outcome | Suite |
| --- | --- | --- | --- |
| Skills | JavaScript vs Java; C++ vs C; repeated and mixed-case skills | Accurate distinct skill sets | Core |
| Scoring | Full, partial, zero and no recognized requirements | 100%, 66.67%, 0%, N/A | Core |
| Ranking | Mixed scores and empty list | Descending scores; N/A last | Core |
| Recommendations | Full, partial, low and N/A results | Correct guidance branch | Core |
| Form validation | Blank, long, duplicate, malformed fields; unusual IDs | Rejection with validation error | Core / integration |
| Serialization | Quotes, newlines and Unicode | Data survives encoding | Core |
| Login | Invalid username and short password | Rejected before database access | Core |
| Extraction | PDF/DOCX fixtures; corrupt, empty and oversized input | Text extraction or controlled error | Core / integration |
| XML safety | DOCX external entity declarations | Rejected | Core |
| Reports | Same resume and standalone reports | Correct report contents; append or unique file | Core / integration |
| Autofill | Structured, ambiguous, Unicode and empty headers | Correct details; uncertain fields left blank | Frontend |
| Authentication | Anonymous access, duplicate registration, wrong password, logout | Expected HTTP statuses and session handling | Integration |
| JDBC persistence | Register, save jobs/resumes, compare and restart | Records persist; sessions do not | Integration |
| History | Ranked results including N/A | Correct history count and descending order, IST timestamp | Integration |

## Verification evidence — 8 December 2026

| Check | Observed result |
| --- | --- |
| Java compilation targeting Java 17 | Passed |
| Java core regression assertions | 52/52 passed |
| Node frontend tests | 8/8 passed |
| React application build | Passed |
| Full MySQL/HTTP integration | Attempted; blocked at the JDBC connection by `Permission denied: getsockopt`. Database-dependent checks remain unverified here. |

These are actual local test results, not a fabricated integration pass. Run the integration suite on the configured MySQL installation or in the GitHub Actions test workflow to obtain the remaining evidence.

## Manual demonstration checklist

- [ ] Register, log out, and sign back in.
- [ ] Upload both sample documents from `tests/fixtures/`.
- [ ] Add a job requiring Java, SQL and Git.
- [ ] Compare a resume containing Java and Git; confirm 66.67% and missing SQL.
- [ ] Save the resume and run a comparison using the saved record.
- [ ] Verify match history and export a report.
- [ ] Restart the server; sign in again and verify saved records remain.
- [ ] Try invalid inputs; verify readable messages and no unintended records.

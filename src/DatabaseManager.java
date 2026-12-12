import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;

public class DatabaseManager {
    private static final String DATABASE = setting("RESUME_DB_NAME", "resume_matcher");
    private static final DateTimeFormatter HISTORY_TIME =
            DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss", java.util.Locale.ROOT);
    private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

    private static String setting(String name, String fallback) {
        return System.getenv().getOrDefault(name, fallback);
    }

    static Connection connectTo(String database) throws SQLException {
        if (!database.matches("[a-zA-Z0-9_]*")) {
            throw new SQLException("Use only letters, numbers and underscores in the database name.");
        }
        String url = "jdbc:mysql://" + setting("RESUME_DB_HOST", "127.0.0.1") + ":"
                + setting("RESUME_DB_PORT", "3306") + "/" + database
                + "?connectionTimeZone=UTC&connectTimeout=5000";
        return DriverManager.getConnection(url, setting("RESUME_DB_USER", "root"),
                setting("RESUME_DB_PASSWORD", ""));
    }

    private Connection connect() throws SQLException {
        if (DATABASE.isEmpty()) throw new SQLException("Specify a MySQL database name.");
        return connectTo(DATABASE);
    }

    public void initialize() throws SQLException {
        try (Connection connection = connect(); Statement statement = connection.createStatement()) {
            statement.executeUpdate("""
                    CREATE TABLE IF NOT EXISTS users (
                        username VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY NOT NULL,
                        salt VARBINARY(16) NOT NULL,
                        password_hash VARBINARY(32) NOT NULL
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """);
            statement.executeUpdate("""
                    CREATE TABLE IF NOT EXISTS resumes (
                        id INTEGER AUTO_INCREMENT PRIMARY KEY,
                        candidate_name VARCHAR(120) NOT NULL,
                        resume_text MEDIUMTEXT NOT NULL
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """);
            statement.executeUpdate("""
                    CREATE TABLE IF NOT EXISTS jobs (
                        id INTEGER AUTO_INCREMENT PRIMARY KEY,
                        title VARCHAR(120) NOT NULL,
                        company VARCHAR(120) NOT NULL,
                        description MEDIUMTEXT NOT NULL,
                        required_skills TEXT NOT NULL
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """);
            statement.executeUpdate("""
                    CREATE TABLE IF NOT EXISTS match_history (
                        id INTEGER AUTO_INCREMENT PRIMARY KEY,
                        candidate_name VARCHAR(120) NOT NULL,
                        job_id INTEGER NOT NULL,
                        match_percentage DOUBLE CHECK (match_percentage BETWEEN 0 AND 100),
                        matched_skills TEXT NOT NULL,
                        missing_skills TEXT NOT NULL,
                        matched_at DATETIME NOT NULL,
                        FOREIGN KEY (job_id) REFERENCES jobs(id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                    """);
        }
    }

    public boolean insertUser(String username, byte[] salt, byte[] hash) throws SQLException {
        String sql = "INSERT INTO users (username, salt, password_hash) VALUES (?, ?, ?)";
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, username);
            statement.setBytes(2, salt);
            statement.setBytes(3, hash);
            return statement.executeUpdate() == 1;
        } catch (SQLException error) {
            if (error.getErrorCode() == 1062) return false; // Duplicate username.
            throw error;
        }
    }

    public PasswordRecord findPassword(String username) throws SQLException {
        String sql = "SELECT salt, password_hash FROM users WHERE username = ?";
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, username);
            try (ResultSet rows = statement.executeQuery()) {
                return rows.next() ? new PasswordRecord(rows.getBytes(1), rows.getBytes(2)) : null;
            }
        }
    }

    public record PasswordRecord(byte[] salt, byte[] hash) {}

    public void saveResume(Resume resume) throws SQLException {
        String sql = "INSERT INTO resumes (candidate_name, resume_text) VALUES (?, ?)";
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            statement.setString(1, resume.getCandidateName());
            statement.setString(2, resume.getResumeText());
            statement.executeUpdate();
            try (ResultSet rows = statement.getGeneratedKeys()) {
                if (!rows.next()) {
                    throw new SQLException("The saved resume ID could not be read.");
                }
                resume.setResumeId(rows.getInt(1));
            }
        }
    }

    public ArrayList<Resume> getResumes(SkillExtractor extractor) throws SQLException {
        String sql = "SELECT id, candidate_name, resume_text FROM resumes ORDER BY id";
        ArrayList<Resume> resumes = new ArrayList<>();
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                String text = rows.getString("resume_text");
                resumes.add(new Resume(rows.getInt("id"), rows.getString("candidate_name"),
                        text, extractor.extractSkills(text)));
            }
        }
        return resumes;
    }

    public Resume findResume(int id, SkillExtractor extractor) throws SQLException {
        String sql = "SELECT id, candidate_name, resume_text FROM resumes WHERE id = ?";
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            try (ResultSet rows = statement.executeQuery()) {
                if (!rows.next()) return null;
                String text = rows.getString("resume_text");
                return new Resume(rows.getInt("id"), rows.getString("candidate_name"),
                        text, extractor.extractSkills(text));
            }
        }
    }

    public void insertJob(Job job) throws SQLException {
        String sql = "INSERT INTO jobs (title, company, description, required_skills) VALUES (?, ?, ?, ?)";
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            statement.setString(1, job.getJobTitle());
            statement.setString(2, job.getCompanyName());
            statement.setString(3, job.getJobDescription());
            statement.setString(4, encodeSkills(job.getRequiredSkills()));
            statement.executeUpdate();
            try (ResultSet rows = statement.getGeneratedKeys()) {
                if (!rows.next()) throw new SQLException("The saved job ID could not be read.");
                job.setJobId(rows.getInt(1));
            }
        }
    }

    public ArrayList<Job> getJobs() throws SQLException {
        String sql = "SELECT id, title, company, description, required_skills FROM jobs ORDER BY id";
        ArrayList<Job> jobs = new ArrayList<>();
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                jobs.add(new Job(rows.getInt("id"), rows.getString("title"),
                        rows.getString("company"), rows.getString("description"),
                        decodeSkills(rows.getString("required_skills"))));
            }
        }
        return jobs;
    }

    public Job findJob(int id) throws SQLException {
        String sql = "SELECT id, title, company, description, required_skills FROM jobs WHERE id = ?";
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            try (ResultSet rows = statement.executeQuery()) {
                return rows.next() ? new Job(rows.getInt("id"), rows.getString("title"),
                        rows.getString("company"), rows.getString("description"),
                        decodeSkills(rows.getString("required_skills"))) : null;
            }
        }
    }

    public void saveMatch(MatchResult result) throws SQLException {
        saveMatches(List.of(result));
    }

    public void saveMatches(List<MatchResult> results) throws SQLException {
        String sql = """
                INSERT INTO match_history
                    (candidate_name, job_id, match_percentage, matched_skills, missing_skills, matched_at)
                VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            // A ranking is saved as a single transaction.
            connection.setAutoCommit(false);
            try {
                for (MatchResult result : results) {
                    bindMatch(statement, result);
                    statement.addBatch();
                }
                statement.executeBatch();
                connection.commit();
            } catch (SQLException error) {
                try {
                    connection.rollback();
                } catch (SQLException rollbackError) {
                    error.addSuppressed(rollbackError);
                }
                throw error;
            }
        }
    }

    private void bindMatch(PreparedStatement statement, MatchResult result) throws SQLException {
        statement.setString(1, result.getResume().getCandidateName());
        statement.setInt(2, result.getJob().getJobId());
        Double score = result.getMatchPercentage();
        if (score == null) {
            statement.setNull(3, Types.DOUBLE);
        } else {
            statement.setDouble(3, score);
        }
        statement.setString(4, encodeSkills(result.getMatchedSkills()));
        statement.setString(5, encodeSkills(result.getMissingSkills()));
    }

    public ArrayList<String> getMatchHistory() throws SQLException {
        String sql = """
                SELECT h.*, j.title, j.company
                FROM match_history h JOIN jobs j ON h.job_id = j.id
                ORDER BY h.id DESC
                """;
        ArrayList<String> history = new ArrayList<>();
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            while (rows.next()) {
                double score = rows.getDouble("match_percentage");
                String scoreText = MatchResult.formatPercentage(rows.wasNull() ? null : score);
                String indiaTime = rows.getObject("matched_at", LocalDateTime.class)
                        .atOffset(ZoneOffset.UTC).atZoneSameInstant(INDIA).format(HISTORY_TIME);
                history.add(String.format("#%d | %s IST | %s | %s (%s) | %s%nMatched: %s | Missing: %s",
                        rows.getInt("id"), indiaTime, rows.getString("candidate_name"),
                        rows.getString("title"), rows.getString("company"), scoreText,
                        SkillExtractor.formatSkills(decodeSkills(rows.getString("matched_skills"))),
                        SkillExtractor.formatSkills(decodeSkills(rows.getString("missing_skills")))));
            }
        }
        return history;
    }

    private String encodeSkills(HashSet<String> skills) {
        // Dictionary labels contain no commas, so a comma-separated list is reversible.
        return skills.isEmpty() ? "" : SkillExtractor.formatSkills(skills);
    }

    private HashSet<String> decodeSkills(String text) {
        return text.isEmpty() ? new HashSet<>() : new HashSet<>(Arrays.asList(text.split(", ")));
    }
}

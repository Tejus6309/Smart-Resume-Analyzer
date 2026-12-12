import java.sql.Connection;
import java.sql.Statement;

/** Creates and removes only the randomly named schema used by verify.mjs. */
public class DatabaseTestSetup {
    public static void main(String[] args) throws Exception {
        if (args.length != 2 || !args[1].matches("resume_test_[a-f0-9]{32}")) {
            throw new IllegalArgumentException("Expected a temporary test schema.");
        }
        String command = switch (args[0]) {
            case "create" -> "CREATE DATABASE ";
            case "drop" -> "DROP DATABASE ";
            default -> throw new IllegalArgumentException("Expected create or drop.");
        };
        try (Connection connection = DatabaseManager.connectTo("");
             Statement statement = connection.createStatement()) {
            statement.executeUpdate(command + args[1]);
        }
    }
}
